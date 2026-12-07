/**
 * The Calendar by weeks (owner's pick, 2026-12-06, "Go with C"; pictures in docs/design/2026-12-06-calendar-weeks/): one real
 * week fills the screen (the person's own week start, Monday unless they chose Sunday, in their time zone) and a swipe moves a
 * week at a time. In the week you are in, the days already gone fold into one line, today leads, and when fewer than
 * `NEXT_WHEN_LEFT` days are left, the first `NEXT_SHOWN` days of next week follow, named. Each day is one row in plain words.
 * Pure: the page passes the agenda; nothing here reads the database or the clock.
 */
import type { PixelName } from "@/components/pixel/art";
import { addDaysStr, formatDateStr, formatIn, weekStart } from "./dates";
import { titleFor } from "./day-clock";

/** What the grid needs from an agenda item (`AgendaItem` in services/calendar.ts). */
export type WeekThing = {
  key: string;
  origin: "event" | "shift" | "assignment" | "task";
  kind: string;
  title: string;
  allDay: boolean;
  startsAt: Date;
  endsAt: Date | null;
  /** False for a point in time (a deadline): it has a due time, not a span. */
  blocksTime?: boolean;
  done?: boolean;
};

const QUIZ = /\bquiz/i;
const EXAM = /\b(exam|midterm|final|test)\b/i;
const MEETING = /\b(meeting|meet|advisor|office hours|1:1|standup|stand-up|interview)\b/i;

const isExam = (t: WeekThing) => t.kind === "exam" || (t.origin === "event" && (QUIZ.test(t.title) || EXAM.test(t.title)));
const isClass = (t: WeekThing) => t.origin === "event" && t.kind === "class" && !isExam(t);
const isShift = (t: WeekThing) => t.origin === "shift" || (t.origin === "event" && t.kind === "work");
/** Something to hand in or finish by a time: assignments, to-dos and deadline events (an exam is counted as an exam). */
const isDue = (t: WeekThing) => !isExam(t) && (t.origin === "assignment" || t.origin === "task" || t.kind === "deadline");

/** The thing's pixel picture: the same family as the tabs (16 x 16). */
export function thingIcon(t: WeekThing): PixelName {
  if (isShift(t)) return "shift";
  if (isExam(t)) return "exam";
  if (t.origin === "task") return "todo";
  if (t.origin === "assignment" || t.kind === "deadline") return "note";
  if (t.kind === "class") return "class";
  if (MEETING.test(t.title)) return "person";
  if (t.kind === "study") return "books";
  if (t.kind === "appointment") return "pin";
  if (t.kind === "reminder") return "bell";
  return "calendar";
}

