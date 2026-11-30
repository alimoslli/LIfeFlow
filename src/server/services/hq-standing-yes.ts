import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Admin } from "../auth/admin";
import type { Database } from "../db/client";
import { hqApprovals, hqRoomMessages, hqStandingYeses, type HqRole } from "../db/schema";
import { isHqRole } from "../hq/team";
import { cleanLine, HqError, logActivity, logAdmin, timed, type Tx } from "../hq/validate";
import { checkVoice } from "../hq/voice-check";
import { STANDING } from "../hq/wording";
import { scrubHqText } from "./hq";

/**
 * Standing yeses (owner, 2026-11-29; IDEAS-APPROVED.md idea 1; Track 1 step 6). He gives one head a lasting yes for one
 * kind of work ("small fixes: just do it and tell me after"), with an end date (14 days unless he says, 90 at most) and a
 * limit (how many times, and dollars where a price exists). A card that fits an active one is answered yes by HQ itself,
 * recorded as his standing yes (`hq_approvals.standing_yes_id`), and told to him after in the room with "Pull it back",
 * which ends the yes and turns the card into a no.
 *
 * The never-list is enforced here, never only on a screen: sign-in or security, money rules, minors, deleting data,
 * production deploys and merges to main. A grant for those is refused, and a card about them is never answered by a
 * standing yes, whatever kind it says it is. Expired or used-up yeses never answer. Owner operations data only.
 */

type Db = Database | Tx;

/** The decision-card kinds a standing yes can cover. */
export const STANDING_KINDS = ["feature", "design", "publish", "outbound", "paid", "subscription", "other"] as const;
export type StandingKind = (typeof STANDING_KINDS)[number];
/** Card kinds that always ask him: production deploys, merges to main, deleting, sign-in and security. */
export const NEVER_KINDS = ["deploy", "v3_merge", "destructive", "security"] as const;
/** Kinds that spend money: a standing yes for them needs a dollar limit, and only a card that states its cost fits. */
const PRICED_KINDS: readonly string[] = ["paid", "subscription"];

export const STANDING_DAYS = { default: 14, max: 90 } as const;
export const STANDING_MAX_USES = 100;
/** $10,000 in all, at most. */
export const STANDING_MAX_CENTS = 1_000_000;
const DAY = 24 * 3_600_000;

/**
 * The never-list in words (owner, 2026-11-29): a grant whose words, or a card whose ask, touches one of these never gets a
 * standing yes. Plain word checks, no AI; on purpose they catch too much rather than too little (a card caught here just
 * asks him as usual).
 */
export const NEVER_WORDS: { area: "sign_in" | "money_rules" | "minors" | "deleting" | "deploys" | "main"; re: RegExp }[] = [
  { area: "sign_in", re: /\b(?:sign|log)[\s-]?(?:in|ins|on|out|up)\b/i },
  { area: "sign_in", re: /\b(?:passwords?|passkeys?|2fa|mfa|otp|oauth|sso|sessions? tokens?)\b/i },
  { area: "sign_in", re: /\btwo[\s-]?(?:step|factor)\b/i },
  { area: "sign_in", re: /\bauth(?:entication|entications|orization|orizations)?\b/i },
  { area: "sign_in", re: /\b(?:security|secrets?|credentials?|api[\s-]?keys?|permissions?|encryption)\b/i },
  { area: "money_rules", re: /\bmoney[\s-]?(?:rules?|lock|logic|math)\b/i },
  { area: "money_rules", re: /\b(?:pricing|cash[\s-]?flow|affordab\w*|available now|plaid|transactions?|bank(?:s|ing)?)\b/i },
  { area: "money_rules", re: /\bprice[\s-]?(?:change|changes|test|tests|rise|cut|drop)\b/i },
  { area: "minors", re: /\b(?:minors?|child|children|kids?|coppa|under[\s-]?(?:13|thirteen)|age[\s-]?(?:lock|locks|locked|gate|check))\b/i },
  { area: "deleting", re: /\b(?:delet\w*|wip(?:e|es|ed|ing)|eras(?:e|es|ed|ing)|purg(?:e|es|ed|ing)|truncat\w*)\b/i },
  { area: "deleting", re: /\bdrop(?:s|ped|ping)?\s+(?:the\s+|a\s+)?(?:table|tables|column|columns|data|database|rows?)\b/i },
  { area: "deploys", re: /\b(?:deploy\w*|production|prod|rollouts?|roll(?:s|ed|ing)? (?:it )?out)\b/i },
  { area: "main", re: /\b(?:merg(?:e|es|ed|ing)|main branch|(?:to|into|on) main)\b/i },
];

