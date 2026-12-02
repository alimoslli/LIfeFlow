import { and, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { assignments, calendarEvents, courses, employers, tasks, workShifts } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { scheduleSetupSchema, setUpSchedule } from "./schedule-setup";
import { ServiceError } from "./errors";
import { alreadyOnSkyLine, findOnSky } from "./on-sky";
import { importAssignments, resolveCourse } from "./school";
import { createTask } from "./tasks";

/**
 * "Put them on your sky" (sees-your-screen, owner 2026-12-02): what was read from a circled part of the screen and kept by the person
 * is saved through the same services a told schedule uses, and what was added can be taken back exactly.
 *
 * - Classes and shifts go through `setUpSchedule` (never twice, never a guessed class), with no pay: a rate is never read from a picture.
 * - A due date or exam is an ASSIGNMENT when its course shows and is one the person has (never guessed), otherwise a TO-DO (owner's choice).
 * - Undo removes exactly what this save added (found by comparing the person's rows before and after), only if it was made in the last hour.
 */

export const pinSchema = z.object({
  classes: scheduleSetupSchema.shape.classes,
  jobs: scheduleSetupSchema.shape.jobs,
  deadlines: scheduleSetupSchema.shape.deadlines,
});
export type PinInput = z.input<typeof pinSchema>;

/** The ids one save added. Small, and the only thing Undo needs. */
export type PinUndo = { events: string[]; shifts: string[]; assignments: string[]; tasks: string[]; courses: string[]; employers: string[] };
const KEYS = ["events", "shifts", "assignments", "tasks", "courses", "employers"] as const;
const UNDO_WINDOW_MS = 60 * 60_000;

const idsOf = async (scope: UserScope) => {
  const own = async (table: typeof calendarEvents | typeof workShifts | typeof assignments | typeof tasks | typeof courses | typeof employers) =>
    new Set((await scope.tx.select({ id: table.id }).from(table).where(eq(table.userId, scope.userId))).map((r) => r.id));
  return {
    events: await own(calendarEvents),
    shifts: await own(workShifts),
    assignments: await own(assignments),
    tasks: await own(tasks),
    courses: await own(courses),
    employers: await own(employers),
  };
};

export type PinResult = { classes: number; shifts: number; assignments: number; todos: number; jobs: number; undo: PinUndo; message: string };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function pinToSky(scope: UserScope, tz: string, input: PinInput, opts: { now?: Date } = {}): Promise<PinResult> {
  const d = pinSchema.parse(input);
  // pay is never read from a picture and never saved from this card
  const jobs = d.jobs.map((j) => ({ ...j, hourlyRateCents: null }));
  if (!d.classes.length && !jobs.length && !d.deadlines.length) throw new ServiceError("Keep at least one thing to add.");
  const before = await idsOf(scope);
  const now = opts.now ?? new Date();

  const r = await setUpSchedule(scope, tz, { classes: d.classes, jobs }, { now });
  // a due date is an assignment only when its course is shown AND is one the person has; otherwise it is a to-do (the course name stays in its title)
  const withCourse: typeof d.deadlines = [];
  const already: string[] = [];
  let todos = 0;
  for (const x of d.deadlines) {
    // the same exam or due date already on their sky (read off the screen before, or told) is never added again
    const there = await findOnSky(scope, tz, { title: x.title, courseName: x.courseName, date: x.dueDate });
    if (there) {
      already.push(alreadyOnSkyLine(there));
      continue;
    }
    const found = x.courseName ? await resolveCourse(scope, { courseName: x.courseName }) : null;
    if (found?.course) withCourse.push(x);
    else {
      await createTask(
        scope,
        tz,
        {
          title: x.courseName ? `${x.courseName}: ${x.title}` : x.title,
          dueDate: x.dueDate,
          dueTime: x.dueTime ?? null,
          priority: x.kind === "exam" ? "high" : "medium",
        },
        "jarvis",
      );
      todos++;
    }
  }
  const imported = withCourse.length
    ? await importAssignments(
        scope,
        tz,
        withCourse.map((x) => ({ title: x.title, courseName: x.courseName ?? undefined, kind: x.kind, dueDate: x.dueDate, dueTime: x.dueTime ?? undefined })),
        { source: "jarvis", now },
      )
    : null;

  const after = await idsOf(scope);
  const undo = Object.fromEntries(KEYS.map((k) => [k, [...after[k]].filter((id) => !before[k].has(id))])) as PinUndo;
  const result = {
    classes: r.classes.filter((c) => !c.alreadyOnCalendar).length,
    shifts: r.jobs.reduce((n, j) => n + j.shiftsAdded, 0),
    jobs: r.jobs.filter((j) => j.newJob).length,
    assignments: imported?.created.length ?? 0,
    todos,
  };
  const parts = [
    result.classes && plural(result.classes, "class", "classes"),
    result.shifts && plural(result.shifts, "shift"),
    result.assignments && plural(result.assignments, "assignment"),
    result.todos && plural(result.todos, "to-do"),
  ].filter(Boolean);
  if (!parts.length && !result.jobs)
    throw new ServiceError(already.length ? `${already[0][0].toUpperCase()}${already[0].slice(1)}.` : "Those are already on your sky.");
  const added = parts.length ? `Added ${parts.join(" and ")}.` : "Added your job.";
  return { ...result, undo, message: already.length ? `${added} Left out, ${already[0]}.` : added };
}

const idList = z.array(z.string().uuid()).max(300).default([]);
export const undoSchema = z.object({
  events: idList,
  shifts: idList,
  assignments: idList,
  tasks: idList,
  courses: idList,
  employers: idList,
});

/**
 * Takes back exactly what a save added: those rows, if they are the person's, were made in the last hour, and (for a to-do) were not
 * ticked or edited since. A class or job that the save created is removed only when nothing else uses it now. Returns what was removed.
 */
export async function undoPin(scope: UserScope, raw: unknown, now = new Date()) {
  const u = undoSchema.parse(raw);
  const since = new Date(now.getTime() - UNDO_WINDOW_MS);
  const gone = {
    events: u.events.length
      ? (
          await scope.tx
            .delete(calendarEvents)
            .where(and(eq(calendarEvents.userId, scope.userId), inArray(calendarEvents.id, u.events), gt(calendarEvents.createdAt, since)))
            .returning({ id: calendarEvents.id })
        ).length
      : 0,
    shifts: u.shifts.length
      ? (
          await scope.tx
            .delete(workShifts)
            .where(and(eq(workShifts.userId, scope.userId), inArray(workShifts.id, u.shifts), gt(workShifts.createdAt, since)))
            .returning({ id: workShifts.id })
        ).length
      : 0,
    assignments: u.assignments.length
      ? (
          await scope.tx
            .delete(assignments)
            .where(and(eq(assignments.userId, scope.userId), inArray(assignments.id, u.assignments), gt(assignments.createdAt, since)))
            .returning({ id: assignments.id })
        ).length
      : 0,
    // a to-do that was ticked or edited since is the person's now: it stays
    tasks: u.tasks.length
      ? (
          await scope.tx
            .delete(tasks)
            .where(
              and(
                eq(tasks.userId, scope.userId),
                inArray(tasks.id, u.tasks),
                gt(tasks.createdAt, since),
                eq(tasks.status, "todo"),
                sql`${tasks.updatedAt} - ${tasks.createdAt} < interval '1 second'`,
              ),
            )
            .returning({ id: tasks.id })
        ).length
      : 0,
  };
  // a course or job this save made goes only if nothing else points at it any more
  for (const id of u.courses) {
    const [used] = await scope.tx
      .select({
        n: sql<number>`(select count(*) from calendar_events where course_id = ${id}) + (select count(*) from assignments where course_id = ${id}) + (select count(*) from tasks where course_id = ${id})`,
      })
      .from(courses)
      .where(and(eq(courses.id, id), eq(courses.userId, scope.userId), gt(courses.createdAt, since)));
    if (used && Number(used.n) === 0) await scope.tx.delete(courses).where(and(eq(courses.id, id), eq(courses.userId, scope.userId)));
  }
  for (const id of u.employers) {
    const [used] = await scope.tx
      .select({ n: sql<number>`(select count(*) from work_shifts where employer_id = ${id})` })
      .from(employers)
      .where(and(eq(employers.id, id), eq(employers.userId, scope.userId), gt(employers.createdAt, since), ne(employers.source, "manual")));
    if (used && Number(used.n) === 0) await scope.tx.delete(employers).where(and(eq(employers.id, id), eq(employers.userId, scope.userId)));
  }
  const total = gone.events + gone.shifts + gone.assignments + gone.tasks;
  if (!total) throw new ServiceError("There's nothing to take back here.");
  return { removed: gone, message: "Took that back." };
}
