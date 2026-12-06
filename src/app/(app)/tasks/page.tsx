import { AssistantName } from "@/components/assistant-name";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { TodoDay, type SkyTodo } from "@/components/todos/todo-day";
import { CountedInput } from "@/components/ui/counted-input";
import { HorizonTabs } from "@/components/ui/horizon-tabs";
import { courseLabel } from "@/lib/course-label";
import { DATE_RE, dueLabel, formatDateStr, formatIn, localDateOf, todayIn, type DateStr } from "@/lib/dates";
import { MAX_NAMED, overdueWords, tabOf, weekFrom } from "@/lib/todo-sky";
import { withCurrentUser } from "@/server/auth/current-user";
import { listDue, type DueItem } from "@/server/services/due";
import { listProjects } from "@/server/services/notes";
import { reminderKeyOf, subtaskCounts } from "@/server/services/tasks";
import { toggleHandInAction } from "../calendar/actions";
import { deleteAssignmentAction, toggleAssignmentAction } from "../school/actions";
import { createTaskAction, deleteTaskAction, toggleTaskAction } from "./actions";
import "@/components/money/money-sky.css";

export const metadata: Metadata = { title: "To-dos" };

const REPEAT_LABEL: Record<string, string> = {
  daily: "Every day",
  weekdays: "Every weekday",
  weekly: "Every week",
  biweekly: "Every 2 weeks",
  monthly: "Every month",
};
const REMINDER_LABEL: Record<string, string> = { at_time: "At the due time", "15m": "15 minutes before", "1h": "1 hour before", "1d": "1 day before" };

