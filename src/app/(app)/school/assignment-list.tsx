"use client";
import { AssistantName } from "@/components/assistant-name";
import Link from "next/link";
import { useState } from "react";
import { ActionButton, ActionForm } from "@/components/action-form";
import { SwipeRow } from "@/components/swipe-row";
import { TaskCheck } from "@/components/task-check";
import { SubmitButton } from "@/components/ui/button";
import { CountedInput } from "@/components/ui/counted-input";
import { Field, Input, Select } from "@/components/ui/field";
import { DateField, TimeField } from "@/components/ui/pickers";
import { Sheet } from "@/components/ui/sheet";
import { dueLabel, localDateOf, localTimeOf } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { DueItem } from "@/server/services/due";
import { toggleHandInAction } from "../calendar/actions";
import { deleteTaskAction, toggleTaskAction } from "../tasks/actions";
import { deleteAssignmentAction, toggleAssignmentAction, updateAssignmentAction } from "./actions";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { courseLabel } from "@/lib/course-label";

type A = NonNullable<DueItem["assignment"]>;

const KIND_TONE: Record<string, "danger" | "warning" | "info" | "neutral"> = { exam: "danger", quiz: "warning", project: "info" };
const KINDS = ["assignment", "exam", "quiz", "project", "reading", "lab", "discussion", "other"] as const;

/**
 * What's due, from every source (the one list, `listDue`): an assignment taps open an editor sheet; a to-do opens its page; a
 * delivery opens its day. Each is ticked through its own record's action, so the stars are the ones that record always gave.
 * Swipe right to complete, left to delete (with Undo; a delivery is only ticked).
 */
export function AssignmentList({ items, tz, showCourse = true, today }: { items: DueItem[]; tz: string; showCourse?: boolean; today: string }) {
  const [editing, setEditing] = useState<A | null>(null);
  return (
    <>
      <ul className="lf-rows px-2 pb-2">
        {items.map((it) => {
          const due = dueLabel(it.dueAt, it.dueAllDay, tz);
          const done = it.done;
          const a = it.assignment;
          const toggle = a
            ? toggleAssignmentAction.bind(null, it.id)
            : it.source === "task"
              ? toggleTaskAction.bind(null, it.id)
              : toggleHandInAction.bind(null, it.id);
          const remove = a ? deleteAssignmentAction.bind(null, it.id) : it.source === "task" ? deleteTaskAction.bind(null, it.id) : undefined;
          const where = it.source === "task" ? `/tasks/${it.id}` : `/calendar?date=${it.dueAt ? localDateOf(it.dueAt, tz) : today}`;
          const rowClass = "flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 text-left";
          const body = (
            <>
              {/* the name includes what's on screen, so voice control can say what it sees (WCAG 2.5.3) */}
              <span className="sr-only">{a ? "Edit " : "Open "}</span>
              <span className="min-w-0 flex-1">
                <span className={cn("line-clamp-2 text-[0.9375rem] leading-snug", done && "text-muted line-through")}>{it.title}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                  {showCourse && it.course && (
                    <span className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: it.course.color ?? "var(--accent)" }} />
                      {courseLabel(it.course) ?? it.course.name}
                    </span>
                  )}
                  {a && a.kind !== "assignment" && (
                    <span className={cn(KIND_TONE[a.kind] === "danger" && "font-medium text-danger")}>
                      {showCourse ? "· " : ""}
                      {a.kind[0].toUpperCase() + a.kind.slice(1)}
                    </span>
                  )}
                  {it.source === "task" && <span>{showCourse && it.course ? "· To-do" : "To-do"}</span>}
                  {it.source === "event" && <span>{showCourse && it.course ? "· Delivery" : "Delivery"}</span>}
                  {a?.source === "jarvis" && (
                    <span>
                      · added by <AssistantName />
                    </span>
                  )}
                </span>
              </span>
              <span
                className={cn(
                  "shrink-0 text-right text-xs",
                  !done && due.overdue ? "font-medium text-danger" : !done && due.soon ? "text-warning" : "text-muted",
                )}
              >
                {!done && due.notSure ? "Not sure" : due.text || "No date"}
              </span>
            </>
          );
          return (
            <li key={it.key} data-testid="assignment-row" data-source={it.source}>
              <SwipeRow done={done} taskId={it.source === "task" ? it.id : undefined} onComplete={toggle} onDelete={remove}>
                <div className="flex items-center gap-3 px-4 py-1.5 sm:px-5">
                  <TaskCheck
                    done={done}
                    action={toggle}
                    taskId={it.source === "task" ? it.id : undefined}
                    label={`Mark ${it.title} ${done ? "not done" : "done"}`}
                  />
                  {a ? (
                    <button type="button" onClick={() => setEditing(a)} className={rowClass}>
                      {body}
                    </button>
                  ) : (
                    <Link href={where} className={rowClass}>
                      {body}
                    </Link>
                  )}
                </div>
              </SwipeRow>
            </li>
          );
        })}
      </ul>
      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Edit assignment">
        {editing && (
          <div className="flex flex-col gap-4">
            <ActionForm action={updateAssignmentAction.bind(null, editing.id)} reset={false} onSuccess={() => setEditing(null)} className="gap-4">
              <Field label="Title" htmlFor="a-title">
                <CountedInput id="a-title" name="title" defaultValue={editing.title} required max={300} multiline rows={2} />
              </Field>
              <Field label="Type" htmlFor="a-kind">
                <Select id="a-kind" name="kind" defaultValue={editing.kind} className="h-12 text-[1rem]">
                  {KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k[0].toUpperCase() + k.slice(1)}
                    </option>
                  ))}
                </Select>
              </Field>
              <DateField name="dueDate" label="Due" today={today} defaultValue={editing.dueAt ? localDateOf(editing.dueAt, tz) : ""} />
              <TimeField name="dueTime" label="Time" defaultValue={editing.dueAt && !editing.dueAllDay ? localTimeOf(editing.dueAt, tz) : ""} />
              <Field label="Link (optional)" htmlFor="a-url">
                <Input id="a-url" name="url" type="url" defaultValue={editing.url ?? ""} placeholder="https://" className="h-12 text-[1rem]" />
              </Field>
              <Field label="Grade (optional)" htmlFor="a-grade">
                <Input id="a-grade" name="grade" defaultValue={editing.grade ?? ""} placeholder="92 or A-" className="h-12 text-[1rem]" />
              </Field>
              <SubmitButton className="h-12 w-full text-[0.9375rem]">Save</SubmitButton>
            </ActionForm>
            <div className="flex items-center justify-between gap-2">
              {editing.url ? (
                <a href={editing.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1.5 text-sm text-accent">
                  <PixelIcon name="open" className="h-4 w-4" /> Open link
                </a>
              ) : (
                <Link href={`/school/courses/${editing.course.id}`} className="flex min-h-11 items-center text-sm text-accent">
                  Open {courseLabel(editing.course) ?? editing.course.name}
                </Link>
              )}
              <ActionButton
                action={deleteAssignmentAction.bind(null, editing.id)}
                onSuccess={() => setEditing(null)}
                title={`Delete ${editing.title}`}
                className="flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm text-danger hover:bg-danger-soft"
              >
                <PixelIcon name="trash" className="h-4 w-4" /> Delete
              </ActionButton>
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}
