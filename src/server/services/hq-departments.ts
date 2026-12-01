import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import type { Database } from "../db/client";
import { HQ_ROLES, hqChats, hqMissions, hqRoomMessages, type HqRole } from "../db/schema";
import { buildDepartmentCards, type DeptCard, type DeptInput } from "../hq/department-lines";
import { liveNow } from "../hq/state";
import { isHqRole } from "../hq/team";
import { timed } from "../hq/validate";
import { scrubHqText } from "./hq";

/**
 * Home's department cards (owner, 2026-12-01): what each department last finished, what it is on now and what is next, from
 * hq_missions, the live lines of hq_chats and its own `done` messages. Real records only, owner operations data, scrubbed
 * texts, no AI. Plain data (dates stay dates here; the page formats them).
 */
export async function hqDepartments(db: Database, now: Date = new Date()): Promise<DeptCard[]> {
  const { open, finished, chats, doneMsgs } = await timed(db, async (tx) => ({
    open: await tx
      .select()
      .from(hqMissions)
      .where(inArray(hqMissions.status, ["doing", "todo"]))
      .orderBy(desc(hqMissions.updatedAt))
      .limit(400),
    finished: await tx.select().from(hqMissions).where(eq(hqMissions.status, "done")).orderBy(desc(hqMissions.doneAt)).limit(80),
    chats: await tx
      .select({ id: hqChats.id, role: hqChats.role, liveState: hqChats.liveState, liveLine: hqChats.liveLine, liveAt: hqChats.liveAt, status: hqChats.status })
      .from(hqChats)
      .where(isNotNull(hqChats.liveAt)),
    doneMsgs: await tx
      .select({ role: hqRoomMessages.fromRole, body: hqRoomMessages.body, at: hqRoomMessages.createdAt })
      .from(hqRoomMessages)
      .where(and(eq(hqRoomMessages.level, "done"), eq(hqRoomMessages.held, false)))
      .orderBy(desc(hqRoomMessages.createdAt))
      .limit(80),
  }));
  const sessionRole = new Map<string, HqRole>();
  for (const m of open) if (m.status === "doing" && m.sessionId) sessionRole.set(m.sessionId, m.role);
  const liveOf = new Map<HqRole, string>();
  for (const c of chats) {
    const line = liveNow(c, now);
    if (!line) continue;
    // A desk task's own chat (no department) works for the department of the mission it is on.
    const role = c.role && isHqRole(c.role) ? c.role : sessionRole.get(c.id);
    if (role && !liveOf.has(role)) liveOf.set(role, scrubHqText(line));
  }
  const inputs: DeptInput[] = HQ_ROLES.map((role) => ({
    role,
    missions: [...open, ...finished]
      .filter((m) => m.role === role)
      .map((m) => ({ title: scrubHqText(m.title), status: m.status, priority: m.priority, createdAt: m.createdAt, updatedAt: m.updatedAt, doneAt: m.doneAt })),
    doneMessages: doneMsgs.filter((m) => m.role === role).map((m) => ({ body: scrubHqText(m.body), at: m.at })),
    live: liveOf.get(role) ?? null,
  }));
  return buildDepartmentCards(inputs);
}