const when = (d: Date, tz: string, today: DateStr) => {
  const h = Number(formatIn(d, tz, "H"));
  const day = localDateOf(d, tz);
  if (day !== today) return `done ${formatDateStr(day, "MMM d")}`;
  return `done this ${h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}`;
};

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ view?: string; day?: string; open?: string }> }) {
  const { view, day, open } = await searchParams;
  if (open) redirect(`/tasks/${open}`);
  const data = await withCurrentUser(async (s, user) => {
    // everything due, from to-dos, assignments and deliveries: one list. The open ones and the finished ones are two reads of it.
    const openItems = await listDue(s, user.timezone, { view: "open", limit: 300 });
    const doneItems = await listDue(s, user.timezone, { view: "completed", limit: 300 });
    const counts = await subtaskCounts(
      s,
      [...openItems, ...doneItems].filter((t) => t.source === "task").map((t) => t.id),
    );
    const projects = await listProjects(s);
    return { openItems, doneItems, counts, projects, tz: user.timezone };
  });
  const { tz } = data;
  const today = todayIn(tz);
  const week = weekFrom(today);
  // the tab: a day of the week, "later" (past it or with no date), or "done"; the old links (?view=today, open, upcoming) land on Today
  const tab: DateStr | "later" | "done" = view === "done" ? "done" : view === "later" ? "later" : day && DATE_RE.test(day) && week.includes(day) ? day : today;

  const bucket = (t: DueItem) => tabOf(t, today, tz);
  const live = [...data.openItems, ...data.doneItems.filter((t) => bucket(t) !== null)];
  const count = (key: string) => data.openItems.filter((t) => bucket(t) === key).length;
  const laterCount = count("later");

  const shown: DueItem[] =
    tab === "done"
      ? data.doneItems
      : live
          .filter((t) => bucket(t) === tab)
          // done first: those are the lit stars; then by when they are due
          .sort((a, b) => Number(b.done) - Number(a.done) || (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity));

  const projectName = new Map(data.projects.map((p) => [p.id, p.name]));

  const skyItems: SkyTodo[] = shown.map((t) => {
    const todo = t.task;
    const due = t.dueAt ? localDateOf(t.dueAt, tz) : null;
    const course = t.course ? (courseLabel(t.course) ?? t.course.name) : null;
    const time = t.dueAt ? (t.dueAllDay ? "any time" : formatIn(t.dueAt, tz, "h:mm a")) : "any time";
    const late = !t.done && due && due < today ? overdueWords(due, today) : "";
    const dateWords = tab === "later" && due ? `${formatDateStr(due, "MMM d")}, ${time}` : time;
    const detail = t.done && t.completedAt ? when(t.completedAt, tz, today) : [course, late || dateWords].filter(Boolean).join(", ");
    const c = todo ? data.counts.get(t.id) : undefined;
    const rows: SkyTodo["rows"] = [];
    const dl = dueLabel(t.dueAt, t.dueAllDay, tz);
    rows.push({ icon: "clock", label: "Due", value: dl.text || "No due date" });
    if (course) rows.push({ icon: "class", label: "Class", value: course });
    const kind = t.assignment && t.assignment.kind !== "assignment" ? t.assignment.kind[0].toUpperCase() + t.assignment.kind.slice(1) : null;
    if (kind) rows.push({ icon: "exam", label: "Kind", value: kind });
    if (t.source === "event") rows.push({ icon: "calendar", label: "From", value: "Your calendar" });
    if (todo) {
      const rk = reminderKeyOf(todo, tz);
      if (rk !== "none") rows.push({ icon: "bell", label: "Remind me", value: REMINDER_LABEL[rk] ?? rk });
      if (todo.repeat) rows.push({ icon: "repeat", label: "Repeats", value: REPEAT_LABEL[todo.repeat] ?? todo.repeat });
      if (todo.projectId && projectName.get(todo.projectId)) rows.push({ icon: "books", label: "Project", value: projectName.get(todo.projectId)! });
      if (todo.priority === "urgent" || todo.priority === "high")
        rows.push({ icon: "alert", label: "Priority", value: todo.priority === "urgent" ? "Urgent" : "High" });
      if (c) rows.push({ icon: "check", label: "Steps", value: `${c.done} of ${c.total} done` });
      if (todo.notes?.trim()) rows.push({ icon: "note", label: "Note", value: todo.notes.trim().slice(0, 200) });
    }
    const toggle = todo ? toggleTaskAction.bind(null, t.id) : t.assignment ? toggleAssignmentAction.bind(null, t.id) : toggleHandInAction.bind(null, t.id);
    const remove = todo ? deleteTaskAction.bind(null, t.id) : t.assignment ? deleteAssignmentAction.bind(null, t.id) : undefined;
    return {
      key: t.key,
      source: t.source,
      id: t.id,
      title: t.title,
      done: t.done,
      detail,
      toggle,
      remove,
      rows,
      openHref: todo ? `/tasks/${t.id}` : t.assignment ? `/school/courses/${t.assignment.course.id}` : `/calendar?date=${due ?? today}`,
      openLabel: todo ? "All details" : t.assignment ? "Open its class" : "Open on the calendar",
    };
  });

  const open_ = shown.filter((t) => !t.done).length;
  const doneN = shown.filter((t) => t.done).length;
  let heading: string;
  let sub: string | undefined;
  if (tab === "done") {
    heading = shown.length ? `${shown.length} done` : "Nothing done yet";
    sub = shown.length ? "Every star here is one you lit." : undefined;
  } else if (tab === "later") {
    heading = open_ ? `${open_} for later` : "Nothing for later";
  } else if (tab === today) {
    heading = open_ ? `${open_} to go today` : doneN ? "All done today" : "Nothing to do today";
    sub = doneN ? `${doneN} star${doneN === 1 ? "" : "s"} so far.` : undefined;
  } else {
    const name = formatDateStr(tab, "EEEE");
    heading = open_ ? `${open_} on ${name}` : doneN ? `All done on ${name}` : `Nothing on ${name}`;
    sub = doneN ? `${doneN} star${doneN === 1 ? "" : "s"} lit.` : undefined;
  }

  const tomorrow = week[1];
  const tomorrowItems = data.openItems.filter((t) => bucket(t) === tomorrow);
  const names = tomorrowItems.slice(0, 3).map((t) => t.title);
  const rest = tomorrowItems.length - names.length;
  const tomorrowLine =
    tab === today && tomorrowItems.length
      ? `${names.length > 1 ? names.slice(0, -1).join(", ") + (rest > 0 ? ", " : " and ") + names[names.length - 1] : names[0]}${rest > 0 ? ` and ${rest} more` : ""}.`
      : null;

  const tabs = [
    ...week.map((d, i) => {
      const n = count(d);
      return {
        key: d,
        href: i === 0 ? "/tasks" : `/tasks?day=${d}`,
        label: (
          <>
            {i === 0 ? "Today" : formatDateStr(d, "EEE")}
            {n > 0 && <span className="ml-[5px] font-normal text-text-2">{n}</span>}
          </>
        ),
        aria: `${i === 0 ? "Today" : formatDateStr(d, "EEEE")}, ${n} to go`,
      };
    }),
    ...(laterCount > 0 || tab === "later"
      ? [
          {
            key: "later",
            href: "/tasks?view=later",
            label: (
              <>
                Later<span className="ml-[5px] font-normal text-text-2">{laterCount || ""}</span>
              </>
            ),
            aria: `Later, ${laterCount} to go`,
          },
        ]
      : []),
    { key: "done", href: "/tasks?view=done", label: <>Done</>, aria: "Done" },
  ];

  const addDay = tab === "done" || tab === "later" ? null : tab;

  return (
    <div className="ms-page mx-auto max-w-[640px] lg:max-w-[720px]">
      <h1 className="sr-only font-display text-[2.375rem] leading-tight font-medium tracking-tight lg:not-sr-only lg:mb-2">To-dos</h1>
      <div className="-mx-5 sm:mx-0">
        <HorizonTabs label="Days" items={tabs} active={tab} className="px-1.5 sm:px-0" />
      </div>

      <TodoDay
        items={skyItems}
        heading={heading}
        sub={sub}
        empty={tab === "done" ? "A star lights here when you tick a to-do." : "Add one below, or ask your skyling."}
      >
        {addDay && (
          <ActionForm action={createTaskAction} className="td-add-form">
            <input type="hidden" name="dueDate" value={addDay} />
            <label className="td-add -ml-3 cursor-text">
              <button type="submit" aria-label="Add to-do" className="text-text-2 hover:text-text">
                <PixelIcon name="plus" className="h-4 w-4" aria-hidden />
              </button>
              <CountedInput name="title" placeholder="Add a to-do, in your own words" required max={300} aria-label="To-do title" />
            </label>
          </ActionForm>
        )}
        {skyItems.length > 0 && tab !== "done" && (
          <p className="mt-1 mb-2 text-[0.8125rem] text-text-2">
            {skyItems.length > MAX_NAMED ? "Tap a box to tick it. Tap a name for its details." : "Tap a star to tick it. Tap a name for its details."}
          </p>
        )}
        {tomorrowLine && (
          <p className="mt-2 text-[0.9375rem] leading-relaxed">
            <b>Tomorrow holds {tomorrowItems.length}:</b> {tomorrowLine}
          </p>
        )}
        {skyItems.length === 0 && tab !== "done" && (
          <p className="mt-1 text-[0.8125rem] text-text-2">
            Or ask <AssistantName />.
          </p>
        )}
      </TodoDay>
    </div>
  );
}