/** Which never-list areas some words touch. Empty: none. */
export function neverAreas(...texts: (string | null | undefined)[]): string[] {
  const all = texts.filter(Boolean).join("\n");
  return [...new Set(NEVER_WORDS.filter((w) => w.re.test(all)).map((w) => w.area))];
}

export const isStandingKind = (k: string): k is StandingKind => (STANDING_KINDS as readonly string[]).includes(k);

export type StandingState = "active" | "used_up" | "expired" | "ended";
export type StandingYes = {
  id: string;
  role: HqRole;
  kind: StandingKind;
  what: string;
  maxUses: number | null;
  maxCents: number | null;
  uses: number;
  centsUsed: number;
  expiresAt: Date;
  createdAt: Date;
  endedAt: Date | null;
  endReason: "ended" | "pulled_back" | "replaced" | null;
  state: StandingState;
};

type Row = typeof hqStandingYeses.$inferSelect;

/** Where a standing yes stands right now, from its own row. */
export function standingState(r: Pick<Row, "endedAt" | "expiresAt" | "maxUses" | "uses" | "maxCents" | "centsUsed">, now: Date): StandingState {
  if (r.endedAt) return "ended";
  if (r.expiresAt <= now) return "expired";
  if (r.maxUses != null && r.uses >= r.maxUses) return "used_up";
  if (r.maxCents != null && r.centsUsed >= r.maxCents && r.maxCents > 0) return "used_up";
  return "active";
}

const toStanding = (r: Row, now: Date): StandingYes => ({
  id: r.id,
  role: r.role,
  kind: r.kind,
  what: r.what,
  maxUses: r.maxUses,
  maxCents: r.maxCents,
  uses: r.uses,
  centsUsed: r.centsUsed,
  expiresAt: r.expiresAt,
  createdAt: r.createdAt,
  endedAt: r.endedAt,
  endReason: r.endReason,
  state: standingState(r, now),
});

export type StandingInput = {
  role: string;
  kind: string;
  what: string;
  /** How many cards it may answer. */
  maxUses?: number | null;
  /** How many cents it may spend in all. */
  maxCents?: number | null;
  /** How many days from now it lasts (default 14, at most 90). */
  days?: number | null;
};

function checkWhat(raw: string): string {
  const what = cleanLine(raw ?? "").slice(0, 80);
  if (what.length < 2) throw new HqError(STANDING.badWhat);
  if (neverAreas(what).length) throw new HqError(STANDING.never);
  return what;
}
function checkLimits(kind: string, maxUses: number | null | undefined, maxCents: number | null | undefined) {
  const uses = maxUses ?? null;
  const cents = maxCents ?? null;
  if (uses != null && (!Number.isInteger(uses) || uses < 1 || uses > STANDING_MAX_USES)) throw new HqError(STANDING.badUses);
  if (cents != null && (!Number.isInteger(cents) || cents < 0 || cents > STANDING_MAX_CENTS)) throw new HqError(STANDING.badDollars);
  if (uses == null && cents == null) throw new HqError(STANDING.needsLimit);
  if (PRICED_KINDS.includes(kind) && cents == null) throw new HqError(STANDING.needsDollars);
  return { maxUses: uses, maxCents: cents };
}
function checkDays(days: number | null | undefined): number {
  const d = days ?? STANDING_DAYS.default;
  if (!Number.isInteger(d) || d < 1 || d > STANDING_DAYS.max) throw new HqError(STANDING.badDays);
  return d;
}

/**
 * The owner gives a head a standing yes. Refused for the never-list (by kind or by words), without a limit, or when that
 * head already has an open one for that kind (he changes that one instead). One that ran out of time or uses is closed
 * first, so a fresh one can take its place.
 */
export async function grantStandingYes(db: Database, admin: Admin, input: StandingInput, now = new Date()): Promise<StandingYes> {
  if (!isHqRole(input.role)) throw new HqError("Pick someone on the team.");
  const role = input.role;
  if ((NEVER_KINDS as readonly string[]).includes(input.kind)) throw new HqError(STANDING.never);
  if (!isStandingKind(input.kind)) throw new HqError("Pick a kind of work.");
  const kind = input.kind;
  const what = checkWhat(input.what);
  const limits = checkLimits(kind, input.maxUses, input.maxCents);
  const days = checkDays(input.days);
  return db.transaction(async (tx) => {
    const [open] = await tx
      .select()
      .from(hqStandingYeses)
      .where(and(eq(hqStandingYeses.role, role), eq(hqStandingYeses.kind, kind), isNull(hqStandingYeses.endedAt)))
      .for("update");
    if (open) {
      if (standingState(open, now) === "active") throw new HqError(STANDING.twice);
      await tx
        .update(hqStandingYeses)
        .set({ endedAt: now, endedByEmail: admin.email, endReason: "replaced", updatedAt: now })
        .where(eq(hqStandingYeses.id, open.id));
    }
    const [row] = await tx
      .insert(hqStandingYeses)
      .values({ role, kind, what, ...limits, expiresAt: new Date(now.getTime() + days * DAY), createdByEmail: admin.email, createdAt: now, updatedAt: now })
      .returning();
    await logActivity(tx, { actor: "owner", role, kind: "standing_yes_given", text: `Gave a standing yes for ${what}` });
    await logAdmin(tx, admin, "hq.standing_yes_given", { id: row.id, role, kind, maxUses: row.maxUses, maxCents: row.maxCents, days });
    return toStanding(row, now);
  });
}

