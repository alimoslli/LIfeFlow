import { addDaysStr, dayOfWeek } from "./dates";
import type { ClockItem } from "./day-clock";

/**
 * The first-run questions (spec, frames 4 to 6) and the one saved answer a later detector reads back (frame 7). Pure, so the
 * page, the action and the detector all agree on the words.
 */
export type SetupAsk = {
  key: string;
  ask: string;
  /** The line under the question. */
  hint: string;
  /** Tap answers (their own words are always allowed too); null means a sentence only. */
  choices: string[] | null;
  placeholder: string;
};

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * The first chip for "What usually goes wrong in your week?": the day of the next 7 that really holds the most (3 or more
 * things), as "Thursdays pile up". Without such a day it is the plain "Some days pile up", never a made-up day.
 */
export function pileChip(items: ClockItem[], today: string, nowMin: number): string {
  const per = new Map<number, number>();
  for (const i of items) {
    if (i.allDay || i.done || i.someday || !i.origin || !["event", "shift", "assignment", "task"].includes(i.origin)) continue;
    if (i.start < nowMin || i.start >= nowMin + 7 * 1440) continue;
    const dow = dayOfWeek(addDaysStr(today, Math.floor(i.start / 1440)));
    per.set(dow, (per.get(dow) ?? 0) + 1);
  }
  let best: [number, number] | null = null;
  for (const [d, n] of per) if (n >= 3 && (!best || n > best[1])) best = [d, n];
  return best ? `${DAYS[best[0]]}s pile up` : "Some days pile up";
}

/** The weekday (0 = Sunday) a saved answer says piles up ("Thursdays pile up", "thursdays are the busiest"), or null. */
export function pileUpWeekday(text: string): number | null {
  const m = text
    .toLowerCase()
    .match(/\b(sun|mon|tues?|wednes|thurs?|fri|satur)days?\b[^.]{0,20}\b(pile|piles|busy|busiest|worst|packed|hectic|crazy|heavy|hardest)/);
  if (!m) return null;
  return ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].findIndex((p) => m[1].startsWith(p.slice(0, 3)));
}
