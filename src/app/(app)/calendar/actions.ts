"use server";
import { trashAction } from "../trash-actions";
import { formBool, formObject, mutate, type ActionState } from "@/server/actions";
import { formatDateStr, localDateOf } from "@/lib/dates";
import { createEvent, editOccurrence, getEvent, moveAgendaItem, skipOccurrence, toggleHandIn, updateEvent } from "@/server/services/calendar";

export async function createEventAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const f = formObject(fd);
  const days = fd.getAll("byDay").map(Number);
  const allDay = formBool(f.allDay);
  return mutate("event.create", async (s, u) => {
    const e = await createEvent(s, u.timezone, {
      title: f.title ?? "",
      date: f.date ?? "",
      startTime: allDay ? null : f.startTime,
      endTime: allDay ? null : f.endTime,
      allDay,
      kind: (f.kind as "personal") ?? "personal",
      location: f.location,
      description: f.description,
      courseId: f.courseId,
      recurrence:
        f.repeat === "weekly"
          ? { freq: "weekly", byDay: days.length ? days : undefined, until: f.until }
          : f.repeat === "daily"
            ? { freq: "daily", until: f.until }
            : null,
    });
    return { message: `Added "${e.title}".`, added: { kind: "event" as const, id: e.id, title: e.title } };
  });
}

/**
 * Edits an event. A repeating event changes on every day it repeats: its pattern and first day stay,
 * the title, times, place and notes change. (One day only: editOccurrenceAction.)
 */
export async function updateEventAction(id: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const f = formObject(fd);
  const allDay = formBool(f.allDay);
  return mutate(
    "event.update",
    async (s, u) => {
      const ev = await getEvent(s, id);
      const firstDay = localDateOf(ev.startsAt, u.timezone);
      await updateEvent(s, u.timezone, id, {
        title: f.title ?? "",
        date: ev.recurrence ? firstDay : (f.date ?? firstDay),
        startTime: allDay ? null : f.startTime,
        endTime: allDay ? null : f.endTime,
        allDay,
        kind: (f.kind as "personal") ?? ev.kind,
        location: f.location,
        description: f.description,
        courseId: ev.courseId,
        recurrence: ev.recurrence,
      });
      return ev.recurrence ? "Saved for every day it repeats." : "Event saved.";
    },
    { revalidate: ["/calendar", "/plan", "/"] },
  );
}

/** A delivery or other one-off hand-in, ticked done from its card on Today (or opened again). */
export async function toggleHandInAction(id: string): Promise<ActionState> {
  return mutate("event.done", async (s) => {
    const r = await toggleHandIn(s, id);
    return r.done ? `Done: ${r.title}.` : `"${r.title}" is open again.`;
  });
}

export async function deleteEventAction(id: string): Promise<ActionState> {
  return trashAction("event", id);
}

/** Removes just one day of a repeating event. */
export async function skipOccurrenceAction(id: string, date: string): Promise<ActionState> {
  return mutate(
    "event.skip_occurrence",
    async (s) => {
      await skipOccurrence(s, id, date);
      return "That day is removed. The rest of the series stays.";
    },
    { revalidate: ["/calendar", "/plan", "/"] },
  );
}

/** Changes just one day of a repeating event; the change becomes its own event. */
export async function editOccurrenceAction(id: string, date: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const f = formObject(fd);
  const allDay = formBool(f.allDay);
  return mutate(
    "event.edit_occurrence",
    async (s, u) => {
      await editOccurrence(s, u.timezone, id, date, {
        title: f.title ?? "",
        date: f.date ?? date,
        startTime: allDay ? null : f.startTime,
        endTime: allDay ? null : f.endTime,
        allDay,
        kind: (f.kind as "personal") ?? "personal",
        location: f.location,
        description: f.description,
      });
      return "Saved just that day.";
    },
    { revalidate: ["/calendar", "/plan", "/"] },
  );
}

/** Drag and drop on the calendar: move an item to another day. */
export async function moveItemAction(origin: "event" | "task" | "assignment", id: string, date: string): Promise<ActionState> {
  if (!["event", "task", "assignment"].includes(origin)) return { ok: false, error: "That can't be moved.", at: Date.now() };
  return mutate("calendar.move", async (s, u) => {
    await moveAgendaItem(s, u.timezone, origin, id, date);
    return `Moved to ${formatDateStr(date, "EEE, MMM d")}.`;
  });
}