/**
 * The owner changes an open standing yes: its words, its limits and how long it lasts from today. A limit can't go under
 * what's already used, and the never-list still holds. The kind and the head stay: for another kind he gives a new one.
 */
export async function editStandingYes(
  db: Database,
  admin: Admin,
  id: string,
  input: Omit<StandingInput, "role" | "kind">,
  now = new Date(),
): Promise<StandingYes> {
  return db.transaction(async (tx) => {
    const cur = await openRow(tx, id);
    const what = checkWhat(input.what);
    const limits = checkLimits(cur.kind, input.maxUses, input.maxCents);
    const days = checkDays(input.days);
    if (limits.maxUses != null && limits.maxUses < cur.uses) throw new HqError(`It's been used ${cur.uses} times already, so the limit can't go under that.`);
    if (limits.maxCents != null && limits.maxCents < cur.centsUsed) throw new HqError("It's already spent more than that, so the limit can't go under it.");
    const [row] = await tx
      .update(hqStandingYeses)
      .set({ what, ...limits, expiresAt: new Date(now.getTime() + days * DAY), updatedAt: now })
      .where(eq(hqStandingYeses.id, cur.id))
      .returning();
    await logActivity(tx, { actor: "owner", role: row.role, kind: "standing_yes_changed", text: `Changed the standing yes for ${what}` });
    await logAdmin(tx, admin, "hq.standing_yes_changed", { id: row.id, maxUses: row.maxUses, maxCents: row.maxCents, days });
    return toStanding(row, now);
  });
}

/** The owner ends a standing yes in one tap. From then on that kind of work asks him again. */
export async function endStandingYes(db: Database, admin: Admin, id: string, now = new Date()): Promise<StandingYes> {
  return db.transaction(async (tx) => {
    const cur = await openRow(tx, id);
    const [row] = await tx
      .update(hqStandingYeses)
      .set({ endedAt: now, endedByEmail: admin.email, endReason: "ended", updatedAt: now })
      .where(eq(hqStandingYeses.id, cur.id))
      .returning();
    await logActivity(tx, { actor: "owner", role: row.role, kind: "standing_yes_ended", text: `Ended the standing yes for ${row.what}` });
    await logAdmin(tx, admin, "hq.standing_yes_ended", { id: row.id });
    return toStanding(row, now);
  });
}

async function openRow(tx: Tx, id: string): Promise<Row> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HqError(STANDING.notFound);
  const [cur] = await tx.select().from(hqStandingYeses).where(eq(hqStandingYeses.id, id)).for("update");
  if (!cur) throw new HqError(STANDING.notFound);
  if (cur.endedAt) throw new HqError(STANDING.over);
  return cur;
}

/**
 * "Pull it back" on the room's note: the standing yes ends (if it hasn't already) and the card it answered becomes a no,
 * marked as pulled back, so the head sees it on their next check and stops. Pulling back twice changes nothing.
 */
export async function pullBackStandingYes(
  db: Database,
  admin: Admin,
  approvalId: string,
  now = new Date(),
): Promise<{ role: HqRole; what: string | null; already: boolean }> {
  if (!/^[0-9a-f-]{36}$/i.test(approvalId)) throw new HqError(STANDING.notStanding);
  return db.transaction(async (tx) => {
    const [card] = await tx.select().from(hqApprovals).where(eq(hqApprovals.id, approvalId)).for("update");
    if (!card || !card.standingYesId) throw new HqError(STANDING.notStanding);
    const [yes] = await tx.select().from(hqStandingYeses).where(eq(hqStandingYeses.id, card.standingYesId)).for("update");
    if (card.pulledBackAt) return { role: card.role, what: yes?.what ?? null, already: true };
    await tx
      .update(hqApprovals)
      .set({ status: "declined", decisionNote: STANDING.pulledNote, decidedAt: now, pulledBackAt: now, updatedAt: now })
      .where(eq(hqApprovals.id, card.id));
    if (yes && !yes.endedAt)
      await tx
        .update(hqStandingYeses)
        .set({ endedAt: now, endedByEmail: admin.email, endReason: "pulled_back", updatedAt: now })
        .where(eq(hqStandingYeses.id, yes.id));
    await logActivity(tx, {
      actor: "owner",
      role: card.role,
      kind: "approval_pulled_back",
      text: `You pulled back your standing yes: ${card.title}`,
      approvalId: card.id,
      missionId: card.missionId,
    });
    await logAdmin(tx, admin, "hq.standing_yes_pulled_back", { approvalId: card.id, standingYesId: card.standingYesId });
    return { role: card.role, what: yes?.what ?? null, already: false };
  });
}

