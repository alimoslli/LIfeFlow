import { z } from "zod";
import { moveToTrash } from "../../services/trash";
import { localDateOf, localTimeOf, startOfLocalDay, addDaysStr, dayWords } from "@/lib/dates";
import { createTask, getTask, listTasks, updateTask } from "../../services/tasks";
import { createProject, listProjects } from "../../services/notes";
import { hasStar } from "../../services/sky-home";
import { alreadyOnSky, beforeSaving, forThisNote } from "../../services/on-sky";
import { dateArg, defineTool, idArg, timeArg, type ToolContext } from "../tool";
import { courseArg, withCourseIds } from "./course-arg";

const priority = z.enum(["low", "medium", "high", "urgent"]);

export function presentTask(
  t: {
    id: string;
    title: string;
    status: string;
    priority: string;
    dueAt: Date | null;
    dueAllDay: boolean;
    notes?: string | null;
    parentId?: string | null;
    courseId?: string | null;
    projectId?: string | null;
  },
  ctx: ToolContext,
) {
  return {
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    due: t.dueAt ? (t.dueAllDay ? localDateOf(t.dueAt, ctx.tz) : `${localDateOf(t.dueAt, ctx.tz)} ${localTimeOf(t.dueAt, ctx.tz)}`) : null,
    dueDay: t.dueAt ? dayWords(localDateOf(t.dueAt, ctx.tz), ctx.today) : undefined,
    notes: t.notes ?? undefined,
    parentId: t.parentId ?? undefined,
    courseId: t.courseId ?? undefined,
    projectId: t.projectId ?? undefined,
  };
}

const newTask = z.object({
  title: z.string().min(1).max(300),
  notes: z.string().max(5000).optional(),
  priority: priority.optional(),
  dueDate: dateArg().optional(),
  dueTime: timeArg().optional(),
  course: courseArg,
  projectId: idArg("Project").optional(),
  parentId: idArg("Parent task (makes this a subtask)").optional(),
  subtasks: z.array(z.string().min(1).max(300)).max(30).optional().describe("Titles of subtasks to create under this task"),
});

