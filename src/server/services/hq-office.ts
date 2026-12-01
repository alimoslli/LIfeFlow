import { and, desc, gte, inArray, isNotNull, ne } from "drizzle-orm";
import type { Database } from "../db/client";
import { HQ_ROLES, hqActivity, hqChats, hqMissions, type HqRole } from "../db/schema";
import { formatIn } from "@/lib/dates";
import { buildChatLinks, type ChatLinks } from "../hq/chat-links";
import { nextWake } from "../hq/rounds";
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
  /** Asleep or offline (not working, and not on call): the Home's faces are dimmed. */
  asleep: boolean;
  /**
   * What they're doing now while working. Off (owner, 2026-11-29: "it should show what they're working on or when their
   * next run is"): the open mission they're on (doing first, then high priority), else their last recorded step, else
   * that their plate is clear. Never made up.
   */
  line: string;
  /** Off only: when they next run ("Next run Sun 3:07 AM"), or that they run when he messages them. Null while working. */
  next: string | null;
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
const RANK = { doing: 0, blocked: 1, waiting: 2, todo: 3 } as const;
const PRIORITY = { high: 0, normal: 1, low: 2 } as const;

/** Wording for an off desk (owner, 2026-11-29). Exported for the tests. */
export const OFF = {
  last: (text: string) => `Last: ${text}`,
  clear: "Nothing on their plate",
  next: (at: Date, tz: string) => `Next run ${formatIn(at, tz, "EEE h:mm a")}`,
  onCall: "Runs when you message them",
} as const;

/** When an off head next runs: their next scheduled round, or (no round: Design, the AI Lab) when he messages them. */
export function nextRunLine(role: HqRole, now: Date, tz: string): string {
  const wake = nextWake(role, now);
  return wake ? OFF.next(wake.at, tz) : OFF.onCall;
}

export async function hqOffice(db: Database, now: Date = new Date()): Promise<HqOffice> {
  const snap = await officeSnapshot(db, now);
  const { tz, activity, chats, missions, open } = await timed(db, async (tx) => ({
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
    open: await tx
      .select({ role: hqMissions.role, title: hqMissions.title, status: hqMissions.status, priority: hqMissions.priority, at: hqMissions.updatedAt })
      .from(hqMissions)
      .where(inArray(hqMissions.status, ["doing", "blocked", "waiting", "todo"]))
      .orderBy(desc(hqMissions.updatedAt))
      .limit(300),
  }));
  const onPlate = new Map<HqRole, string>();
  const ranked = [...open].sort(
    (a, b) =>
      RANK[a.status as keyof typeof RANK] - RANK[b.status as keyof typeof RANK] ||
      PRIORITY[a.priority] - PRIORITY[b.priority] ||
      b.at.getTime() - a.at.getTime(),
  );
  for (const m of ranked) if (!onPlate.has(m.role)) onPlate.set(m.role, m.title);
  const busy = new Map<HqRole, Set<string>>();
  const mark = (role: HqRole, chat: string) => busy.set(role, (busy.get(role) ?? new Set()).add(chat));
  for (const c of chats) {
    if (!liveNow(c, now)) continue;
    if (c.role) mark(c.role, c.id);
    // A desk task's own chat (no department) works for the department of the mission it's on.
    else for (const m of missions) if (m.sessionId === c.id) mark(m.role, c.id);
  }
  const desks = {} as Record<HqRole, Desk>;
  for (const role of HQ_ROLES) {
    const card = snap.employees.find((e) => e.role === role);
    const working = card?.state === "working";
    const steps = activity
      .filter((a) => a.role === role)
      .slice(0, DESK_STEPS)
      .map((a) => ({ text: clip(scrubHqText(a.text)), at: a.at.toISOString() }));
    const plate = onPlate.get(role);
    desks[role] = {
      role,
      working,
      asleep: card?.state === "sleeping" || card?.state === "offline",
      line: working && card ? clip(scrubHqText(card.line)) : plate ? clip(scrubHqText(plate), 60) : steps[0] ? OFF.last(clip(steps[0].text, 54)) : OFF.clear,
      next: working ? null : nextRunLine(role, now, tz),
      steps,
      busyChats: busy.get(role)?.size ?? 0,
    };
  }
  return { desks, tz };
}

/** Every head's Claude Code chat to open (hq/chat-links.ts): the chat busy right now, else the main one. Never a guess. */
export async function hqChatLinks(db: Database, now: Date = new Date()): Promise<ChatLinks> {
  const { chats, missions } = await timed(db, async (tx) => ({
    chats: await tx
      .select({
        id: hqChats.id,
        role: hqChats.role,
        isPrimary: hqChats.isPrimary,
        status: hqChats.status,
        liveState: hqChats.liveState,
        liveLine: hqChats.liveLine,
        liveAt: hqChats.liveAt,
        lastCheckinAt: hqChats.lastCheckinAt,
      })
      .from(hqChats)
      .where(ne(hqChats.status, "archived")),
    missions: await tx
      .select({ role: hqMissions.role, sessionId: hqMissions.sessionId })
      .from(hqMissions)
      .where(and(inArray(hqMissions.status, ["doing"]), isNotNull(hqMissions.sessionId))),
  }));
  const missionRole = new Map<string, HqRole>();
  for (const m of missions) if (m.sessionId) missionRole.set(m.sessionId, m.role);
  return buildChatLinks(chats, HQ_ROLES, now, missionRole);
}
