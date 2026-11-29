import { and, desc, gte, inArray, isNotNull } from "drizzle-orm";
import type { Database } from "../db/client";
import { HQ_ROLES, hqActivity, hqChats, hqMissions, type HqRole } from "../db/schema";
import { DUTY, onDuty } from "../hq/rounds";
import { liveNow } from "../hq/state";
import { timed } from "../hq/validate";
import { officeSnapshot, ownerTimeZone, scrubHqText } from "./hq";

/**
 * The office on Headquarters' one screen (owner, 2026-11-29; ONE-SCREEN.md, Track 1 step 4): each head at their desk,
 * working or off from HQ's own state (employeeState: a running round, a live chat, a mission its chat checks in on),
 * what they're doing now from that state's own line (a live line or a check-in, never made up), their last steps from
 * the activity log, and how many of their chats are busy right now (the team's lit dots). Plain data the browser can
 * hold, owner operations data only, every text scrubbed. No AI is called.
 */

export type DeskStep = { text: string; at: string };
export type Desk = {
  role: HqRole;
  working: boolean;
  /** What they're doing now while working; otherwise when they're back ("Back at 8 AM") or "Off". */
  line: string;
  /** The last few things HQ recorded for them, newest first. */
  steps: DeskStep[];
  /** Their chats busy right now (their own, or a desk task's chat on one of their missions): the lit team dots. */
  busyChats: number;
};
export type HqOffice = { desks: Record<HqRole, Desk>; tz: string };

/** Steps shown in a head's sheet. */
export const DESK_STEPS = 3;
/** Activity older than this isn't "lately". */
const STEPS_WINDOW_MS = 7 * 24 * 3_600_000;

const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const startHour = () => `${DUTY.startHour % 12 || 12} ${DUTY.startHour < 12 ? "AM" : "PM"}`;

/** "Back at 8 AM" at night (the team's day starts then), "Off" in the day: nothing about what they did is guessed. */
export function offLine(now: Date, tz: string): string {
  return onDuty(now, tz) ? "Off" : `Back at ${startHour()}`;
}

export async function hqOffice(db: Database, now: Date = new Date()): Promise<HqOffice> {
  const snap = await officeSnapshot(db, now);
  const { tz, activity, chats, missions } = await timed(db, async (tx) => ({
    tz: await ownerTimeZone(tx),
    activity: await tx
      .select({ role: hqActivity.role, text: hqActivity.text, at: hqActivity.createdAt })
      .from(hqActivity)
      .where(and(isNotNull(hqActivity.role), gte(hqActivity.createdAt, new Date(now.getTime() - STEPS_WINDOW_MS))))
      .orderBy(desc(hqActivity.createdAt))
      .limit(300),
    chats: await tx
      .select({ id: hqChats.id, role: hqChats.role, liveState: hqChats.liveState, liveLine: hqChats.liveLine, liveAt: hqChats.liveAt, status: hqChats.status })
      .from(hqChats)
      .where(isNotNull(hqChats.liveAt)),
    missions: await tx
      .select({ role: hqMissions.role, sessionId: hqMissions.sessionId })
      .from(hqMissions)
      .where(and(inArray(hqMissions.status, ["doing"]), isNotNull(hqMissions.sessionId))),
  }));
  const busy = new Map<HqRole, Set<string>>();
  const mark = (role: HqRole, chat: string) => busy.set(role, (busy.get(role) ?? new Set()).add(chat));
  for (const c of chats) {
    if (!liveNow(c, now)) continue;
    if (c.role) mark(c.role, c.id);
    // A desk task's own chat (no department) works for the department of the mission it's on.
    else for (const m of missions) if (m.sessionId === c.id) mark(m.role, c.id);
  }
  const off = offLine(now, tz);
  const desks = {} as Record<HqRole, Desk>;
  for (const role of HQ_ROLES) {
    const card = snap.employees.find((e) => e.role === role);
    const working = card?.state === "working";
    desks[role] = {
      role,
      working,
      line: working && card ? clip(scrubHqText(card.line)) : off,
      steps: activity
        .filter((a) => a.role === role)
        .slice(0, DESK_STEPS)
        .map((a) => ({ text: clip(scrubHqText(a.text)), at: a.at.toISOString() })),
      busyChats: busy.get(role)?.size ?? 0,
    };
  }
  return { desks, tz };
}
