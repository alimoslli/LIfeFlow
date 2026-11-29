import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import {
  hqBudgets,
  hqChats,
  hqConsequences,
  hqPauses,
  hqSpend,
  type HqLadderStep,
  type HqPauseScope,
  type HqRole,
  type HqSeverity,
  type HqSpendState,
} from "../db/schema";
import { isHqRole } from "../hq/team";
import { cleanLine, HqError, logActivity, timed, type Tx } from "../hq/validate";
import { RULES } from "../hq/wording";

/**
 * The rulebook core (owner, 2026-11-29; RULEBOOK.md 1, 9 and the consequence ladder; Track 1 step 5). Three things, all in
 * the server so an agent can't talk its way past them:
 * - Pause: the owner holds one head or everyone in one tap. While held, that head's writes to HQ are refused (423) and
 *   nothing is saved; reading the inbox and checking in still work, so its state is kept. Every pause and resume is a row.
 * - Budgets: each head's monthly budget (owner-set, off by default). A paid step is set aside first (`reserveSpend`), then
 *   settled with what it really cost or released: the ai-gate pattern. A hold nobody settles counts as used once it
 *   expires. A step that would pass the budget is refused, logged and the head is paused.
 * - The consequence log: append only (only inserts and reads here, and the database refuses an update or a delete). Every
 *   breach with its ladder step and who decided. The automatic ladder warns or pauses; revoking and retiring are the
 *   owner's (or the COO's for a minor breach), never automatic.
 * Owner operations data only, never an app user's content.
 */

type Db = Database | Tx;

/** Refused because it would pass the head's monthly budget. The route answers 402 with `message`. */
export class HqOverBudget extends HqError {
  constructor(message: string = RULES.overBudget) {
    super(message);
    this.name = "HqOverBudget";
  }
}

export type Pause = {
  id: string;
  scope: HqPauseScope;
  role: HqRole | null;
  reason: string;
  byKind: "owner" | "auto";
  createdAt: Date;
};

export type PauseState = { company: Pause | null; agents: Partial<Record<HqRole, Pause>> };

const toPause = (r: typeof hqPauses.$inferSelect): Pause => ({
  id: r.id,
  scope: r.scope,
  role: r.role,
  reason: r.reason,
  byKind: r.byKind,
  createdAt: r.createdAt,
});

/** Every open pause: the company's, and each head's. */
export async function pauseState(db: Database): Promise<PauseState> {
  const rows = await timed(db, (tx) => tx.select().from(hqPauses).where(isNull(hqPauses.resumedAt)));
  const out: PauseState = { company: null, agents: {} };
  for (const r of rows) {
    if (r.scope === "company") out.company = toPause(r);
    else if (r.role && isHqRole(r.role)) out.agents[r.role] = toPause(r);
  }
  return out;
}

/** The pause that holds this head right now: the company's first, then its own. Null: free to work. */
export async function pauseFor(db: Db, role: HqRole | null): Promise<Pause | null> {
  const rows = await db
    .select()
    .from(hqPauses)
    .where(and(isNull(hqPauses.resumedAt), role ? sql`(${hqPauses.scope} = 'company' OR ${hqPauses.role} = ${role})` : eq(hqPauses.scope, "company")));
  const company = rows.find((r) => r.scope === "company");
  const own = rows.find((r) => r.scope === "agent");
  return company ? toPause(company) : own ? toPause(own) : null;
}

/**
 * The pause that holds an HQ key's caller. A key tied to a head: that head's pause (or the company's). A shared key (no
 * role) names its chat itself, so it could leave the chat out or name someone else's to slip past a head's pause. So while
 * any head is held, a shared key is held too (`shared: true`): it may still read its inbox and check in, and its writes
 * wait until every pause is lifted or it uses its own head's key. With nothing held, a shared key is free as before.
 * `head` is the owner's mapping of the chat it names, used only to file the warning.
 */
export async function pauseForKey(
  db: Database,
  key: { role: HqRole | null },
  sessionId: string | null,
): Promise<{ head: HqRole | null; pause: Pause | null; shared: boolean }> {
  return timed(db, async (tx) => {
    if (key.role) return { head: key.role, pause: await pauseFor(tx, key.role), shared: false };
    let head: HqRole | null = null;
    if (sessionId) {
      const [c] = await tx.select({ role: hqChats.role }).from(hqChats).where(eq(hqChats.id, sessionId));
      head = c?.role && isHqRole(c.role) ? c.role : null;
    }
    const open = await tx.select().from(hqPauses).where(isNull(hqPauses.resumedAt));
    const company = open.find((r) => r.scope === "company");
    if (company) return { head, pause: toPause(company), shared: false };
    const own = head ? open.find((r) => r.scope === "agent" && r.role === head) : undefined;
    if (own) return { head, pause: toPause(own), shared: false };
    const any = open.find((r) => r.scope === "agent");
    return { head, pause: any ? toPause(any) : null, shared: !!any };
  });
}

