/**
 * The Calendar as a real month (owner's yes on the picture, 2026-12-06, `docs/design/2026-12-06-simple-app/approved/v6-1-calendar.webp`):
 * a grid with day numbers; the week you are in is open (each thing as its pixel icon and one short word, in the day's order),
 * the other weeks are small rows with one block per thing. One line of words sums up the open week. No arc and no timeline.
 * Pure: the page passes the agenda; nothing here reads the database or the clock.
 */
import type { PixelName } from "@/components/pixel/art";
import { addDaysStr, formatDateStr, monthEnd, weekStart } from "./dates";

/** What the grid needs from an agenda item (`AgendaItem` in services/calendar.ts). */
export type MonthThing = {
  key: string;
  origin: "event" | "shift" | "assignment" | "task";
  kind: string;
  title: string;
  allDay: boolean;
  startsAt: Date;
  endsAt: Date | null;
  done?: boolean;
};

/** A day shows at most this many things in the open week; its sheet has the rest. */
export const SHOWN_A_DAY = 4;

const QUIZ = /\bquiz/i;
const EXAM = /\b(exam|midterm|final|test)\b/i;
const MEETING = /\b(meeting|meet|advisor|office hours|1:1|standup|stand-up|interview)\b/i;

const isExam = (t: MonthThing) => t.kind === "exam" || (t.origin === "event" && (QUIZ.test(t.title) || EXAM.test(t.title)));
const isClass = (t: MonthThing) => t.origin === "event" && t.kind === "class" && !isExam(t);
const isShift = (t: MonthThing) => t.origin === "shift" || (t.origin === "event" && t.kind === "work");
/** Something to hand in or finish by a time: assignments, to-dos and deadline events (an exam is counted as an exam). */
const isDue = (t: MonthThing) => !isExam(t) && (t.origin === "assignment" || t.origin === "task" || t.kind === "deadline");

/** The thing's pixel picture: the same family as the tabs (16 x 16). */
export function thingIcon(t: MonthThing): PixelName {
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

/** A course code at the start of a class's title ("MATH 152" → "MATH", "PSY101 Lecture" → "PSY"). */
const CODE = /^([A-Z]{2,5})\s?-?\d{2,4}[A-Z]?\b/;
const MAX_WORD = 6;

function firstWord(title: string): string {
  const w = title.replace(/^[^\p{L}\p{N}]+/u, "").split(/[\s·:,–-]+/)[0] ?? "";
  return w.length > MAX_WORD ? `${w.slice(0, MAX_WORD - 1)}.` : w;
}

/** The one short word under a thing's icon: "PSY", "Work", "Due", "To-do", "Quiz", "Exam", "Meet", or its first word. */
export function thingWord(t: MonthThing): string {
  if (isShift(t)) return "Work";
  if (isExam(t)) return QUIZ.test(t.title) ? "Quiz" : "Exam";
  if (t.origin === "task") return "To-do";
  if (t.origin === "assignment" || t.kind === "deadline") return "Due";
  const code = t.title.trim().match(CODE);
  if (code) return code[1];
  if (t.kind !== "class" && MEETING.test(t.title)) return "Meet";
  return firstWord(t.title) || "Plan";
}

/** The weeks (Monday first) that hold the month, each as its seven dates. */
export function monthWeeks(month: string): string[][] {
  const first = weekStart(month);
  const last = weekStart(monthEnd(month));
  const weeks: string[][] = [];
  for (let w = first; w <= last; w = addDaysStr(w, 7)) weeks.push(Array.from({ length: 7 }, (_, n) => addDaysStr(w, n)));
  return weeks;
}

/**
 * Which week is open: the one asked for (its Monday or any of its days) when it's in the grid; else the week holding the
 * chosen day; else the week you are in; else the month's first week.
 */
export function openWeekIndex(weeks: string[][], today: string, opts: { week?: string | null; date?: string | null } = {}): number {
  const holding = (day: string | null | undefined) => (day ? weeks.findIndex((w) => w.includes(day)) : -1);
  for (const day of [opts.week, opts.date, today]) {
    const i = holding(day);
    if (i >= 0) return i;
  }
  return 0;
}

/** The busiest day of a set: the most things, earliest first on a tie; null when none has two or more. */
function fullDay(days: string[], byDay: Map<string, MonthThing[]>): string | null {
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
export function countLine(things: MonthThing[]): string {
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
 * The one line under the grid that sums up the open week (the picture's "Next week: 7 classes, 3 shifts, 2 quizzes and 4
 * things due. Tuesday is the full day."). `now` decides what's still left in the week you are in. Facts only.
 */
export function weekLine(week: string[], byDay: Map<string, MonthThing[]>, today: string, now: Date): { lead: string; rest: string } {
  const thisWeek = week.includes(today);
  const past = !thisWeek && week[6] < today;
  const nextWeek = !thisWeek && week[0] === addDaysStr(weekStart(today), 7);
  const all = week.flatMap((d) => byDay.get(d) ?? []);
  const ended = (t: MonthThing) => (t.endsAt ?? t.startsAt).getTime() <= now.getTime() && !t.allDay;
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
