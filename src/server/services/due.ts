import { and, desc, eq, gte, isNotNull, isNull, ne } from "drizzle-orm";
import { addDaysStr, localDateOf, localToInstant, startOfLocalDay, todayIn, weekStart } from "@/lib/dates";
import { isDueEvent } from "@/lib/next-up";
import { normalizeText } from "@/lib/utils";
import { calendarEvents, courses } from "../db/schema";
import { once, type UserScope } from "../db/with-user";
import { listAssignments, type AssignmentView } from "./school";
import { listTasks } from "./tasks";

/**
 * One list of everything that is due (audit 2026-12-02, finding 2; owner's yes). Three tables hold due things, each with its
 * own done flag: to-dos (`tasks`), assignments and a one-off delivery on the calendar (`calendar_events.done_at`). Each page
 * used to read only one of them. This is the one read: To-dos, School, a class's page and the To-dos door's count all use it.
 * It reads the three where they are and merges them, so ticking an item ticks its real record (each source's own action, with
 * its own star: `task:` or `assignment:`); nothing is copied or merged in the database.
 */

export type DueView = AssignmentView | "open";
export type DueCourse = { id: string; name: string; code: string | null; color: string | null };
type AssignmentRow = Awaited<ReturnType<typeof listAssignments>>[number];
type TaskRow = Awaited<ReturnType<typeof listTasks>>[number];
export type DueEventRow = { id: string; title: string; startsAt: Date; allDay: boolean; kind: string; source: string };

export type DueItem = {
  /** `task:<id>`, `assignment:<id>` or `event:<id>`, the same keys the sky's rewards use */
  key: string;
  source: "task" | "assignment" | "event";
  id: string;
  title: string;
  /** an all-day thing is due by the end of its day, like an assignment's */
  dueAt: Date | null;
  dueAllDay: boolean;
  done: boolean;
  completedAt: Date | null;
  course: DueCourse | null;
  /** the real record, for the page that draws it */
  assignment?: AssignmentRow;
  task?: TaskRow;
  event?: DueEventRow;
};

/** A delivery on the calendar counts from this far back (open) and this far back (done): older ones are history, not "due". */
export const EVENT_OPEN_DAYS_BACK = 14;
export const EVENT_DONE_DAYS_BACK = 60;
/**
 * An open assignment more than this long past due is old history (a Canvas import of last term, never ticked): it stays out of
 * Overdue, To-dos and the door's count, and is still on its class's page, where it can be ticked.
 */
export const OVERDUE_DAYS_BACK = 14;

/** Whether something due at `dueAt` is in the window `view` names: the same rules `listAssignments` uses in SQL. Pure. */
export function inDueView(view: DueView, done: boolean, dueAt: Date | null, tz: string, now: Date): boolean {
  if (view === "all") return true;
  if (view === "completed") return done;
  if (done) return false;
  if (view === "open") return true;
  if (!dueAt) return false;
  const today = todayIn(tz, now);
  const t = dueAt.getTime();
  const startToday = startOfLocalDay(today, tz).getTime();
  if (view === "today") return t >= startToday && t < startOfLocalDay(addDaysStr(today, 1), tz).getTime();
  if (view === "week") return t >= startToday && t < startOfLocalDay(addDaysStr(weekStart(today), 7), tz).getTime();
  if (view === "next7") return t >= startToday && t < startOfLocalDay(addDaysStr(today, 8), tz).getTime();
  if (view === "upcoming") return t >= now.getTime();
  return t < now.getTime(); // overdue
}

/**
 * Nothing links a to-do to an assignment, so the same piece of work is told apart by what a person sees: the same words, due the
 * same day, in the same class (a to-do with no class matches any), and both open or both done. Assignments win over to-dos, and
 * to-dos over calendar deliveries, so the item that stays is the one with the richest record. Pure.
 */
export function withoutRepeats(items: DueItem[], tz: string): DueItem[] {
  const rank = { assignment: 0, task: 1, event: 2 } as const;
  const kept: DueItem[] = [];
  const seen = new Map<string, (string | null)[]>();
  for (const it of [...items].sort((a, b) => rank[a.source] - rank[b.source])) {
    const key = `${normalizeText(it.title)}|${it.dueAt ? localDateOf(it.dueAt, tz) : "nodate"}|${it.done}`;
    const classes = seen.get(key) ?? [];
    const courseId = it.course?.id ?? null;
    if (classes.some((c) => c === null || courseId === null || c === courseId)) continue;
    classes.push(courseId);
    seen.set(key, classes);
    kept.push(it);
  }
  const keptKeys = new Set(kept.map((i) => i.key));
  return items.filter((i) => keptKeys.has(i.key));
}

const priorityRank = (t: TaskRow | undefined) => (t ? ({ urgent: 0, high: 1, medium: 2, low: 3 }[t.priority] ?? 2) : 2);

async function courseMap(scope: UserScope) {
  const rows = await once(scope, "due:courses", () =>
    scope.tx.select({ id: courses.id, name: courses.name, code: courses.code, color: courses.color }).from(courses).where(eq(courses.userId, scope.userId)),
  );
  return new Map(rows.map((c) => [c.id, c]));
}