/** The words an agent is told when a pause refuses it. */
export const pausedMessage = (p: Pause, shared = false) =>
  shared ? RULES.pausedShared : p.scope === "company" ? RULES.pausedCompany : p.byKind === "auto" ? RULES.pausedAuto : RULES.pausedAgent;

export type PauseBy = { kind: "owner"; email: string } | { kind: "auto" };
export type PauseTarget = { scope: "company" } | { scope: "agent"; role: HqRole };

/** Holds one head or everyone. Already held: nothing changes (one open row per scope). */
export async function pause(db: Database, by: PauseBy, target: PauseTarget, reason: string, now = new Date()): Promise<{ pause: Pause; already: boolean }> {
  if (target.scope === "agent" && !isHqRole(target.role)) throw new HqError("Pick someone on the team.");
  const role = target.scope === "agent" ? target.role : null;
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(hqPauses)
      .values({
        scope: target.scope,
        role,
        reason: cleanLine(reason).slice(0, 200) || "Held by the owner",
        byKind: by.kind,
        byEmail: by.kind === "owner" ? by.email : null,
        createdAt: now,
      })
      .onConflictDoNothing()
      .returning();
    const [open] = inserted.length
      ? inserted
      : await tx
          .select()
          .from(hqPauses)
          .where(and(eq(hqPauses.scope, target.scope), role ? eq(hqPauses.role, role) : isNull(hqPauses.role), isNull(hqPauses.resumedAt)));
    if (inserted.length)
      await logActivity(tx, {
        actor: by.kind === "owner" ? "owner" : "system",
        role,
        kind: "paused",
        text: role ? (by.kind === "owner" ? "Held by the owner" : "Paused: this month's budget ran out") : "Everyone held by the owner",
      });
    return { pause: toPause(open), already: !inserted.length };
  });
}

/** Lets one head, or everyone, carry on. Only the owner resumes. False when nothing was held. */
export async function resume(db: Database, owner: { email: string }, target: PauseTarget, now = new Date()): Promise<boolean> {
  if (target.scope === "agent" && !isHqRole(target.role)) throw new HqError("Pick someone on the team.");
  const role = target.scope === "agent" ? target.role : null;
  return db.transaction(async (tx) => {
    const done = await tx
      .update(hqPauses)
      .set({ resumedAt: now, resumedByEmail: owner.email })
      .where(and(eq(hqPauses.scope, target.scope), role ? eq(hqPauses.role, role) : isNull(hqPauses.role), isNull(hqPauses.resumedAt)))
      .returning({ id: hqPauses.id });
    if (done.length)
      await logActivity(tx, {
        actor: "owner",
        role,
        kind: "resumed",
        text: role ? "Back to work, the owner said carry on" : "Everyone back to work, the owner said carry on",
      });
    return done.length > 0;
  });
}

/** Every pause and resume, newest first (the log). */
export async function pauseLog(db: Database, limit = 20) {
  return timed(db, (tx) =>
    tx
      .select()
      .from(hqPauses)
      .orderBy(desc(hqPauses.createdAt))
      .limit(Math.min(Math.max(limit, 1), 100)),
  );
}

// ---------------------------------------------------------------------------
// The consequence ladder (RULEBOOK "The consequence ladder").

export type Breach = {
  role: HqRole | null;
  /** A short code: budget, paused, voice, no_head. */
  rule: string;
  severity: HqSeverity;
  detail: string;
  /** Always a warning however often it happens (a held message, a refused call): the record, not a punishment. */
  warnOnly?: boolean;
  /** Write at most one of this rule for this head since then (a refused call while paused, once per pause). */
  onceSince?: Date;
};

/**
 * Which rung of the ladder a breach lands on, by severity and how many slips the head already has this month. The
 * automatic ladder only warns or pauses: revoke and retire are decided by a person, never here.
 */
