import { eq } from "drizzle-orm";
import { addDaysStr, dayOfWeek, daysBetween, formatDateStr, localDateOf, localTimeOf, localToInstant } from "@/lib/dates";
import { courseLabel, examLabel } from "@/lib/course-label";
import { users } from "../../db/schema";
import type { UserScope } from "../../db/with-user";
import { busyAgenda, createEvent, findConflicts, restAfterNightShifts, type AgendaItem } from "../calendar";
import { ServiceError } from "../errors";
import { getAssignment, listAssignments } from "../school";
import {
  DAY_CAP_MINUTES,
  DUE_BUFFER_MINUTES,
  greedyPlan,
  MAX_WORKS,
  SESSION_LENGTHS,
  SLOT_MINUTES,
  whatGives,
  type Busy,
  type Gives,
  type PlanDay,
  type PlanInput,
  type PlanWork,
} from "./model";
import { budgetedSolver } from "./solve";

/**
 * "Plan my week" (owner's yes, 2026-12-03; docs/backlog/2026-12-03-plan-my-week.md, ADR 0038): our code lays out work
 * sessions for the next 7 days from the person's real records, and says which one rule would have to give when the week
 * can't hold everything. The skyling only words the result. Nothing is booked here without `bookWeekPlan`, which a person's
 * Confirm runs; every booking comes back with the chat's Undo. Nothing about money is read.
 */

export const PLAN_DAYS = 7;

/** Is the planner on? Off until the owner turns it on for everyone (`PLAN_MY_WEEK=on`). */
export const plannerOn = () => process.env.PLAN_MY_WEEK === "on";

/** "Plan my week →" sits under Today's note on Sundays, in their own time zone (owner's yes on the picture, 2026-12-03). */
export const planWeekToday = (tz: string, now: Date) => plannerOn() && dayOfWeek(localDateOf(now, tz)) === 0;

/** The hours a session may use, and the hours the person studies in when they've said (their own setting). */
const WINDOW = { start: "09:00", end: "22:00" } as const;
const STUDY_HOURS = {
  morning: ["08:00", "12:00"],
  afternoon: ["12:00", "17:00"],
  evening: ["17:00", "22:00"],
  night: ["19:00", "23:30"],
} as const;

/**
 * How long a piece of work needs, before the learned model (ADR 0023, "how long their work really takes") exists. A
 * starting estimate by kind; big written work by its words. Said as an estimate, never as their own pace.
 */
const BIG = /\b(essay|paper|report|project|presentation|thesis|portfolio|proposal|research)\b/i;
export function estimateMinutes(a: { kind: string; title: string }) {
  if (a.kind === "exam") return 180;
  if (a.kind === "project" || BIG.test(a.title)) return 240;
  if (a.kind === "quiz" || a.kind === "reading" || a.kind === "discussion" || a.kind === "other") return 60;
  return 120; // an assignment or a lab
}

const clock = (d: Date, tz: string) => {
  const [h, m] = localTimeOf(d, tz).split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
};

export type WeekBlock = { workId: string; title: string; date: string; start: string; end: string; minutes: number; when: string };
export type WeekPlan = {
  from: string;
  to: string;
  blocks: WeekBlock[];
  /** Work that doesn't fully fit, in hours and minutes left over. */
  short: { workId: string; title: string; minutes: number; due: string }[];
  /** The one change that makes everything fit, when there is one. */
  gives: { rule: "shift_moves"; shift: string; when: string } | { rule: "longer_days"; hoursADay: number } | { rule: "nothing_fits"; minutes: number } | null;
  /** Pieces of work with nothing left to plan (already booked enough). */
  covered: string[];
  /** Work due later than the MAX_WORKS soonest, not planned this time (said in plain words). */
  leftOut: string[];
  /** The estimates are starting guesses until the person's own pace is learned. */
  estimates: "by_kind";
};

