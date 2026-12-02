import { and, eq, gte, inArray, isNull, lt, ne } from "drizzle-orm";
import { addDaysStr, formatDateStr, localDateOf, localTimeOf, startOfLocalDay } from "@/lib/dates";
import { alreadyLine, sameWork, studyWords } from "@/lib/same-work";
import { assignments, calendarEvents, courses, employers, tasks, workShifts } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { resolveCourse } from "./school";
import { shiftInstants } from "./work";

/**
 * "Is this already on their sky?" (owner, 2026-12-02: the same exam was added twice, once read off the screen and once told).
 *
 * One small matcher shared by the circle's "Put them on your sky?" card, the screen save, and the to-do and event tools. It looks
 * through the person's own assignments, open to-dos and one-off events for the same piece of work in the same week (same course when
 * a course is known), by the words of the title (`sameWork`, lib/same-work.ts). A study block is a different thing from the exam it is
 * for: it never matches the exam, but it is linked to it (`studyFor`), so "study for it" lands before the exam that is already there.
 */

export type OnSky = {
  kind: "assignment" | "to-do" | "event";
  id: string;
  title: string;
  course: string | null;
  courseId: string | null;
  date: string;
  time: string | null;
};

const NEAR_DAYS = 3;
const STUDY_LOOKAHEAD_DAYS = 30;

type Ref = { courseId?: string | null; courseName?: string | null };

async function courseWords(scope: UserScope, ref: Ref): Promise<{ id: string | null; words: string[] }> {
  if (!ref.courseId && !ref.courseName) return { id: null, words: [] };
  const found = ref.courseId ? await resolveCourse(scope, { courseId: ref.courseId }) : await resolveCourse(scope, { courseName: ref.courseName });
  const c = found.course;
  // an unknown course name still names words that are in the title ("Chem 101: Midterm")
  return { id: c?.id ?? null, words: [c?.name, c?.code, ref.courseName].filter((x): x is string => !!x) };
}

/** Everything on their sky that is due or happens from `from` (inclusive) to `to` (exclusive), as one list. */
async function around(scope: UserScope, tz: string, from: string, to: string, courseId: string | null): Promise<OnSky[]> {
  const start = startOfLocalDay(from, tz);
  const end = startOfLocalDay(to, tz);
  // a course is named by its name and its code ("Introduction to Biology BIO 110"): both are words of a title that mean the course, not the work
  const names = new Map(
    (await scope.tx.select({ id: courses.id, name: courses.name, code: courses.code }).from(courses).where(eq(courses.userId, scope.userId))).map((c) => [
      c.id,
      [c.name, c.code].filter(Boolean).join(" "),
    ]),
  );
  const out: OnSky[] = [];
  const due = await scope.tx
    .select()
    .from(assignments)
    .where(
      and(
        eq(assignments.userId, scope.userId),
        gte(assignments.dueAt, start),
        lt(assignments.dueAt, end),
        ...(courseId ? [eq(assignments.courseId, courseId)] : []),
      ),
    );
  for (const a of due)
    out.push({
      kind: "assignment",
      id: a.id,
      title: a.title,
      course: names.get(a.courseId) ?? null,
      courseId: a.courseId,
      date: localDateOf(a.dueAt!, tz),
      time: a.dueAllDay ? null : localTimeOf(a.dueAt!, tz),
    });
  const todos = await scope.tx
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.userId, scope.userId),
        ne(tasks.status, "done"),
        isNull(tasks.parentId),
        gte(tasks.dueAt, start),
        lt(tasks.dueAt, end),
        ...(courseId ? [eq(tasks.courseId, courseId)] : []),
      ),
    );
  for (const t of todos)
    out.push({
      kind: "to-do",
      id: t.id,
      title: t.title,
      course: t.courseId ? (names.get(t.courseId) ?? null) : null,
      courseId: t.courseId,
      date: localDateOf(t.dueAt!, tz),
      time: t.dueAllDay ? null : localTimeOf(t.dueAt!, tz),
    });
  const events = await scope.tx
    .select()
    .from(calendarEvents)
    .where(
      and(
        eq(calendarEvents.userId, scope.userId),
        isNull(calendarEvents.recurrence),
        gte(calendarEvents.startsAt, start),
        lt(calendarEvents.startsAt, end),
        // a class meeting is never "the same" as a piece of work
        inArray(calendarEvents.kind, ["exam", "study", "personal", "other", "appointment", "reminder"]),
        ...(courseId ? [eq(calendarEvents.courseId, courseId)] : []),
      ),
    );
  for (const e of events)
    out.push({
      kind: "event",
      id: e.id,
      title: e.title,
      course: e.courseId ? (names.get(e.courseId) ?? null) : null,
      courseId: e.courseId,
      date: localDateOf(e.startsAt, tz),
      time: e.allDay ? null : localTimeOf(e.startsAt, tz),
    });
  return out;
}

/**
 * The same thing, already there: same week (3 days either side), same course when one is known, same words. A study block is matched
 * only against study blocks, and only on its own day (two study times on two days are two blocks).
 */
export async function findOnSky(scope: UserScope, tz: string, q: Ref & { title: string; date: string }): Promise<OnSky | null> {
  const { id, words } = await courseWords(scope, q);
  const study = studyWords(q.title).study;
  const list = study
    ? await around(scope, tz, q.date, addDaysStr(q.date, 1), id)
    : await around(scope, tz, addDaysStr(q.date, -NEAR_DAYS), addDaysStr(q.date, NEAR_DAYS + 1), id);
  const same = list.filter((x) => sameWork(q.title, x.title, words.concat(x.course ?? "")));
  // the nearest day first
  same.sort((a, b) => Math.abs(Date.parse(a.date) - Date.parse(q.date)) - Math.abs(Date.parse(b.date) - Date.parse(q.date)));
  return same[0] ?? null;
}