export function ladderStep(b: Pick<Breach, "severity" | "warnOnly">, priorSlips: number): Extract<HqLadderStep, "warning" | "pause"> {
  if (b.warnOnly) return "warning";
  if (b.severity !== "minor") return "pause";
  return priorSlips > 0 ? "pause" : "warning";
}

export type Consequence = typeof hqConsequences.$inferSelect;

const monthStart = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/**
 * Records a breach on the log with its ladder step (decided automatically). A step of "pause" also pauses the head. Safe
 * inside a caller's transaction for a warning; a pause needs the database itself (`db`), so it runs after.
 */
export async function recordBreach(db: Db, b: Breach, now = new Date()): Promise<Consequence | null> {
  // One breach at a time per head (or for the role-less ones): the once-check, the month's count and the insert read and
  // write together, so two at once can't both count 0 slips and both land as a warning.
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`hq_breach:${b.role ?? "-"}`}))`);
    return writeBreach(tx, b, now);
  });
}

async function writeBreach(db: Tx, b: Breach, now: Date): Promise<Consequence | null> {
  const detail = cleanLine(b.detail).slice(0, 300);
  if (b.onceSince) {
    const [seen] = await db
      .select({ id: hqConsequences.id })
      .from(hqConsequences)
      .where(
        and(
          b.role ? eq(hqConsequences.role, b.role) : isNull(hqConsequences.role),
          eq(hqConsequences.rule, b.rule),
          gte(hqConsequences.createdAt, b.onceSince),
        ),
      )
      .limit(1);
    if (seen) return null;
  }
  const [{ n }] = b.role
    ? await db
        .select({ n: sql<number>`count(*)::int` })
        .from(hqConsequences)
        .where(and(eq(hqConsequences.role, b.role), gte(hqConsequences.createdAt, monthStart(now))))
    : [{ n: 0 }];
  const step = ladderStep(b, n);
  const [row] = await db
    .insert(hqConsequences)
    .values({ role: b.role, rule: b.rule, step, severity: b.severity, detail, decidedBy: "auto", createdAt: now })
    .returning();
  return row;
}

/** A breach that may pause: recorded, then the head is paused when the ladder says so. */
async function breachAndMaybePause(db: Database, b: Breach, now: Date): Promise<Consequence | null> {
  const row = await recordBreach(db, b, now);
  if (row?.step === "pause" && b.role) await pause(db, { kind: "auto" }, { scope: "agent", role: b.role }, row.detail, now);
  return row;
}

/** The log, newest first: one head's, or everyone's. Read only: nothing here changes a row. */
export async function listConsequences(db: Database, opts: { role?: HqRole; limit?: number } = {}): Promise<Consequence[]> {
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 200);
  return timed(db, (tx) =>
    tx
      .select()
      .from(hqConsequences)
      .where(opts.role ? eq(hqConsequences.role, opts.role) : undefined)
      .orderBy(desc(hqConsequences.createdAt), desc(hqConsequences.id))
      .limit(limit),
  );
}

export type Slips = { count: number; latest: { detail: string; step: HqLadderStep; at: Date } | null };

/** Each head's slips this month (UTC), from the log only. */
export async function slipsThisMonth(db: Database, now = new Date()): Promise<Partial<Record<HqRole, Slips>>> {
  const rows = await timed(db, (tx) =>
    tx
      .select({ role: hqConsequences.role, detail: hqConsequences.detail, step: hqConsequences.step, at: hqConsequences.createdAt })
      .from(hqConsequences)
      .where(and(gte(hqConsequences.createdAt, monthStart(now)), sql`${hqConsequences.role} IS NOT NULL`))
      .orderBy(desc(hqConsequences.createdAt))
      .limit(500),
  );
  const out: Partial<Record<HqRole, Slips>> = {};
  for (const r of rows) {
    if (!r.role || !isHqRole(r.role)) continue;
    const s = (out[r.role] ??= { count: 0, latest: { detail: r.detail, step: r.step, at: r.at } });
    s.count++;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Budgets and spend (RULEBOOK 1): metered before, never counted twice.

/** The UTC month a spend counts in. */
export const spendMonth = (now: Date) => now.toISOString().slice(0, 7);
/** A hold lives this long unless the agent says otherwise (max a day); then it counts as used. */
export const SPEND_HOLD_SECONDS = { default: 1800, max: 86_400 } as const;
/** One paid step, at most (cents): $100,000. A bigger number is a typo. */
export const SPEND_MAX_CENTS = 10_000_000;

/** Each head's monthly budget in cents. Missing: off. */
export async function budgets(db: Database): Promise<Partial<Record<HqRole, number>>> {
  const rows = await timed(db, (tx) => tx.select().from(hqBudgets));
  const out: Partial<Record<HqRole, number>> = {};
  for (const r of rows) if (isHqRole(r.role) && r.monthlyCents != null) out[r.role] = r.monthlyCents;
  return out;
}

/** The owner sets (or turns off, with null) a head's monthly budget. */
export async function setBudget(db: Database, owner: { email: string }, role: HqRole, cents: number | null): Promise<void> {
  if (!isHqRole(role)) throw new HqError("Pick someone on the team.");
  if (cents != null && (!Number.isInteger(cents) || cents < 0 || cents > SPEND_MAX_CENTS * 10)) throw new HqError("A budget is a whole number of dollars.");
  await db
    .insert(hqBudgets)
    .values({ role, monthlyCents: cents, updatedByEmail: owner.email })
    .onConflictDoUpdate({ target: hqBudgets.role, set: { monthlyCents: cents, updatedByEmail: owner.email, updatedAt: new Date() } });
}

export type SpendTotals = { usedCents: number; heldCents: number };

/** A head's month so far: settled plus expired holds (used), and live holds. */
async function totals(db: Db, role: HqRole, month: string, now: Date): Promise<SpendTotals> {
  const [r] = await db
    .select({
      used: sql<number>`coalesce(sum(case when ${hqSpend.state} = 'settled' or (${hqSpend.state} = 'held' and ${hqSpend.expiresAt} <= ${now}) then ${hqSpend.cents} else 0 end), 0)::int`,
      held: sql<number>`coalesce(sum(case when ${hqSpend.state} = 'held' and ${hqSpend.expiresAt} > ${now} then ${hqSpend.cents} else 0 end), 0)::int`,
    })
    .from(hqSpend)
    .where(and(eq(hqSpend.role, role), eq(hqSpend.month, month)));
  return { usedCents: r?.used ?? 0, heldCents: r?.held ?? 0 };
}

/** Every head's month so far. */
export async function spendThisMonth(db: Database, now = new Date()): Promise<Partial<Record<HqRole, SpendTotals>>> {
  const month = spendMonth(now);
  const rows = await timed(db, (tx) =>
    tx
      .select({
        role: hqSpend.role,
        used: sql<number>`coalesce(sum(case when ${hqSpend.state} = 'settled' or (${hqSpend.state} = 'held' and ${hqSpend.expiresAt} <= ${now}) then ${hqSpend.cents} else 0 end), 0)::int`,
        held: sql<number>`coalesce(sum(case when ${hqSpend.state} = 'held' and ${hqSpend.expiresAt} > ${now} then ${hqSpend.cents} else 0 end), 0)::int`,
      })
      .from(hqSpend)
      .where(eq(hqSpend.month, month))
      .groupBy(hqSpend.role),
  );
  const out: Partial<Record<HqRole, SpendTotals>> = {};
  for (const r of rows) if (isHqRole(r.role)) out[r.role] = { usedCents: r.used, heldCents: r.held };
  return out;
}

export type SpendResult = SpendTotals & { key: string; state: HqSpendState; cents: number; budgetCents: number | null; replayed: boolean };

const lockSpend = (tx: Tx, role: HqRole) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`hq_spend:${role}`}))`);
const budgetOf = async (tx: Tx, role: HqRole) => (await tx.select().from(hqBudgets).where(eq(hqBudgets.role, role)))[0]?.monthlyCents ?? null;

