import { addDaysStr, daysBetween, formatDateStr } from "./dates";
import type { ClockItem } from "./day-clock";

/**
 * The proof (first-run spec B2, owner's yes 2026-12-01): when the first connection lands, the skyling's line names something
 * real that was just saved, with its day and time, and the one place two parts of the next 7 days meet. Worked out here from
 * the saved items alone, never by a model: nothing is said about a meeting unless the records hold it, and when nothing meets
 * the line says only what is true (the next saved thing, and that nothing bumps into anything else).
 *
 * What counts as meeting, in this order of weight: two timed things that overlap (a clash), a class and a shift (or any two
 * different kinds) with 60 minutes or less between them, and two things due the same evening. Two classes back to back, or two
 * shifts, are normal and are not a meeting.
 */
export type FirstProof = {
  /** "clash", "tight" (little time between), "late" (two things due the same night), "next" (nothing meets), "none" (nothing in 7 days). */
  kind: "clash" | "tight" | "late" | "next" | "none";
  /** The skyling's line. */
  line: string;
  /** The stop the sky opens on (a clock item's id), null for "none". */
  stopId: string | null;
  /** What was read, for the "Looking at your week" beat: "2 classes, 1 shift, 3 due dates". Null when there is nothing in the week. */
  counts: string | null;
};

const DAY = 1440;
const WEEK = 7 * DAY;
const TIGHT_MINUTES = 60;
const NIGHT = 17 * 60;

const REAL = new Set(["event", "shift", "assignment", "task"]);

/** "10:00 AM". Minutes since a midnight, so the day part is dropped. */
export function clockOfMinutes(min: number): string {
  const m = ((min % DAY) + DAY) % DAY;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const plain = (t: string) =>
  t
    .replace(/\p{Extended_Pictographic}️?/gu, "")
    .replace(/\s+/g, " ")
    .trim();

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function counts(items: ClockItem[]): string | null {
  const c = items.filter((i) => i.cat === "class" && i.kind === "block").length;
  const s = items.filter((i) => i.cat === "work").length;
  const d = items.filter((i) => i.kind === "due" && i.cat !== "work").length;
  const o = items.length - c - s - d;
  const parts = [c && plural(c, "class", "classes"), s && plural(s, "shift"), d && plural(d, "due date"), o > 0 && plural(o, "plan")].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/** `nowMin`: minutes since today's local midnight (the clock's own unit). Only saved items from now to 7 days on are read. */
export function firstProof(items: ClockItem[], today: string, nowMin: number): FirstProof {
  const week = items
    .filter((i) => !i.allDay && !i.done && !i.someday && !!i.origin && REAL.has(i.origin) && i.start >= nowMin && i.start < nowMin + WEEK)
    .sort((a, b) => a.start - b.start || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  if (!week.length) return { kind: "none", line: "", stopId: null, counts: null };

  const dayOf = (i: ClockItem) => Math.floor(i.start / DAY);
  const when = (i: ClockItem) => {
    const date = addDaysStr(today, dayOf(i));
    const diff = daysBetween(today, date);
    return diff === 0 ? "today" : diff === 1 ? "tomorrow" : diff >= 7 ? `next ${formatDateStr(date, "EEEE")}` : formatDateStr(date, "EEEE");
  };
  const name = (i: ClockItem) => plain(i.title) || "something";
  const blocks = week.filter((i) => i.kind === "block" && i.end != null);

  // 1. a clash: two blocks that overlap
  for (let a = 0; a < blocks.length; a++)
    for (let b = a + 1; b < blocks.length; b++) {
      const x = blocks[a];
      const y = blocks[b];
      if (y.start >= x.end!) break;
      if (dayOf(x) !== dayOf(y)) continue;
      return {
        kind: "clash",
        line: `${cap(when(x))}: your ${name(x)} runs ${clockOfMinutes(x.start)} to ${clockOfMinutes(x.end!)}, and your ${name(y)} starts at ${clockOfMinutes(y.start)}. They overlap. That's the one thing to sort out in your week.`,
        stopId: x.id,
        counts: counts(week),
      };
    }

  // 2. little time between two different kinds of thing
  let tight: { a: ClockItem; b: ClockItem; gap: number } | null = null;
  for (const x of blocks)
    for (const y of blocks) {
      if (x === y || x.cat === y.cat || dayOf(x) !== dayOf(y)) continue;
      const gap = y.start - x.end!;
      if (gap < 0 || gap > TIGHT_MINUTES) continue;
      if (!tight || x.start < tight.a.start) tight = { a: x, b: y, gap };
    }
  if (tight) {
    const { a, b, gap } = tight;
    return {
      kind: "tight",
      line: `${cap(when(a))}: your ${name(a)} ends at ${clockOfMinutes(a.end!)}, and your ${name(b)} starts at ${clockOfMinutes(b.start)}. ${
        gap === 0 ? "No time between them" : `${plural(gap, "minute")} between them`
      }. That's the tight spot in your week.`,
      stopId: a.id,
      counts: counts(week),
    };
  }

  // 3. two things due the same night
  const due = week.filter((i) => i.kind === "due" && i.start % DAY >= NIGHT);
  for (const first of due) {
    const group = due.filter((i) => dayOf(i) === dayOf(first));
    if (group.length >= 2) {
      const [x, y] = group;
      return {
        kind: "late",
        line: `${cap(when(x))} night: ${name(x)} is due at ${clockOfMinutes(x.start)}, and ${name(y)} at ${clockOfMinutes(y.start)}. Two things due the same night is the busy spot in your week.`,
        stopId: x.id,
        counts: counts(week),
      };
    }
  }

  // nothing meets: the next saved thing and a plain true line
  const next = week[0];
  return {
    kind: "next",
    line: `Your ${name(next)} is next: ${when(next)} at ${clockOfMinutes(next.start)}. ${
      week.length === 1 ? "It's the only thing on your sky this week." : "Nothing in your next 7 days bumps into anything else."
    }`,
    stopId: next.id,
    counts: counts(week),
  };
}
