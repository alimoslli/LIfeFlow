import { NOT_SURE_AFTER_DAYS } from "./overdue-check";
import { addDaysStr, daysBetween, localDateOf, type DateStr } from "./dates";

/**
 * To-dos as a sky of stars (owner's yes, 2026-12-06, picture 3). Pure: which day a to-do belongs to, how many stars a day
 * draws, and where a star and its name sit. Nothing here reads a record; the page hands in real ones.
 */

/** Up to this many to-dos in a day, each star carries its own name; more, the stars are the count and the names sit below. */
export const MAX_NAMED = 5;
/** The sky draws at most this many stars (three rows of five); the heading always says the real count. */
export const MAX_STARS = 15;
/** Names listed under the sky: more than this many scroll inside their own box. */
export const LIST_SCROLLS_AFTER = 12;
/** The tabs: today, the six days after it, then Later: what is dated past them (COO, 2026-12-06: a to-do with no date sits on
 *  Today as "any time", after the dated ones, and counts in Today's number). */
export const DAYS_SHOWN = 7;

export type Dated = { done: boolean; dueAt: Date | null; completedAt: Date | null };

/** The tab a to-do sits in: a date `YYYY-MM-DD` inside the week (no date is Today), "later" past the week, or null when it belongs on none. */
export function tabOf(item: Dated, today: DateStr, tz: string): DateStr | "later" | null {
  if (item.done) {
    // a done one shows where it was due, or today when it was finished today with its due day behind us
    const due = item.dueAt ? localDateOf(item.dueAt, tz) : null;
    const finished = item.completedAt ? localDateOf(item.completedAt, tz) : null;
    if (due && due >= today && due < addDaysStr(today, DAYS_SHOWN)) return due;
    if (finished === today) return today;
    if (due && due >= addDaysStr(today, DAYS_SHOWN)) return "later";
    return null;
  }
  if (!item.dueAt) return today; // no date: any time, so it waits on Today
  const due = localDateOf(item.dueAt, tz);
  if (due <= today) return today; // overdue sits with today: it is still to go
  if (daysBetween(today, due) >= DAYS_SHOWN) return "later";
  return due;
}

/** The days the tabs name, in order. */
export const weekFrom = (today: DateStr): DateStr[] => Array.from({ length: DAYS_SHOWN }, (_, i) => addDaysStr(today, i));

export type Slot = {
  /** left edge and width as a share of the sky's width: the same on every phone */
  left: number;
  width: number;
  /** top edge in px inside the stars' area */
  top: number;
};

/** The room one named star takes: the star, its name on up to two lines and a line under it. */
export const CARD_H = 104;
/** Every other star in a row sits this much lower, like the picture's scatter. */
export const DROP = 14;
const ROW_GAP = 8;
export const ROW_PITCH = CARD_H + DROP + ROW_GAP;

/** How many stars sit in each row for n named stars. One row up to 3, then two rows. */
export function rowsFor(n: number): number[] {
  if (n <= 0) return [];
  if (n <= 3) return [n];
  const first = Math.ceil(n / 2);
  return [first, n - first];
}

/** Where each of n (1 to MAX_NAMED) named stars sits. A row's stars share its width; a shorter row is centred. */
export function namedLayout(n: number): { slots: Slot[]; height: number } {
  const rows = rowsFor(Math.min(n, MAX_NAMED));
  const cols = Math.max(1, ...rows);
  const slots: Slot[] = [];
  rows.forEach((k, r) => {
    const w = 1 / cols;
    const start = (1 - k * w) / 2;
    for (let j = 0; j < k; j++) slots.push({ left: start + j * w, width: w, top: r * ROW_PITCH + (j % 2 === 1 ? DROP : 0) });
  });
  return { slots, height: rows.length * ROW_PITCH };
}

export const STAR_SIZE = 28;
export const STAR_PITCH = 40;
const STAR_COLS = 5;

/** Where each counted star sits on a heavy day: rows of five, every other row shifted half a star, never more than MAX_STARS. */
export function countLayout(n: number): { stars: { left: number; top: number }[]; height: number; shown: number } {
  const shown = Math.min(Math.max(0, n), MAX_STARS);
  const rows = Math.ceil(shown / STAR_COLS);
  const stars = Array.from({ length: shown }, (_, i) => {
    const r = Math.floor(i / STAR_COLS);
    const c = i % STAR_COLS;
    // 5 stars across 82% of the width; the second row is shifted by half a gap
    const gap = 0.18;
    return { left: 0.05 + c * gap + (r % 2 === 1 ? gap / 2 : 0), top: r * STAR_PITCH };
  });
  return { stars, height: rows * STAR_PITCH, shown };
}

/** A to-do list line's second line: the class, then when. Overdue is said as "from yesterday". */
export function overdueWords(due: DateStr, today: DateStr): string {
  const gap = daysBetween(due, today);
  if (gap <= 0) return "";
  if (gap >= NOT_SURE_AFTER_DAYS) return "Not sure";
  if (gap === 1) return "from yesterday";
  return `from ${gap} days ago`;
}

/** A day's order: what's dated first, by its time, then the undated ("any time") ones. Pass done-first or not as the page needs. */
export const byDue = (a: { dueAt: Date | null }, b: { dueAt: Date | null }) => (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity);
