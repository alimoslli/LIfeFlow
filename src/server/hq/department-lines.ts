import type { HqRole } from "../db/schema";

/**
 * One card per department on HQ's Home (owner, 2026-12-01: "I want to see what they completed and what's next"): the
 * latest finished thing, what it is on right now, and the next thing in its queue. Pure and from real records only: a line with
 * nothing real is left out, and a department with nothing at all gets no card. Nothing here is worded by a model.
 */

/** The order on Home: engineering first, the COO last (the owner's list). */
export const DEPARTMENT_ORDER: readonly HqRole[] = ["developer", "designer", "marketing", "researcher", "qa", "ailab", "finance", "support", "assistant"];

export type DeptMission = {
  title: string;
  status: "todo" | "doing" | "waiting" | "blocked" | "done" | "dropped";
  priority: "high" | "normal" | "low";
  createdAt: Date;
  updatedAt: Date;
  doneAt: Date | null;
};
export type DeptInput = {
  role: HqRole;
  missions: DeptMission[];
  /** Its own `done` messages in the room (what it did and how it checked it). */
  doneMessages: { body: string; at: Date }[];
  /** What its chat says it is doing right now, only while that chat is live. */
  live: string | null;
};
export type DeptCard = {
  role: HqRole;
  done: { text: string; at: Date } | null;
  now: { text: string; live: boolean } | null;
  next: { text: string } | null;
};

const PRIORITY = { high: 0, normal: 1, low: 2 } as const;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const plain = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** One department's three lines, or null when it has nothing real to show. */
export function buildDepartmentCard(d: DeptInput): DeptCard | null {
  const finished = [
    ...d.missions.filter((m) => m.status === "done").map((m) => ({ text: plain(m.title), at: m.doneAt ?? m.updatedAt })),
    ...d.doneMessages.map((m) => ({ text: plain(m.body), at: m.at })),
  ]
    .filter((x) => x.text)
    .sort((a, b) => b.at.getTime() - a.at.getTime())[0];

  const doing = d.missions
    .filter((m) => m.status === "doing" && plain(m.title))
    .sort((a, b) => PRIORITY[a.priority] - PRIORITY[b.priority] || b.updatedAt.getTime() - a.updatedAt.getTime())[0];
  const liveLine = plain(d.live);
  const now = doing ? { text: plain(doing.title), live: false } : liveLine ? { text: liveLine, live: true } : null;

  const next = d.missions
    .filter((m) => m.status === "todo" && plain(m.title) && plain(m.title) !== now?.text)
    .sort((a, b) => PRIORITY[a.priority] - PRIORITY[b.priority] || a.createdAt.getTime() - b.createdAt.getTime())[0];

  const card: DeptCard = {
    role: d.role,
    done: finished ? { text: clip(finished.text, 110), at: finished.at } : null,
    now: now ? { text: clip(now.text, 110), live: now.live } : null,
    next: next ? { text: clip(plain(next.title), 110) } : null,
  };
  return card.done || card.now || card.next ? card : null;
}

/** Every department that has something real, in the owner's order. */
export function buildDepartmentCards(inputs: DeptInput[]): DeptCard[] {
  const by = new Map(inputs.map((i) => [i.role, i]));
  return DEPARTMENT_ORDER.flatMap((r) => {
    const i = by.get(r);
    const c = i ? buildDepartmentCard(i) : null;
    return c ? [c] : [];
  });
}