async function listDueEvents(scope: UserScope, view: DueView, opts: { courseId?: string; now: Date }) {
  const wantsOpen = view !== "completed";
  const wantsDone = view === "completed" || view === "all";
  const out: (typeof calendarEvents.$inferSelect)[] = [];
  const base = [
    eq(calendarEvents.userId, scope.userId),
    isNull(calendarEvents.recurrence),
    ne(calendarEvents.kind, "class"),
    // Canvas's due dates already arrive as assignments
    ne(calendarEvents.source, "canvas"),
    ...(opts.courseId ? [eq(calendarEvents.courseId, opts.courseId)] : []),
  ];
  const back = (days: number) => new Date(opts.now.getTime() - days * 86_400_000);
  if (wantsOpen) {
    const rows = await scope.tx
      .select()
      .from(calendarEvents)
      .where(and(...base, isNull(calendarEvents.doneAt), gte(calendarEvents.startsAt, back(EVENT_OPEN_DAYS_BACK))));
    out.push(...rows);
  }
  if (wantsDone) {
    const rows = await scope.tx
      .select()
      .from(calendarEvents)
      .where(and(...base, isNotNull(calendarEvents.doneAt), gte(calendarEvents.startsAt, back(EVENT_DONE_DAYS_BACK))))
      .orderBy(desc(calendarEvents.doneAt))
      .limit(100);
    out.push(...rows);
  }
  return out.filter((e) => isDueEvent(e.title));
}

/**
 * Everything due for this person, from the three places, each with where it came from, its class, its due time and whether it's
 * done. `view` takes School's windows (today, next7, upcoming, overdue, completed, all) and `open` (not done, dated or not, what
 * To-dos lists). `courseId` keeps one class; `onlyWithClass` keeps what belongs to a class (School's Due is by class). Done things
 * are never in an open window, so they never read as next or due. Subtasks stay inside their to-do.
 */
export async function listDue(
  scope: UserScope,
  tz: string,
  opts: { view?: DueView; courseId?: string; onlyWithClass?: boolean; limit?: number; now?: Date } = {},
): Promise<DueItem[]> {
  const now = opts.now ?? new Date();
  const view = opts.view ?? "open";
  const limit = opts.limit ?? 300;
  const items: DueItem[] = [];

  // sequential: this runs inside one transaction
  const assigned = await listAssignments(scope, tz, { view, courseId: opts.courseId, limit, now });
  const staleBefore = now.getTime() - OVERDUE_DAYS_BACK * 86_400_000;
  const trimsStale = !opts.courseId && (view === "open" || view === "overdue");
  for (const a of assigned) {
    if (trimsStale && a.status !== "done" && a.dueAt && a.dueAt.getTime() < staleBefore) continue;
    items.push({
      key: `assignment:${a.id}`,
      source: "assignment",
      id: a.id,
      title: a.title,
      dueAt: a.dueAt,
      dueAllDay: a.dueAllDay,
      done: a.status === "done",
      completedAt: a.completedAt,
      course: a.course,
      assignment: a,
    });
  }

  const byCourse = await courseMap(scope);
  const status = view === "completed" ? "done" : view === "all" ? "all" : "open";
  const todos = await listTasks(scope, { status, courseId: opts.courseId, topLevelOnly: true, limit });
  for (const t of todos) {
    const done = t.status === "done";
    if (!inDueView(view, done, t.dueAt, tz, now)) continue;
    items.push({
      key: `task:${t.id}`,
      source: "task",
      id: t.id,
      title: t.title,
      dueAt: t.dueAt,
      dueAllDay: t.dueAllDay,
      done,
      completedAt: t.completedAt,
      course: t.courseId ? (byCourse.get(t.courseId) ?? null) : null,
      task: t,
    });
  }

  for (const e of await listDueEvents(scope, view, { courseId: opts.courseId, now })) {
    const done = !!e.doneAt;
    // an all-day delivery is due by the end of its day, like an assignment with no time
    const dueAt = e.allDay ? localToInstant(localDateOf(e.startsAt, tz), null, tz) : e.startsAt;
    if (!inDueView(view, done, dueAt, tz, now)) continue;
    items.push({
      key: `event:${e.id}`,
      source: "event",
      id: e.id,
      title: e.title,
      dueAt,
      dueAllDay: e.allDay,
      done,
      completedAt: e.doneAt,
      course: e.courseId ? (byCourse.get(e.courseId) ?? null) : null,
      event: { id: e.id, title: e.title, startsAt: e.startsAt, allDay: e.allDay, kind: e.kind, source: e.source },
    });
  }

  const merged = withoutRepeats(items, tz).filter((i) => !opts.onlyWithClass || i.course);
  const finishedOrder = view === "completed";
  merged.sort((a, b) => {
    if (finishedOrder) return (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0);
    const ta = a.dueAt?.getTime() ?? Infinity;
    const tb = b.dueAt?.getTime() ?? Infinity;
    return ta - tb || priorityRank(a.task) - priorityRank(b.task) || a.title.localeCompare(b.title);
  });
  return merged.slice(0, limit);
}

/** How many things are still open, from all three places and without repeats: the To-dos door's count. */
export async function openDueCount(scope: UserScope, tz: string, now = new Date()) {
  return (await listDue(scope, tz, { view: "open", limit: 500, now })).length;
}
