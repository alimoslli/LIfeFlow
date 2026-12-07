import type { Block } from "@/app/(app)/plan/block-editor";
import { addDaysStr, localDateOf, localTimeOf } from "@/lib/dates";
import type { UserScope } from "@/server/db/with-user";
import { getEvent, type AgendaItem } from "./calendar";
import { getAssignment } from "./school";
import { listShifts } from "./work";

/**
 * What each calendar block's editor needs, keyed by the agenda item's key (every block on the calendar can be edited where
 * it's shown). Reads one by one: this runs inside the user's transaction, where queries never run in parallel.
 */
export async function blocksFor(scope: UserScope, tz: string, items: AgendaItem[]): Promise<Record<string, Block>> {
  const blocks: Record<string, Block> = {};
  if (!items.length) return blocks;
  const days = items.map((i) => localDateOf(i.startsAt, tz)).sort();
  const shifts = items.some((i) => i.origin === "shift")
    ? new Map((await listShifts(scope, tz, days[0], addDaysStr(days[days.length - 1], 1))).map((x) => [x.id, x]))
    : new Map();
  for (const i of items) {
    if (i.origin === "task") blocks[i.key] = { origin: "task", id: i.id };
    else if (i.origin === "event") {
      const e = await getEvent(scope, i.id).catch(() => null);
      if (!e) continue;
      blocks[i.key] = {
        origin: "event",
        id: e.id,
        title: e.title,
        date: localDateOf(i.startsAt, tz),
        startTime: i.allDay ? null : localTimeOf(i.startsAt, tz),
        endTime: i.allDay || !i.endsAt ? null : localTimeOf(i.endsAt, tz),
        allDay: i.allDay,
        kind: e.kind,
        location: e.location,
        description: e.description,
        repeats: !!e.recurrence,
      };
    } else if (i.origin === "shift") {
      const sh = shifts.get(i.id);
      if (!sh) continue;
      blocks[i.key] = {
        origin: "shift",
        id: sh.id,
        employerId: sh.employerId,
        date: localDateOf(sh.startsAt, tz),
        startTime: localTimeOf(sh.startsAt, tz),
        endTime: localTimeOf(sh.endsAt, tz),
        breakMinutes: sh.breakMinutes,
        notes: sh.notes,
      };
    } else if (i.origin === "assignment") {
      const a = await getAssignment(scope, i.id).catch(() => null);
      if (!a) continue;
      blocks[i.key] = {
        origin: "assignment",
        id: a.id,
        title: a.title,
        kind: a.kind,
        dueDate: a.dueAt ? localDateOf(a.dueAt, tz) : null,
        dueTime: a.dueAt && !a.dueAllDay ? localTimeOf(a.dueAt, tz) : null,
        description: a.description,
        done: a.status === "done",
      };
    }
  }
  return blocks;
}