/** A head's open standing yeses (and every head's, without `role`), oldest first, with where each stands. */
export async function listStandingYeses(db: Database, opts: { role?: HqRole } = {}, now = new Date()): Promise<StandingYes[]> {
  const rows = await timed(db, (tx) =>
    tx
      .select()
      .from(hqStandingYeses)
      .where(and(isNull(hqStandingYeses.endedAt), opts.role ? eq(hqStandingYeses.role, opts.role) : undefined))
      .orderBy(asc(hqStandingYeses.createdAt))
      .limit(50),
  );
  return rows.map((r) => toStanding(r, now));
}

/** Pulled back yet? For the room's notes (one read for every note on the screen). */
export async function standingCards(db: Db, ids: string[]): Promise<Map<string, { pulledBack: boolean }>> {
  const out = new Map<string, { pulledBack: boolean }>();
  if (!ids.length) return out;
  const rows = await db
    .select({ id: hqApprovals.id, standing: hqApprovals.standingYesId, pulled: hqApprovals.pulledBackAt })
    .from(hqApprovals)
    .where(inArray(hqApprovals.id, ids));
  for (const r of rows) if (r.standing) out.set(r.id, { pulledBack: !!r.pulled });
  return out;
}

type CardRow = typeof hqApprovals.$inferSelect;

/**
 * Inside createApproval's own transaction: answers a brand-new card yes when an active standing yes fits it. It fits only
 * when the card comes from the head's own key (never a shared key naming someone), its kind and head match, its words
 * stay off the never-list, the yes hasn't run out of time or uses, and, for a dollar limit, the card states its cost and
 * it fits what's left. The use is counted with the yes row locked, so two cards at once can't both take the last use. The
 * room gets HQ's note in the same transaction. Null: it doesn't fit, and the card waits for him as usual.
 */
export async function answerByStandingYes(tx: Tx, keyRole: HqRole | null | undefined, card: CardRow, now = new Date()): Promise<CardRow | null> {
  if (!keyRole || keyRole !== card.role || card.status !== "pending" || card.why == null) return null;
  if ((NEVER_KINDS as readonly string[]).includes(card.kind) || !isStandingKind(card.kind)) return null;
  if (neverAreas(card.title, card.why, card.onYes, card.summary, ...(card.changes ?? [])).length) return null;
  const [yes] = await tx
    .select()
    .from(hqStandingYeses)
    .where(and(eq(hqStandingYeses.role, card.role), eq(hqStandingYeses.kind, card.kind), isNull(hqStandingYeses.endedAt)))
    .for("update");
  if (!yes || standingState(yes, now) !== "active") return null;
  if (yes.maxUses != null && yes.uses + 1 > yes.maxUses) return null;
  const cost = card.costCents;
  if (PRICED_KINDS.includes(card.kind) && cost == null) return null;
  if (yes.maxCents != null && (cost == null || yes.centsUsed + cost > yes.maxCents)) return null;
  await tx
    .update(hqStandingYeses)
    .set({ uses: yes.uses + 1, centsUsed: yes.centsUsed + (cost ?? 0), updatedAt: now })
    .where(eq(hqStandingYeses.id, yes.id));
  const [row] = await tx
    .update(hqApprovals)
    .set({ status: "approved", standingYesId: yes.id, decidedAt: now, decisionNote: `Your standing yes for ${yes.what}`, updatedAt: now })
    .where(eq(hqApprovals.id, card.id))
    .returning();
  await logActivity(tx, {
    actor: "system",
    role: card.role,
    kind: "approval_standing_yes",
    text: `Your standing yes for ${yes.what} said yes: ${card.title}`,
    approvalId: card.id,
    missionId: card.missionId,
  });
  await tx
    .insert(hqRoomMessages)
    .values({ chat: "room", fromRole: "system", kind: "system", body: usedNote(yes.what, card), approvalId: card.id, createdAt: now });
  return row;
}

/** HQ's note in the room, in VOICE.md words: the card's own ask when it reads like a person said it, else fixed words. */
export function usedNote(what: string, card: Pick<CardRow, "title">): string {
  const tries = [STANDING.usedFor(what, scrubHqText(card.title)), STANDING.usedForShort(what), STANDING.usedForPlain];
  return tries.find((t) => t.length <= 280 && checkVoice(t).ok) ?? STANDING.usedForPlain;
}
