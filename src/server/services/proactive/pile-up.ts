import { addDaysStr, dayOfWeek, formatDateStr, localTimeOf } from "@/lib/dates";
import { pileUpWeekday } from "@/lib/first-questions";
import type { Candidate, Detector } from "./detectors";
import { busyAgenda, freeSlots, getAgenda } from "../calendar";
import { listActiveMemories } from "../memory";

/**
 * Using an answer later (first-run spec, frame 7; owner's yes 2026-12-01): someone who told the skyling that a weekday piles up
 * ("Thursdays pile up", said in the first minute or any time after) hears about it the evening before, when that day really
 * holds three or more things, with one fix: move a to-do due that day to today, or block an hour tonight to get ahead.
 * Facts only (wording in lib/jarvis-voice). Never from a guess: it needs their own saved words naming a day, that day to
 * really hold the things, and a real fix; without a fix it says nothing. Offered once a day, Undo is the usual one.
 */
const PILE_AT = 3;

export const pileUp: Detector = async ({ scope, tz, today, now }) => {
  const days = (await listActiveMemories(scope, now)).map((m) => pileUpWeekday(m.content)).filter((d): d is number => d != null);
  if (!days.length) return [];
  const tomorrow = addDaysStr(today, 1);
  if (!days.includes(dayOfWeek(tomorrow))) return [];

  const agenda = (await getAgenda(scope, tz, tomorrow, tomorrow, { now })).filter((i) => !i.done && !i.allDay);
  if (agenda.length < PILE_AT) return [];
  const names = agenda.slice(0, 3).map((i) => i.title);
  const day = formatDateStr(tomorrow, "EEEE");
  const base = { day, count: agenda.length, names };
  const dedupeKey = `pile_up:${tomorrow}`;

  // 1. a to-do due that day can move to today
  const todos = agenda.filter((i) => i.origin === "task").slice(0, 2);
  if (todos.length)
    return [
      {
        kind: "pile_up",
        topic: "general",
        dedupeKey,
        facts: { ...base, fix: "move", moveCount: todos.length, moveTitle: todos[0].title },
        action: { type: "move_tasks", label: "Move it to today", taskIds: todos.map((t) => t.id), to: today },
        priority: 58,
      } satisfies Candidate,
    ];

  // 2. an hour free tonight to get ahead
  const busy = await busyAgenda(scope, tz, today, today, { now });
  const slot = freeSlots(busy, today, tz, "17:00", "22:00", 60, now)[0];
  if (!slot) return [];
  const start = localTimeOf(slot.startsAt, tz).slice(0, 5);
  const [h, m] = start.split(":").map(Number);
  const end = `${String(Math.floor((h * 60 + m + 60) / 60)).padStart(2, "0")}:${String((h * 60 + m + 60) % 60).padStart(2, "0")}`;
  return [
    {
      kind: "pile_up",
      topic: "general",
      dedupeKey,
      facts: { ...base, fix: "block", blockWhen: `tonight at ${clockOf(start)}` },
      action: { type: "block_time", label: "Block it", date: today, start, end, title: `Get ahead for ${day}` },
      priority: 58,
    } satisfies Candidate,
  ];
};

const clockOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
};