async function studyHours(scope: UserScope) {
  const [u] = await scope.tx.select({ prefs: users.preferences }).from(users).where(eq(users.id, scope.userId));
  const pref = u?.prefs?.studyTime;
  return pref ? STUDY_HOURS[pref] : null;
}

const studyFor = (a: { kind: string; title: string; course: { code: string | null; name: string } }) => {
  const course = courseLabel(a.course);
  return a.kind === "exam" || a.kind === "quiz" ? `Study for ${examLabel(course, a.kind, a.title)}` : `Work on ${a.title}`;
};

/** Minutes of study already booked before the deadline whose title names the work or its course. */
function alreadyBooked(agenda: AgendaItem[], now: Date, dueAt: Date, names: string[]) {
  return agenda
    .filter(
      (i) =>
        i.origin === "event" &&
        i.kind === "study" &&
        i.endsAt &&
        i.startsAt > now &&
        i.startsAt < dueAt &&
        names.some((n) => n.length >= 3 && i.title.toLowerCase().includes(n.toLowerCase())),
    )
    .reduce((m, i) => m + (i.endsAt!.getTime() - i.startsAt.getTime()) / 60_000, 0);
}

/** The person's real week as the planner's input: the days, what holds time in them, and the work due. */
export async function weekInput(
  scope: UserScope,
  tz: string,
  now: Date,
): Promise<{ input: PlanInput; titles: Map<string, string>; covered: string[]; leftOut: string[]; from: string; to: string }> {
  const from = localDateOf(now, tz);
  const to = addDaysStr(from, PLAN_DAYS - 1);
  const agenda = await busyAgenda(scope, tz, addDaysStr(from, -1), to, { now });
  const timed = agenda.filter((i) => i.blocksTime && i.endsAt && !i.allDay);
  const busy: Busy[] = timed.map((i) => ({
    id: `${i.origin}:${i.id}:${i.startsAt.getTime()}`,
    kind: i.origin === "shift" ? "shift" : (i.kind ?? i.origin),
    title: i.title,
    startsAt: i.startsAt,
    endsAt: i.endsAt!,
  }));
  for (const i of timed) {
    if (i.origin !== "shift") continue;
    for (const r of restAfterNightShifts([i], tz))
      busy.push({
        id: `rest:${i.id}:${i.startsAt.getTime()}`,
        kind: "rest",
        title: "Rest after a night shift",
        startsAt: r.startsAt,
        endsAt: r.endsAt!,
        of: `shift:${i.id}:${i.startsAt.getTime()}`,
      });
  }
  const hours = await studyHours(scope);
  const end = hours?.[1] && hours[1] > WINDOW.end ? hours[1] : WINDOW.end;
  const days: PlanDay[] = [];
  for (let d = from; d <= to; d = addDaysStr(d, 1)) {
    const startsAt = new Date(Math.max(localToInstant(d, WINDOW.start, tz).getTime(), d === from ? now.getTime() : 0));
    const endsAt = localToInstant(d, end, tz);
    const dayStart = localToInstant(d, "00:00", tz).getTime();
    const dayEnd = localToInstant(addDaysStr(d, 1), "00:00", tz).getTime();
    days.push({
      date: d,
      window: { startsAt, endsAt: endsAt > startsAt ? endsAt : startsAt },
      busy: busy.filter((b) => b.endsAt.getTime() > dayStart && b.startsAt.getTime() < dayEnd),
      preferred: hours ? { startsAt: localToInstant(d, hours[0], tz), endsAt: localToInstant(d, hours[1], tz) } : null,
    });
  }
  const open = (await listAssignments(scope, tz, { view: "next7", now, limit: 60 })).filter(
    (a) => a.dueAt && a.dueAt > now && localDateOf(a.dueAt, tz) <= addDaysStr(to, 1),
  );
  const titles = new Map<string, string>();
  const covered: string[] = [];
  const work: PlanWork[] = [];
  for (const a of open) {
    const course = courseLabel(a.course);
    const need = estimateMinutes(a) - alreadyBooked(agenda, now, a.dueAt!, [course ?? "", a.course.name, a.title]);
    const title = studyFor(a);
    titles.set(a.id, title);
    if (need <= 0) {
      covered.push(title);
      continue;
    }
    work.push({
      id: a.id,
      title,
      dueAt: a.dueAt!,
      dueDate: localDateOf(a.dueAt!, tz),
      sitting: a.kind === "exam" || a.kind === "quiz",
      needMinutes: Math.ceil(need / 30) * 30,
    });
  }
  // the pieces due soonest, at most MAX_WORKS, so the problem stays small; the rest are named, never dropped silently
  work.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  const leftOut = work.slice(MAX_WORKS).map((w) => w.title);
  return { input: { days, work: work.slice(0, MAX_WORKS) }, titles, covered, leftOut, from, to };
}

