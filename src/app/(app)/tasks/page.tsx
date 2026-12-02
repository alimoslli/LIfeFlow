import { AssistantName } from "@/components/assistant-name";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { ActionForm } from "@/components/action-form";
import { SwipeRow } from "@/components/swipe-row";
import { TaskCheck } from "@/components/task-check";
import { SubmitButton } from "@/components/ui/button";
import { CountedInput } from "@/components/ui/counted-input";
import { Card, EmptyState, PageHeader, Tabs } from "@/components/ui/surface";
import { daysBetween, dueLabel, localDateOf, todayIn } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { withCurrentUser } from "@/server/auth/current-user";
import { listProjects } from "@/server/services/notes";
import { listDue, type DueItem } from "@/server/services/due";
import { subtaskCounts } from "@/server/services/tasks";
import { toggleHandInAction } from "../calendar/actions";
import { deleteAssignmentAction, toggleAssignmentAction } from "../school/actions";
import { createTaskAction, deleteTaskAction, toggleTaskAction } from "./actions";
import { courseLabel } from "@/lib/course-label";

export const metadata: Metadata = { title: "To-dos" };

type Task = DueItem;

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string; open?: string }> }) {
  const { view = "open", open } = await searchParams;
  if (open) redirect(`/tasks/${open}`);
  const data = await withCurrentUser(async (s, user) => {
    // everything due, from to-dos, assignments and deliveries: one list (the To-dos page used to read only to-dos)
    const tasks = await listDue(s, user.timezone, { view: view === "done" ? "completed" : "open", limit: 300 });
    const counts = await subtaskCounts(
      s,
      tasks.filter((t) => t.source === "task").map((t) => t.id),
    );
    const projects = await listProjects(s);
    return { tasks, counts, projects, tz: user.timezone };
  });
  const { tz } = data;
  const today = todayIn(tz);
  const local = (t: Task) => (t.dueAt ? localDateOf(t.dueAt, tz) : null);

  let tasks = data.tasks;
  if (view === "today") tasks = tasks.filter((t) => local(t) && local(t)! <= today);
  if (view === "upcoming") tasks = tasks.filter((t) => local(t) && local(t)! > today);

  const groups: { key: string; label: string; items: Task[] }[] =
    view === "open"
      ? [
          { key: "overdue", label: "Overdue", items: tasks.filter((t) => local(t) && local(t)! < today) },
          { key: "today", label: "Today", items: tasks.filter((t) => local(t) === today) },
          { key: "week", label: "Next 7 days", items: tasks.filter((t) => local(t) && local(t)! > today && daysBetween(today, local(t)!) <= 7) },
          { key: "later", label: "Later", items: tasks.filter((t) => local(t) && daysBetween(today, local(t)!) > 7) },
          { key: "none", label: "No due date", items: tasks.filter((t) => !t.dueAt) },
        ]
      : [{ key: "all", label: "", items: tasks }];

  const projectName = new Map(data.projects.map((p) => [p.id, p.name]));

  return (
    <>
      <PageHeader title="To-dos" />
      <ActionForm action={createTaskAction} className="mb-6 hidden gap-2 md:flex">
        <label className="flex cursor-text items-center gap-2 rounded-full bg-surface p-1.5 pl-5 shadow-soft focus-within:shadow-lift">
          <CountedInput
            name="title"
            placeholder="Add a to-do…"
            required
            max={300}
            aria-label="To-do title"
            className="min-w-0 flex-1 bg-transparent py-1.5 text-[0.9375rem] placeholder:text-muted focus:outline-none"
          />
          <SubmitButton size="sm" className="h-9 px-4">
            Add
          </SubmitButton>
        </label>
      </ActionForm>

      <Tabs
        current={view}
        items={[
          { key: "open", label: "Open", href: "/tasks" },
          { key: "today", label: "Today", href: "/tasks?view=today" },
          { key: "upcoming", label: "Upcoming", href: "/tasks?view=upcoming" },
          { key: "done", label: "Done", href: "/tasks?view=done" },
        ]}
      />

      {tasks.length === 0 ? (
        <Card>
          <EmptyState icon={<PixelIcon name="todo" />} title={view === "done" ? "Nothing completed yet" : "You're all caught up"}>
            Tap + to add a to-do, or ask <AssistantName />.
          </EmptyState>
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          <p className="-mt-3 text-xs text-muted md:hidden">Swipe right to complete, left to delete.</p>
          {groups
            .filter((g) => g.items.length)
            .map((g) => (
              <section key={g.key}>
                {g.label && (
                  <h2 className={cn("mb-2 text-[0.9375rem] font-semibold", g.key === "overdue" ? "text-danger" : "text-text")}>
                    {g.label} <span className="font-normal text-muted">{g.items.length}</span>
                  </h2>
                )}
                <div className="lf-tiles">
                  {g.items.map((t) => {
                    const due = dueLabel(t.dueAt, t.dueAllDay, tz);
                    const todo = t.task;
                    const c = todo ? data.counts.get(t.id) : undefined;
                    const kind = t.assignment && t.assignment.kind !== "assignment" ? t.assignment.kind[0].toUpperCase() + t.assignment.kind.slice(1) : null;
                    const meta = [
                      due.text || null,
                      t.course ? (courseLabel(t.course) ?? t.course.name) : null,
                      kind,
                      t.source === "event" ? "Delivery" : null,
                      todo?.projectId ? (projectName.get(todo.projectId) ?? null) : null,
                      c ? `${c.done}/${c.total} subtasks` : null,
                    ].filter((x): x is string => !!x);
                    // each source ticks its own record, so its star is the one it always gave
                    const toggle = todo
                      ? toggleTaskAction.bind(null, t.id)
                      : t.assignment
                        ? toggleAssignmentAction.bind(null, t.id)
                        : toggleHandInAction.bind(null, t.id);
                    const remove = todo ? deleteTaskAction.bind(null, t.id) : t.assignment ? deleteAssignmentAction.bind(null, t.id) : undefined;
                    const href = todo
                      ? `/tasks/${t.id}`
                      : t.assignment
                        ? `/school/courses/${t.assignment.course.id}`
                        : `/calendar?date=${t.dueAt ? localDateOf(t.dueAt, tz) : today}`;
                    return (
                      <SwipeRow key={t.key} done={t.done} taskId={todo ? t.id : undefined} onComplete={toggle} onDelete={remove}>
                        <div className="flex items-center gap-3 px-4 py-2" data-source={t.source}>
                          <TaskCheck
                            done={t.done}
                            action={toggle}
                            taskId={todo ? t.id : undefined}
                            label={`Mark "${t.title}" ${t.done ? "not done" : "done"}`}
                          />
                          <Link href={href} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 py-1.5">
                            <span className="min-w-0 flex-1">
                              <span className={cn("line-clamp-2 text-[0.9375rem]", t.done && "text-muted line-through")}>{t.title}</span>
                              {meta.length > 0 && (
                                <span
                                  className={cn("mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs", due.overdue && !t.done ? "text-danger" : "text-muted")}
                                >
                                  {todo?.repeat && (
                                    <span role="img" aria-label="Repeats">
                                      <PixelIcon name="repeat" className="h-4 w-4" />
                                    </span>
                                  )}
                                  {meta.join(" · ")}
                                </span>
                              )}
                            </span>
                            {todo && (todo.priority === "urgent" || todo.priority === "high") && (
                              <span
                                role="img"
                                aria-label={todo.priority === "urgent" ? "Urgent" : "High priority"}
                                className={cn("h-2 w-2 shrink-0 rounded-full", todo.priority === "urgent" ? "bg-danger" : "bg-warning")}
                              />
                            )}
                          </Link>
                        </div>
                      </SwipeRow>
                    );
                  })}
                </div>
              </section>
            ))}
        </div>
      )}

      {view !== "done" && (
        <ActionForm action={createTaskAction} className="mt-4 md:hidden">
          {view === "today" && <input type="hidden" name="dueDate" value={today} />}
          <label className="flex min-h-14 cursor-text items-center gap-3 rounded-3xl bg-surface pr-4 pl-2 shadow-soft">
            <button
              type="submit"
              aria-label="Add to-do"
              className="-ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-accent hover:bg-accent-soft"
            >
              <PixelIcon name="plus" className="h-5 w-5" aria-hidden />
            </button>
            <CountedInput
              name="title"
              placeholder={view === "today" ? "Add a to-do for today" : "Add a to-do"}
              required
              max={300}
              aria-label="Add a to-do"
              className="min-w-0 flex-1 bg-transparent py-3 text-[0.9375rem] placeholder:text-accent focus:outline-none"
            />
          </label>
        </ActionForm>
      )}
    </>
  );
}
