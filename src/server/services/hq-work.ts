import { and, asc, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { startOfLocalDay, todayIn } from "../../lib/dates";
import type { Database } from "../db/client";
import { hqApprovals, hqMissions, type HqRole } from "../db/schema";
import { timed } from "../hq/validate";
import { ownerTimeZone, scrubHqText } from "./hq";

/**
 * Headquarters' Work place (owner, 2026-11-29; Track 1 step 4): a calm list of what is moving, what waits on him and what
 * got done today, from the real missions and decision cards only. Plain data the browser can hold (dates as ISO strings),
 * owner operations data only, every text scrubbed. No AI is called.
 */

export type WorkItem = {
  id: string;
  kind: "mission" | "card";
  from: HqRole;
  title: string;
  /** One short line under the title: what's happening, what it waits on, or what came of it. Null when there is none. */
  line: string | null;
  /** When it last moved (moving, waiting) or when it was done (done today). */
  at: string;
};

export type HqWork = { moving: WorkItem[]; waiting: WorkItem[]; doneToday: WorkItem[]; tz: string };

/** At most this many in each list: more than that isn't calm, and the full board is one door away. */
export const WORK_LIST_MAX = 12;

const priorityRank = sql`case ${hqMissions.priority} when 'high' then 0 when 'normal' then 1 else 2 end`;
const plain = (s: string | null | undefined) => {
  const t = s ? scrubHqText(s).trim() : "";
  return t || null;
};

export async function hqWork(db: Database, now: Date = new Date()): Promise<HqWork> {
  return timed(db, async (tx) => {
    const tz = await ownerTimeZone(tx);
    const dayStart = startOfLocalDay(todayIn(tz, now), tz);
    const moving = await tx
      .select()
      .from(hqMissions)
      .where(eq(hqMissions.status, "doing"))
      .orderBy(priorityRank, desc(hqMissions.updatedAt))
      .limit(WORK_LIST_MAX);
    const stuck = await tx
      .select()
      .from(hqMissions)
      .where(inArray(hqMissions.status, ["blocked", "waiting"]))
      .orderBy(asc(hqMissions.updatedAt))
      .limit(WORK_LIST_MAX);
    // Decision cards in the card format; old requests wait to be rewritten and don't count (as on Home).
    const cards = await tx
      .select()
      .from(hqApprovals)
      .where(and(eq(hqApprovals.status, "pending"), isNotNull(hqApprovals.why)))
      .orderBy(asc(hqApprovals.createdAt))
      .limit(WORK_LIST_MAX);
    const done = await tx
      .select()
      .from(hqMissions)
      .where(and(eq(hqMissions.status, "done"), gte(hqMissions.doneAt, dayStart)))
      .orderBy(desc(hqMissions.doneAt))
      .limit(WORK_LIST_MAX);
    const waiting: WorkItem[] = [
      ...cards.map((c) => ({ id: c.id, kind: "card" as const, from: c.role, title: scrubHqText(c.title), line: null, at: c.createdAt.toISOString() })),
      ...stuck.map((m) => ({
        id: m.id,
        kind: "mission" as const,
        from: m.role,
        title: scrubHqText(m.title),
        line: m.status === "waiting" ? "Ready for your look" : plain(m.blockedReason),
        at: m.updatedAt.toISOString(),
      })),
    ].slice(0, WORK_LIST_MAX);
    return {
      tz,
      moving: moving.map((m) => ({
        id: m.id,
        kind: "mission",
        from: m.role,
        title: scrubHqText(m.title),
        line: plain(m.progress),
        at: m.updatedAt.toISOString(),
      })),
      waiting,
      doneToday: done.map((m) => ({
        id: m.id,
        kind: "mission",
        from: m.role,
        title: scrubHqText(m.title),
        line: plain(m.result),
        at: (m.doneAt ?? m.updatedAt).toISOString(),
      })),
    };
  });
}