function wordsOfGives(g: Gives | null, tz: string): WeekPlan["gives"] {
  if (!g) return null;
  if (g.rule === "shift_moves")
    return { rule: "shift_moves", shift: g.busy.title, when: `${formatDateStr(localDateOf(g.busy.startsAt, tz), "EEEE")} at ${clock(g.busy.startsAt, tz)}` };
  if (g.rule === "longer_days") return { rule: "longer_days", hoursADay: g.dayCapMinutes / 60 };
  return g;
}

/** The plan for the next 7 days. Read only: nothing is booked. */
export async function planWeek(scope: UserScope, tz: string, now: Date): Promise<WeekPlan> {
  const { input, covered, leftOut, from, to } = await weekInput(scope, tz, now);
  // one time budget for the plan and every what-if (QA, 2026-12-03); out of time, the first-free-slot rule plans the week
  const solve = budgetedSolver();
  const plan = (await solve(input)) ?? greedyPlan(input);
  const gives = plan.short.length ? await whatGives(input, plan, solve) : null;
  return {
    from,
    to,
    blocks: plan.placed.map((p) => {
      const date = localDateOf(p.startsAt, tz);
      return {
        workId: p.work,
        title: p.title,
        date,
        start: localTimeOf(p.startsAt, tz).slice(0, 5),
        end: localTimeOf(p.endsAt, tz).slice(0, 5),
        minutes: p.minutes,
        when: `${daysBetween(from, date) === 0 ? "Today" : formatDateStr(date, "EEEE")} at ${clock(p.startsAt, tz)}`,
      };
    }),
    short: plan.short.map((s) => ({
      workId: s.work,
      title: s.title,
      minutes: s.minutes,
      due: `${formatDateStr(localDateOf(s.dueAt, tz), "EEEE")} at ${clock(s.dueAt, tz)}`,
    })),
    gives: wordsOfGives(gives, tz),
    covered,
    leftOut,
    estimates: "by_kind",
  };
}

/**
 * Books the sessions a person said yes to, under the planner's own rules (QA, 2026-12-03: never trust the request more than
 * the plan). Each is checked again: the work is theirs, still open and still needs time this week; the session is 60, 90 or
 * 120 minutes on the half hour, inside the week, ends an hour before it's due (and an exam or quiz is never studied on its
 * own day); one a day for each piece; a piece gets at most what it needs plus half an hour; a day holds at most 4 hours of
 * them; and the time is still free. The title comes from their record, never the request. What can't be booked comes back
 * in `skipped` with the reason.
 */
