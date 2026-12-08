import { and, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { addDaysStr, localDateOf, localTimeOf, todayIn } from "@/lib/dates";
import { isAskable, overdueAnswer, type OverdueItem } from "@/lib/overdue-check";
import { assignments, courses, tasks } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { ServiceError } from "./errors";
import { updateAssignment } from "./school";
import { updateTask } from "./tasks";
import { canvasMarkId, forgetCanvas, rememberCanvas } from "./canvas-marks";
import { moveToTrash, restoreFromTrash } from "./trash";

export const STALE_CARD = "That one has changed since, so I left it.";
export type OverdueRef = { origin: "task" | "assignment"; id: string; due?: string };

/** Open work two or more days past due and not yet "Not sure" (lib/overdue-check.ts): what the skyling asks about. Facts only. */
export async function overdueToAsk(scope: UserScope, tz: string, now: Date): Promise<OverdueItem[]> {
  const out: OverdueItem[] = [];
  const as = await scope.tx
    .select({ id: assignments.id, title: assignments.title, dueAt: assignments.dueAt, code: courses.code, name: courses.name })
    .from(assignments)
    .innerJoin(courses, eq(courses.id, assignments.courseId))
    .where(and(eq(assignments.userId, scope.userId), ne(assignments.status, "done"), isNotNull(assignments.dueAt)));
  for (const a of as)
    if (isAskable(a.dueAt, now)) out.push({ origin: "assignment", id: a.id, title: a.title, course: a.code || a.name, due: localDateOf(a.dueAt!, tz) });
  const ts = await scope.tx
    .select({ id: tasks.id, title: tasks.title, dueAt: tasks.dueAt })
    .from(tasks)
    .where(and(eq(tasks.userId, scope.userId), ne(tasks.status, "done"), isNotNull(tasks.dueAt), isNull(tasks.parentId)));
  for (const t of ts) if (isAskable(t.dueAt, now)) out.push({ origin: "task", id: t.id, title: t.title, due: localDateOf(t.dueAt!, tz) });
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
}

type Undo = {
  items: {
    origin: "task" | "assignment";
    id: string;
    was: "done" | "moved" | "dropped";
    prev?: string;
    /** a repeating to-do's next copy, made by the tick */
    nextId?: string;
    date?: string;
    time?: string | null;
    trashId?: string;
    canvasId?: string;
  }[];
};

/** Applies one answer to every item named. Returns the words and what Undo needs. Ticking and moving are the person's own tap. */
export async function answerOverdue(scope: UserScope, tz: string, refs: OverdueRef[], choice: string, now: Date) {
  const answer = overdueAnswer(choice);
  if (!answer) throw new ServiceError("Pick one of the answers.");
  const undo: Undo = { items: [] };
  let n = 0;
  let changed = 0;
  for (const r of refs) {
    const table = r.origin === "task" ? tasks : assignments;
    const [row] = await scope.tx
      .select({ id: table.id, dueAt: table.dueAt, dueAllDay: table.dueAllDay, status: table.status })
      .from(table)
      .where(and(eq(table.id, r.id), eq(table.userId, scope.userId)));
    if (!row || row.status === "done") continue; // gone, or ticked meanwhile: nothing to change
    // the card was about this due day; if it moved since, the answer is about something else: leave it
    if (r.due && (!row.dueAt || localDateOf(row.dueAt, tz) !== r.due)) {
      changed++;
      continue;
    }
    if (answer.kind === "done") {
      let nextId: string | undefined;
      if (r.origin === "task") nextId = (await updateTask(scope, tz, r.id, { status: "done" })).next?.id;
      else await updateAssignment(scope, tz, r.id, { status: "done" });
      await pinCanvas(scope, r);
      undo.items.push({ origin: r.origin, id: r.id, was: "done", prev: row.status, ...(nextId && { nextId }) });
    } else if (answer.kind === "later") {
      const date = addDaysStr(todayIn(tz, now), answer.days);
      const time = row.dueAt && !row.dueAllDay ? localTimeOf(row.dueAt, tz) : null;
      const was = { date: row.dueAt ? localDateOf(row.dueAt, tz) : undefined, time };
      if (r.origin === "task") await updateTask(scope, tz, r.id, { dueDate: date, dueTime: time });
      else {
        await updateAssignment(scope, tz, r.id, { dueDate: date, dueTime: time });
        await rememberCanvas(scope, await canvasIdOf(scope, r), "movedAssignments"); // a Canvas sync keeps their day
        await pinCanvas(scope, r);
      }
      undo.items.push({ origin: r.origin, id: r.id, was: "moved", ...was });
    } else if (answer.kind === "drop") {
      const cid = r.origin === "assignment" ? await canvasIdOf(scope, r) : null;
      const t = await moveToTrash(scope, r.origin, r.id);
      await rememberCanvas(scope, cid, "droppedAssignments"); // a Canvas sync doesn't make it again // the 30-day trash, never deleted
      undo.items.push({ origin: r.origin, id: r.id, was: "dropped", trashId: t.trashId, ...(cid && { canvasId: cid }) });
    } else continue;
    n++;
  }
  if (!n && changed) return { text: STALE_CARD, undo: undefined };
  const many = n !== 1;
  const text =
    answer.kind === "done"
      ? n
        ? `Ticked ${many ? `${n} things` : "it"}. Nice.`
        : "Those are already done."
      : answer.kind === "later"
        ? n
          ? `Okay, ${many ? "they're" : "it's"} back on your sky ${answer.days === 1 ? "tomorrow" : answer.days === 7 ? "next week" : "in 3 days"}.`
          : "Nothing left to move."
        : answer.kind === "drop"
          ? n
            ? `Dropped ${many ? n + " things" : "it"}. ${many ? "They're" : "It's"} in the trash for 30 days if you change your mind.`
            : "Nothing left to drop."
          : "Okay, I'll leave it.";
  return { text, undo: n ? (undo as unknown as Record<string, unknown>) : undefined };
}

/** Puts things back; returns false when something couldn't be (the trash entry is gone). */
export async function undoOverdue(scope: UserScope, tz: string, undo: Record<string, unknown>) {
  let ok = true;
  for (const i of (undo as Undo).items ?? []) {
    if (i.was === "done") {
      const prev = i.prev === "in_progress" ? "in_progress" : "todo";
      if (i.origin === "task") await updateTask(scope, tz, i.id, { status: prev });
      else await updateAssignment(scope, tz, i.id, { status: prev });
      await pinCanvas(scope, i);
      // the next copy a repeating to-do made when it was ticked goes too (only if untouched)
      if (i.nextId) await scope.tx.delete(tasks).where(and(eq(tasks.id, i.nextId), eq(tasks.userId, scope.userId), eq(tasks.status, "todo")));
    } else if (i.was === "moved" && i.date) {
      if (i.origin === "task") await updateTask(scope, tz, i.id, { dueDate: i.date, dueTime: i.time ?? null });
      else {
        await updateAssignment(scope, tz, i.id, { dueDate: i.date, dueTime: i.time ?? null });
        await forgetCanvas(scope, await canvasIdOf(scope, i), "movedAssignments");
        await pinCanvas(scope, i);
      }
    } else if (i.was === "dropped" && i.trashId) {
      const back = await restoreFromTrash(scope, i.trashId).then(
        () => true,
        () => false,
      );
      if (back) await forgetCanvas(scope, i.canvasId, "droppedAssignments");
      else ok = false;
    }
  }
  return ok;
}

/** The Canvas id of an assignment that came from Canvas, else null. */
async function canvasIdOf(scope: UserScope, r: OverdueRef) {
  if (r.origin !== "assignment") return null;
  const [a] = await scope.tx
    .select({ source: assignments.source, pid: assignments.providerAssignmentId })
    .from(assignments)
    .where(and(eq(assignments.id, r.id), eq(assignments.userId, scope.userId)));
  return a ? canvasMarkId(a.source, a.pid) : null;
}

/** Editing an assignment rewrites its duplicate key; a Canvas one keeps `canvas:<id>` so the next sync finds this row, not a second one. */
async function pinCanvas(scope: UserScope, r: OverdueRef) {
  const cid = await canvasIdOf(scope, r);
  if (cid)
    await scope.tx
      .update(assignments)
      .set({ dedupeKey: `canvas:${cid}` })
      .where(and(eq(assignments.id, r.id), eq(assignments.userId, scope.userId)));
}