export const taskTools = [
  defineTool({
    name: "list_tasks",
    description: "List the user's tasks. Defaults to open tasks sorted by due date then priority.",
    schema: z.object({
      status: z.enum(["open", "done", "all"]).optional(),
      dueBy: dateArg("Only tasks due on or before this local date").optional(),
      search: z.string().max(100).optional(),
      courseId: idArg("Course").optional(),
      projectId: idArg("Project").optional(),
      limit: z.number().int().min(1).max(100).optional(),
    }),
    mutates: false,
    async execute(a, ctx) {
      const rows = await ctx.run((s) =>
        listTasks(s, { ...a, dueBefore: a.dueBy ? startOfLocalDay(addDaysStr(a.dueBy, 1), ctx.tz) : undefined, limit: a.limit ?? 50 }),
      );
      return { count: rows.length, tasks: rows.map((t) => presentTask(t, ctx)) };
    },
  }),
  defineTool({
    name: "create_tasks",
    description:
      'Create one or more to-dos (with optional subtasks): one-off errands and tasks with a clear finish line ("pick up my meds", "email my professor"). A commitment about their own follow-through ("I\'m not eating out tonight") is a promise (make_promise) and a weeks-long outcome is a goal. Something already on their sky comes back in alreadyOnSky, unsaved: say so. Study for an exam is linked (forThis). Returns the saved records with ids.',
    schema: z.object({ tasks: z.array(newTask).min(1).max(50) }),
    mutates: true,
    async execute(a, ctx) {
      const skipped: ReturnType<typeof alreadyOnSky>[] = [];
      const created = await ctx.run(async (s) => {
        const out = [];
        for (const t0 of await withCourseIds(s, a.tasks)) {
          // never a copy of what is already on their sky; a study block is linked to the exam or work it is for
          const check = await beforeSaving(s, ctx.tz, { title: t0.title, courseId: t0.courseId, date: t0.dueDate });
          if (check.copy) {
            skipped.push(alreadyOnSky(t0.title, check.copy));
            continue;
          }
          const link = check.forThis ? forThisNote(t0.dueDate!, check.forThis) : null;
          const t = check.forThis
            ? { ...t0, courseId: t0.courseId ?? check.forThis.courseId ?? undefined, notes: [t0.notes, link!.note].filter(Boolean).join("\n") }
            : t0;
          const task = await createTask(s, ctx.tz, t, "jarvis");
          const subs = [];
          for (const title of t.subtasks ?? [])
            subs.push(await createTask(s, ctx.tz, { title, parentId: task.id, courseId: t.courseId, projectId: t.projectId }, "jarvis"));
          out.push({
            ...presentTask(task, ctx),
            subtasks: subs.map((x) => ({ id: x.id, title: x.title })),
            reminder: !!task.remindAt,
            ...(check.forThis && {
              forThis: {
                kind: check.forThis.kind,
                id: check.forThis.id,
                title: check.forThis.title,
                day: check.forThis.date,
                ...(link!.afterIt && { afterIt: true }),
              },
            }),
          });
        }
        return out;
      });
      return { created, ...(skipped.length && { alreadyOnSky: skipped }), viewAt: "/tasks" };
    },
  }),
  defineTool({
    name: "update_task",
    description:
      "Update a task's title, notes, priority, due date or status. Set dueDate to null to clear it. When the result has star: true, ticking it earned a star on their sky: say so in a few words.",
    schema: z.object({
      id: idArg("Task"),
      title: z.string().min(1).max(300).optional(),
      notes: z.string().max(5000).nullable().optional(),
      priority: priority.optional(),
      status: z.enum(["todo", "in_progress", "done"]).optional(),
      dueDate: dateArg().nullable().optional(),
      dueTime: timeArg().optional(),
    }),
    mutates: true,
    async execute({ id, ...patch }, ctx) {
      // the star is read back from their own records (owner, 2026-11-26: "remember the stars?"), never assumed: the day has a limit
      // star only when this very call earned it: done now, and the star row is new (not one already there from an earlier tick)
      const { t, star } = await ctx.run(async (s) => {
        const had = patch.status === "done" && (await hasStar(s, `task:${id}`));
        const t = await updateTask(s, ctx.tz, id, patch);
        return { t, star: patch.status === "done" && !had && (await hasStar(s, `task:${id}`)) };
      });
      return { updated: presentTask(t, ctx), ...(star && { star: true }) };
    },
  }),
  defineTool({
    name: "get_task",
    description: "Get one task with its subtasks.",
    schema: z.object({ id: idArg("Task") }),
    mutates: false,
    async execute({ id }, ctx) {
      const t = await ctx.run((s) => getTask(s, id));
      return { ...presentTask(t, ctx), subtasks: t.subtasks.map((x) => presentTask(x, ctx)) };
    },
  }),
  defineTool({
    name: "delete_task",
    description: "Delete a task and its subtasks. Requires the user's confirmation in the UI.",
    schema: z.object({ id: idArg("Task") }),
    mutates: true,
    async confirm({ id }, ctx) {
      const t = await ctx.run((s) => getTask(s, id));
      return `Delete task "${t.title}"${t.subtasks.length ? ` and its ${t.subtasks.length} subtasks` : ""}?`;
    },
    async execute({ id }, ctx) {
      const t = await ctx.run((s) => moveToTrash(s, "task", id));
      return { deleted: t.label, restorableFromTrash: true };
    },
  }),
  defineTool({
    name: "list_projects",
    description: "List the user's projects.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      const rows = await ctx.run((s) => listProjects(s));
      return { projects: rows.map((p) => ({ id: p.id, name: p.name, status: p.status, description: p.description })) };
    },
  }),
  defineTool({
    name: "create_project",
    description: "Create a project that tasks and notes can be linked to.",
    schema: z.object({ name: z.string().min(1).max(200), description: z.string().max(5000).optional() }),
    mutates: true,
    async execute(a, ctx) {
      const p = await ctx.run((s) => createProject(s, a));
      return { created: { id: p.id, name: p.name }, viewAt: `/notes?project=${p.id}` };
    },
  }),
];