export async function bookWeekPlan(scope: UserScope, tz: string, now: Date, blocks: { workId: string; date: string; start: string; end: string }[]) {
  if (!blocks.length) throw new ServiceError("There's nothing in the plan to book.");
  const { input, from, to } = await weekInput(scope, tz, now);
  const need = new Map(input.work.map((w) => [w.id, w]));
  const created: { id: string; title: string; start: string; end: string; forWork: string }[] = [];
  const skipped: { title: string; why: string }[] = [];
  const perDay = new Map<string, number>();
  const perWork = new Map<string, number>();
  const workDay = new Set<string>();
  for (const b of blocks.slice(0, 30)) {
    const work = await getAssignment(scope, b.workId); // theirs, or not found
    const title = studyFor(work);
    const startsAt = localToInstant(b.date, b.start, tz);
    const endsAt = localToInstant(b.date, b.end, tz);
    const minutes = (endsAt.getTime() - startsAt.getTime()) / 60_000;
    const w = need.get(work.id);
    const skip = (why: string) => skipped.push({ title, why });
    if (work.status === "done") {
      skip("already done");
      continue;
    }
    if (!w) {
      skip("it doesn't need more time this week");
      continue;
    }
    const onGrid = Number(b.start.slice(3)) % SLOT_MINUTES === 0;
    const late = endsAt.getTime() > w.dueAt.getTime() - DUE_BUFFER_MINUTES * 60_000 || (w.sitting && b.date >= w.dueDate);
    if (b.date < from || b.date > to || startsAt <= now || !onGrid || !(SESSION_LENGTHS as readonly number[]).includes(minutes) || late) {
      skip("outside this week's plan");
      continue;
    }
    if (workDay.has(`${work.id}|${b.date}`)) {
      skip("one session a day for each thing");
      continue;
    }
    if ((perWork.get(work.id) ?? 0) + minutes > w.needMinutes + SLOT_MINUTES) {
      skip("it already has the time it needs");
      continue;
    }
    if ((perDay.get(b.date) ?? 0) + minutes > DAY_CAP_MINUTES) {
      skip("that day already has 4 hours of work planned");
      continue;
    }
    const day = await busyAgenda(scope, tz, b.date, b.date, { now });
    const probe: AgendaItem = {
      key: "new",
      origin: "event",
      id: "new",
      title,
      startsAt,
      endsAt,
      allDay: false,
      kind: "study",
      color: null,
      subtitle: null,
      href: "",
      blocksTime: true,
    };
    const rest = restAfterNightShifts(day, tz).some((r) => r.endsAt && r.startsAt < endsAt && r.endsAt > startsAt);
    if (rest || findConflicts([...day, probe]).some((c) => c.a.id === "new" || c.b.id === "new")) {
      skip("that time isn't free any more");
      continue;
    }
    const row = await createEvent(
      scope,
      tz,
      { title, date: b.date, startTime: b.start, endTime: b.end, kind: "study", courseId: work.course.id, description: `For ${work.title}` },
      "jarvis",
    );
    perDay.set(b.date, (perDay.get(b.date) ?? 0) + minutes);
    perWork.set(work.id, (perWork.get(work.id) ?? 0) + minutes);
    workDay.add(`${work.id}|${b.date}`);
    created.push({ id: row.id, title: row.title, start: `${b.date} ${b.start}`, end: `${b.date} ${b.end}`, forWork: work.title });
  }
  return { created, skipped, viewAt: `/calendar?date=${blocks[0].date}` };
}

/** "Mon 4 – 6 PM · Work on Essay draft": one line a session, for the Confirm card, from their own records. */
export async function sessionLines(scope: UserScope, blocks: { workId: string; date: string; start: string; end: string }[]) {
  const titles = new Map<string, string>();
  const lines: string[] = [];
  for (const b of blocks) {
    if (!titles.has(b.workId)) titles.set(b.workId, await getAssignment(scope, b.workId).then(studyFor, () => "Study"));
    lines.push(`${formatDateStr(b.date, "EEE")} ${span(b.start, b.end)} · ${titles.get(b.workId)}`);
  }
  return lines;
}

const hm = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return { h, text: `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}`, pm: h >= 12 };
};
/** "4 – 6 PM", or "11 AM – 1 PM" when it crosses noon. */
function span(start: string, end: string) {
  const a = hm(start);
  const b = hm(end);
  return a.pm === b.pm ? `${a.text} – ${b.text} ${b.pm ? "PM" : "AM"}` : `${a.text} ${a.pm ? "PM" : "AM"} – ${b.text} ${b.pm ? "PM" : "AM"}`;
}