/** The busiest day of a set: the most things, earliest first on a tie; null when none has two or more. */
function fullDay(days: string[], byDay: Map<string, WeekThing[]>): string | null {
  let best: string | null = null;
  let most = 1;
  for (const day of days) {
    const n = (byDay.get(day) ?? []).length;
    if (n > most) {
      best = day;
      most = n;
    }
  }
  return best;
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "7 classes, 3 shifts, 2 quizzes and 4 things due"; empty when nothing counts. */
export function countLine(things: WeekThing[]): string {
  const live = things.filter((t) => !t.done);
  const exams = live.filter(isExam);
  const allQuiz = exams.length > 0 && exams.every((t) => QUIZ.test(t.title));
  const parts = [
    [live.filter(isClass).length, "class", "classes"],
    [live.filter(isShift).length, "shift", "shifts"],
    [exams.length, allQuiz ? "quiz" : "exam", allQuiz ? "quizzes" : "exams"],
    [live.filter(isDue).length, "thing due", "things due"],
  ] as const;
  const said = parts.filter(([n]) => n > 0).map(([n, one, many]) => plural(n, one, many));
  const other = live.length - live.filter((t) => isClass(t) || isShift(t) || isExam(t) || isDue(t)).length;
  if (other > 0) said.push(plural(other, "other plan", "other plans"));
  if (said.length <= 1) return said.join("");
  return `${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}`;
}

/**
 * The one line under a week's title that sums it up (the picture's "Next week: 7 classes, 3 shifts, 2 quizzes and 4
 * things due. Tuesday is the full day."). `now` decides what's still left in the week you are in. Facts only.
 */
export function weekLine(week: string[], byDay: Map<string, WeekThing[]>, today: string, now: Date, startsOn: 0 | 1 = 1): { lead: string; rest: string } {
  const thisWeek = week.includes(today);
  const past = !thisWeek && week[6] < today;
  const nextWeek = !thisWeek && week[0] === addDaysStr(weekStart(today, startsOn), 7);
  const all = week.flatMap((d) => byDay.get(d) ?? []);
  const ended = (t: WeekThing) => (t.endsAt ?? t.startsAt).getTime() <= now.getTime() && !t.allDay;
  const left = thisWeek ? week.filter((d) => d >= today).flatMap((d) => (byDay.get(d) ?? []).filter((t) => (d > today ? true : !ended(t)))) : all;

  if (thisWeek) {
    const counts = countLine(left);
    const restDays = week.filter((d) => d > today);
    const leftToday = (byDay.get(today) ?? []).filter((t) => !ended(t) && !t.done).length;
    const busy = fullDay(week, byDay);
    const busyAhead = busy !== null && busy >= today;
    const busyWords = busy ? `${formatDateStr(busy, "EEEE")} ${busyAhead ? "is" : "was"} the full day` : null;
    if (counts) return { lead: "This week:", rest: `${counts} left.${busyWords ? ` ${busyWords}.` : ""}` };
    if (all.length === 0) return { lead: "This week is clear.", rest: restDays.length ? "Nothing planned yet." : "" };
    const said = [busyWords, leftToday === 0 ? "nothing is left today" : null].filter((x): x is string => !!x).join("; ");
    return { lead: "This week is nearly done.", rest: said ? `${said.charAt(0).toUpperCase()}${said.slice(1)}.` : "" };
  }

  const lead = nextWeek ? "Next week:" : `Week of ${formatDateStr(week[0], "MMM d")}:`;
  const counts = countLine(all);
  if (!counts) return { lead, rest: past ? "Nothing was planned." : "Nothing planned yet." };
  const busy = fullDay(week, byDay);
  return { lead, rest: `${counts}.${busy ? ` ${formatDateStr(busy, "EEEE")} ${past ? "was" : "is"} the full day.` : ""}` };
}

/** A day row shows this many things; a fuller day shows this many and "and N more" (its sheet has them all). */
export const ROW_SHOWS = 3;
/** Near a week's end, next week's first days follow today's week, named. */
export const NEXT_WHEN_LEFT = 3;
export const NEXT_SHOWN = 3;
/** How far a swipe goes: weeks back and ahead of the week you are in. */
export const WEEKS_BACK = 4;
export const WEEKS_AHEAD = 8;

/** The week's start (its first day) for every week the screen can swipe to, oldest first, and which one is the week you are in. */
export function weekStarts(today: string, startsOn: 0 | 1 = 1): { starts: string[]; current: number } {
  const here = weekStart(today, startsOn);
  const starts = Array.from({ length: WEEKS_BACK + 1 + WEEKS_AHEAD }, (_, n) => addDaysStr(here, (n - WEEKS_BACK) * 7));
  return { starts, current: WEEKS_BACK };
}

/** "This week", "Next week", "Last week", else "Week of Jan 11". */
export function weekTitle(start: string, today: string, startsOn: 0 | 1 = 1): string {
  const here = weekStart(today, startsOn);
  if (start === here) return "This week";
  if (start === addDaysStr(here, 7)) return "Next week";
  if (start === addDaysStr(here, -7)) return "Last week";
  return `Week of ${formatDateStr(start, "MMM d")}`;
}

/** "Dec 7 to 13", "Nov 30 to Dec 6". */
export function weekSpan(start: string): string {
  const end = addDaysStr(start, 6);
  return `${formatDateStr(start, "MMM d")} to ${formatDateStr(end, end.slice(5, 7) === start.slice(5, 7) ? "d" : "MMM d")}`;
}

/**
 * How the week you are in is laid out: the days already gone (folded into one line), today and the days left, and, when
 * fewer than NEXT_WHEN_LEFT days are left, next week's first NEXT_SHOWN days. Any other week is just its seven days.
 */
export function weekLayout(start: string, today: string): { past: string[]; days: string[]; next: string[] } {
  const all = Array.from({ length: 7 }, (_, k) => addDaysStr(start, k));
  if (!all.includes(today)) return { past: [], days: all, next: [] };
  const past = all.filter((d) => d < today);
  const days = all.filter((d) => d >= today);
  const next = days.length < NEXT_WHEN_LEFT ? Array.from({ length: NEXT_SHOWN }, (_, k) => addDaysStr(all[6], k + 1)) : [];
  return { past, days, next };
}

/** Names longer than this are shortened on their row (the sheet has the whole name). */
export const NAME_MAX = 24;

/** A thing's name on its row: a shift is "Work" (its place is in the sheet); a long name ends at a whole word, then "…". */
export function thingName(t: WeekThing): string {
  const name = titleFor(t.title, t.origin).title.trim();
  if (name.length <= NAME_MAX) return name;
  const cut = name.slice(0, NAME_MAX);
  const space = cut.lastIndexOf(" ");
  // never mid-word: back up to the last space, unless that leaves almost nothing (one very long word)
  const kept = (space >= 8 ? cut.slice(0, space) : cut).replace(/[\s:,;·–-]+$/u, "");
  return `${kept}…`;
}

/** A thing's time on its row: "10 AM", "1:30 PM", "4 to 9 PM", "due 11:59 PM", "all day". */
export function thingTime(t: WeekThing, tz: string): string {
  if (t.allDay) return "all day";
  const at = (d: Date, ampm: boolean) => formatIn(d, tz, `${formatIn(d, tz, "mm") === "00" ? "h" : "h:mm"}${ampm ? " a" : ""}`);
  if (t.origin === "assignment" || t.origin === "task" || t.blocksTime === false) return `due ${at(t.startsAt, true)}`;
  if (t.origin === "shift" && t.endsAt) {
    const same = formatIn(t.startsAt, tz, "a") === formatIn(t.endsAt, tz, "a");
    return `${at(t.startsAt, !same)} to ${at(t.endsAt, true)}`;
  }
  return at(t.startsAt, true);
}
