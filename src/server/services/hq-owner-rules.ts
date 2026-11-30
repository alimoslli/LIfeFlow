import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import type { Admin } from "../auth/admin";
import type { Database } from "../db/client";
import { hqOwnerRules, hqRoomMessages, type HqOwnerRuleScope, type HqRole } from "../db/schema";
import { looksLikeCorrection } from "../hq/correction";
import { isHqRole } from "../hq/team";
import { cleanLine, HqError, logActivity, logAdmin, timed } from "../hq/validate";
import { OWNER_RULES } from "../hq/wording";

/**
 * "Say it once, it's a rule" (owner, 2026-11-29; IDEAS-APPROVED.md idea 7; Track 1 step 8). When one of his own messages
 * reads like a correction (plain word checks, `looksLikeCorrection`), his bubble offers to make it a rule. One tap saves
 * it: his words exactly as HQ recorded them (never text from the browser), for everyone or one head. Only he saves and
 * ends a rule (the actions check `requireAdmin()`; every change writes `admin_actions`). Agents get the active rules that
 * apply to them with every inbox read, and in a desk task's first prompt. Owner operations data only.
 */

/** The most rules that go to an agent at once (newest first), so an inbox or a desk link never grows without end. */
export const RULES_MAX = 30;
/** A rule's words, at most (his message is capped at the room's length already; this keeps prompts short). */
export const RULE_TEXT_MAX = 500;

export type OwnerRule = { id: string; text: string; scope: HqOwnerRuleScope; role: HqRole | null; createdAt: Date };
/** What an agent reads: the rule in his words and who it is for ("everyone" or its own role). */
export type AgentRule = { id: string; text: string; for: "everyone" | HqRole; since: string };

const toRule = (r: typeof hqOwnerRules.$inferSelect): OwnerRule => ({ id: r.id, text: r.text, scope: r.scope, role: r.role, createdAt: r.createdAt });

/** Who a rule is for: everyone, or one head. */
export type RuleFor = { scope: "everyone" } | { scope: "agent"; role: HqRole };

/**
 * Saves one of his own messages as a rule. Refused when it isn't his, isn't out in a chat, doesn't read like a correction
 * (the offer only shows for those), or already became a rule once (one per message, even after it was removed).
 */
export async function makeRuleFromMessage(db: Database, admin: Admin, messageId: string, target: RuleFor): Promise<OwnerRule> {
  if (!/^[0-9a-f-]{36}$/i.test(messageId)) throw new HqError(OWNER_RULES.notFound);
  if (target.scope === "agent" && !isHqRole(target.role)) throw new HqError("Pick someone on the team.");
  return db.transaction(async (tx) => {
    const [m] = await tx
      .select({ id: hqRoomMessages.id, from: hqRoomMessages.fromRole, body: hqRoomMessages.body, held: hqRoomMessages.held, chat: hqRoomMessages.chat })
      .from(hqRoomMessages)
      .where(eq(hqRoomMessages.id, messageId))
      .for("update");
    if (!m || m.from !== "owner" || m.held) throw new HqError(OWNER_RULES.notFound);
    if (!looksLikeCorrection(m.body)) throw new HqError(OWNER_RULES.notACorrection);
    const words = cleanLine(m.body).slice(0, RULE_TEXT_MAX);
    if (!words) throw new HqError(OWNER_RULES.notFound);
    const role = target.scope === "agent" ? target.role : null;
    const [row] = await tx
      .insert(hqOwnerRules)
      .values({ text: words, scope: target.scope, role, sourceMessageId: m.id, createdByEmail: admin.email })
      .onConflictDoNothing()
      .returning();
    if (!row) throw new HqError(OWNER_RULES.already);
    await logAdmin(tx, admin, "hq.rule_added", { ruleId: row.id, scope: row.scope, role, messageId: m.id });
    await logActivity(tx, { actor: "owner", role, kind: "rule_added", text: role ? "The owner set a rule for one head" : "The owner set a rule for everyone" });
    return toRule(row);
  });
}

/** Ends a rule (Settings › Rules you set › Remove). From the next inbox read on, no agent gets it. False when already ended. */
export async function endRule(db: Database, admin: Admin, id: string, now = new Date()): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HqError(OWNER_RULES.notFound);
  return db.transaction(async (tx) => {
    const done = await tx
      .update(hqOwnerRules)
      .set({ endedAt: now, endedByEmail: admin.email })
      .where(and(eq(hqOwnerRules.id, id), isNull(hqOwnerRules.endedAt)))
      .returning({ id: hqOwnerRules.id, role: hqOwnerRules.role });
    if (!done.length) return false;
    await logAdmin(tx, admin, "hq.rule_removed", { ruleId: id });
    await logActivity(tx, { actor: "owner", role: done[0].role, kind: "rule_removed", text: "The owner removed a rule" });
    return true;
  });
}

/** Every active rule, newest first (Settings' "Rules you set"). */
export async function activeRules(db: Database, limit = 100): Promise<OwnerRule[]> {
  const rows = await timed(db, (tx) =>
    tx
      .select()
      .from(hqOwnerRules)
      .where(isNull(hqOwnerRules.endedAt))
      .orderBy(desc(hqOwnerRules.createdAt))
      .limit(Math.min(Math.max(limit, 1), 200)),
  );
  return rows.map(toRule);
}

/**
 * The active rules one agent must follow: everyone's, plus its own head's. With no head (a shared key that names no mapped
 * chat), everyone's only: a rule meant for one head never reaches another.
 */
export async function rulesFor(db: Database, role: HqRole | null): Promise<AgentRule[]> {
  const rows = await timed(db, (tx) =>
    tx
      .select()
      .from(hqOwnerRules)
      .where(
        and(
          isNull(hqOwnerRules.endedAt),
          role ? or(eq(hqOwnerRules.scope, "everyone"), and(eq(hqOwnerRules.scope, "agent"), eq(hqOwnerRules.role, role))) : eq(hqOwnerRules.scope, "everyone"),
        ),
      )
      .orderBy(desc(hqOwnerRules.createdAt))
      .limit(RULES_MAX),
  );
  return rows.map((r) => ({ id: r.id, text: r.text, for: r.scope === "agent" && r.role ? r.role : "everyone", since: r.createdAt.toISOString() }));
}

/** From every active rule (newest first), the ones one head follows, as an agent reads them. Same scoping as `rulesFor`. */
export function rulesForRole(all: readonly OwnerRule[], role: HqRole | null): AgentRule[] {
  return all
    .filter((r) => r.scope === "everyone" || (!!role && r.role === role))
    .slice(0, RULES_MAX)
    .map((r) => ({ id: r.id, text: r.text, for: r.scope === "agent" && r.role ? r.role : "everyone", since: r.createdAt.toISOString() }));
}

/** For his bubbles: which of these messages already became a rule (active or removed), and who an active one is for. */
export async function rulesFromMessages(db: Database, ids: string[]): Promise<Map<string, { active: boolean; for: "everyone" | HqRole }>> {
  const out = new Map<string, { active: boolean; for: "everyone" | HqRole }>();
  if (!ids.length) return out;
  const rows = await timed(db, (tx) =>
    tx
      .select({ source: hqOwnerRules.sourceMessageId, scope: hqOwnerRules.scope, role: hqOwnerRules.role, endedAt: hqOwnerRules.endedAt })
      .from(hqOwnerRules)
      .where(inArray(hqOwnerRules.sourceMessageId, ids)),
  );
  for (const r of rows) if (r.source) out.set(r.source, { active: !r.endedAt, for: r.scope === "agent" && r.role ? r.role : "everyone" });
  return out;
}