const checkKey = (key: string) => {
  const k = key.trim();
  if (!/^[A-Za-z0-9._:-]{1,80}$/.test(k)) throw new HqError("key must be 1 to 80 letters, digits, dots, dashes or colons.");
  return k;
};
const checkCents = (cents: number) => {
  if (!Number.isInteger(cents) || cents < 0 || cents > SPEND_MAX_CENTS) throw new HqError("cents must be a whole number from 0 to 10000000.");
  return cents;
};

/**
 * Sets money aside before a paid step. The same key again answers what it set aside the first time (never twice). Over the
 * head's budget: nothing is set aside, the breach is logged, the head is paused, and HqOverBudget is thrown.
 */
export async function reserveSpend(
  db: Database,
  role: HqRole,
  input: { key: string; cents: number; note?: string | null; ttlSeconds?: number },
  now = new Date(),
): Promise<SpendResult> {
  const key = checkKey(input.key);
  const cents = checkCents(input.cents);
  const ttl = Math.min(Math.max(Math.round(input.ttlSeconds ?? SPEND_HOLD_SECONDS.default), 60), SPEND_HOLD_SECONDS.max);
  const month = spendMonth(now);
  const r = await db.transaction(async (tx) => {
    await lockSpend(tx, role);
    const budget = await budgetOf(tx, role);
    const [had] = await tx
      .select()
      .from(hqSpend)
      .where(and(eq(hqSpend.role, role), eq(hqSpend.key, key)));
    if (had) return { ok: true as const, row: had, budget, replayed: true };
    const t = await totals(tx, role, month, now);
    if (budget != null && t.usedCents + t.heldCents + cents > budget) return { ok: false as const, budget };
    const [row] = await tx
      .insert(hqSpend)
      .values({
        role,
        month,
        key,
        cents,
        state: "held",
        note: input.note ? cleanLine(input.note).slice(0, 200) : null,
        expiresAt: new Date(now.getTime() + ttl * 1000),
        createdAt: now,
      })
      .returning();
    return { ok: true as const, row, budget, replayed: false };
  });
  if (!r.ok) {
    await breachAndMaybePause(db, { role, rule: "budget", severity: "serious", detail: RULES.detail.budget }, now);
    throw new HqOverBudget();
  }
  const t = await timed(db, (tx) => totals(tx, role, r.row.month, now));
  return { key, state: r.row.state, cents: r.row.cents, budgetCents: r.budget, replayed: r.replayed, ...t };
}