/** The exam, quiz or assignment a study block is for: the next one from the block's day on whose words the block's title names. */
export async function studyFor(scope: UserScope, tz: string, q: Ref & { title: string; date: string }): Promise<OnSky | null> {
  if (!studyWords(q.title).study) return null;
  const { id, words } = await courseWords(scope, q);
  const list = await around(scope, tz, q.date, addDaysStr(q.date, STUDY_LOOKAHEAD_DAYS), id);
  const target = studyWords(q.title).rest;
  const hits = list
    .filter((x) => !studyWords(x.title).study && sameWork(target, x.title, words.concat(x.course ?? "")))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return hits[0] ?? null;
}

/** "already on your sky: Calculus midterm, Thu, Dec 3" */
export const alreadyOnSkyLine = (x: OnSky) => alreadyLine(x.title, x.date, formatDateStr);

/** One Jarvis-shaped answer for a save that would have been a copy. */
export const alreadyOnSky = (asked: string, x: OnSky) => ({ asked, id: x.id, kind: x.kind, title: x.title, day: x.date, message: alreadyOnSkyLine(x) });

// ---------------------------------------------------------------- the circle's card

const DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

type Marked = { already?: string | null };
/** What a circled part of the screen read (ScheduleProposal), with each thing that is already on their sky marked in words. */
export type MarkableProposal = {
  classes: ({ name: string; days: number[]; startTime: string } & Marked)[];
  jobs: {
    name: string;
    weekly?: unknown[];
    shifts?: ({ date: string; startTime: string; endTime: string } & Marked)[];
  }[];
  deadlines?: ({ title: string; courseName?: string | null; dueDate: string } & Marked)[];
};

/**
 * Marks the proposal's rows that are already saved ("already on your sky: ..."), so the card can say "Already on your sky" and leave them
 * out of the save. Reads only; a row it can't be sure about is left unmarked (a missed copy is better than a hidden new thing).
 */
export async function markOnSky<T extends MarkableProposal>(scope: UserScope, tz: string, p: T): Promise<T> {
  for (const d of p.deadlines ?? []) {
    const hit = await findOnSky(scope, tz, { title: d.title, courseName: d.courseName, date: d.dueDate });
    if (hit) d.already = alreadyOnSkyLine(hit);
  }
  for (const c of p.classes) {
    const found = await resolveCourse(scope, { courseName: c.name });
    if (!found.course) continue;
    const weekly = await scope.tx
      .select({ startsAt: calendarEvents.startsAt, recurrence: calendarEvents.recurrence })
      .from(calendarEvents)
      .where(and(eq(calendarEvents.userId, scope.userId), eq(calendarEvents.courseId, found.course.id), eq(calendarEvents.kind, "class")));
    const covered = new Set(weekly.filter((e) => e.recurrence && localTimeOf(e.startsAt, tz) === c.startTime).flatMap((e) => e.recurrence?.byDay ?? []));
    if (c.days.length && c.days.every((d) => covered.has(d)))
      c.already = `already on your sky: ${found.course.name}, ${c.days.map((d) => DAY_ABBR[d]).join(" ")}`;
  }
  const jobs = p.jobs.some((j) => j.shifts?.length) ? await listJobs(scope) : [];
  for (const j of p.jobs) {
    const job = jobs.find((e) => plain(e.name) === plain(j.name));
    if (!job) continue;
    for (const s of j.shifts ?? []) {
      const at = shiftInstants(s.date, s.startTime, s.endTime, tz).startsAt;
      if (job.shifts.some((x) => x.startsAt.getTime() === at.getTime() && x.status !== "cancelled"))
        s.already = `already on your sky: ${job.name}, ${formatDateStr(s.date)}`;
    }
  }
  return p;
}

async function listJobs(scope: UserScope) {
  const all = await scope.tx.select({ id: employers.id, name: employers.name }).from(employers).where(eq(employers.userId, scope.userId));
  const shifts = all.length
    ? await scope.tx
        .select({ employerId: workShifts.employerId, startsAt: workShifts.startsAt, status: workShifts.status })
        .from(workShifts)
        .where(and(eq(workShifts.userId, scope.userId), gte(workShifts.startsAt, new Date(Date.now() - 86_400_000))))
    : [];
  return all.map((e) => ({ ...e, shifts: shifts.filter((s) => s.employerId === e.id) }));
}

/**
 * The check every new to-do or event goes through before it is saved: a copy of something already on their sky comes back as `copy`
 * (nothing is saved), and a study block for an exam or assignment that is already there comes back with `forThis`, the one to link to.
 */
export async function beforeSaving(scope: UserScope, tz: string, q: Ref & { title: string; date?: string | null }) {
  if (!q.date) return { copy: null, forThis: null };
  const copy = await findOnSky(scope, tz, { ...q, date: q.date });
  if (copy) return { copy, forThis: null };
  return { copy: null, forThis: await studyFor(scope, tz, { ...q, date: q.date }) };
}

/** What a linked study block says about the work it is for ("For: Calculus midterm, Thu, Dec 3"), and a warning when it is not before it. */
export function forThisNote(blockDate: string, x: OnSky) {
  return { note: `For: ${x.title}, ${formatDateStr(x.date)}`, afterIt: blockDate > x.date };
}