/**
 * Settles a hold with what it really cost (it happened, so it always counts). When that takes the head past its budget,
 * the breach is logged and the head is paused. Settling twice changes nothing.
 */
export async function settleSpend(db: Database, role: HqRole, input: { key: string; cents: number }, now = new Date()): Promise<SpendResult> {
  const key = checkKey(input.key);
  const cents = checkCents(input.cents);
  const r = await db.transaction(async (tx) => {
    await lockSpend(tx, role);
    const budget = await budgetOf(tx, role);
    const [had] = await tx
      .select()
      .from(hqSpend)
      .where(and(eq(hqSpend.role, role), eq(hqSpend.key, key)));
    if (!had) throw new HqError(RULES.noReserve);
    if (had.state !== "held") return { row: had, budget, replayed: true, over: false };
    const [row] = await tx.update(hqSpend).set({ state: "settled", cents, settledAt: now }).where(eq(hqSpend.id, had.id)).returning();
    const t = await totals(tx, role, row.month, now);
    return { row, budget, replayed: false, over: budget != null && t.usedCents + t.heldCents > budget };
  });
  if (r.over) await breachAndMaybePause(db, { role, rule: "budget", severity: "serious", detail: RULES.detail.budgetSettled }, now);
  const t = await timed(db, (tx) => totals(tx, role, r.row.month, now));
  return { key, state: r.row.state, cents: r.row.cents, budgetCents: r.budget, replayed: r.replayed, ...t };
}

/** Gives a hold back uncounted (the paid step never ran). A settled one stays settled; one that ran out stays used. */
export async function releaseSpend(db: Database, role: HqRole, input: { key: string }, now = new Date()): Promise<SpendResult> {
  const key = checkKey(input.key);
  const r = await db.transaction(async (tx) => {
    await lockSpend(tx, role);
    const budget = await budgetOf(tx, role);
    const [had] = await tx
      .select()
      .from(hqSpend)
      .where(and(eq(hqSpend.role, role), eq(hqSpend.key, key)));
    if (!had) throw new HqError(RULES.noReserve);
    if (had.state !== "held") return { row: had, budget, replayed: true };
    // A hold that ran out already counts as used: giving it back now would free money that was never accounted for.
    if (had.expiresAt <= now) throw new HqError(RULES.holdExpired);
    const [row] = await tx.update(hqSpend).set({ state: "released", settledAt: now }).where(eq(hqSpend.id, had.id)).returning();
    return { row, budget, replayed: false };
  });
  const t = await timed(db, (tx) => totals(tx, role, r.row.month, now));
  return { key, state: r.row.state, cents: r.row.cents, budgetCents: r.budget, replayed: r.replayed, ...t };
}

/** Which keys' rows a head has (for tests and the CLI's replay check). */
export async function spendRows(db: Database, role: HqRole, keys: string[]) {
  if (!keys.length) return [];
  return db
    .select()
    .from(hqSpend)
    .where(and(eq(hqSpend.role, role), inArray(hqSpend.key, keys)));
}
