/**
 * The pictures the iPhone widget shows of the wheel and the timeline (owner's yes, 2026-12-07). They are the app's real day-clock
 * engine (components/day-clock/engine.ts) drawn offscreen in the web view at chosen times and handed to the widget through the App
 * Group (`NativeWidget.setFrames`); nothing here is a second drawing of the day. This file is the pure part: which sizes, which
 * moments, the clock data the engine reads, names and the manifest. The drawing itself is src/lib/widget-render.tsx.
 */
import { addDaysStr, formatDateStr, localToInstant, todayIn } from "@/lib/dates";
import { emojiOfKey } from "@/components/day-clock/pixel-icons";
import type { ClockCategory, ClockData, ClockItem } from "@/lib/day-clock";

export const FACES = ["wheel", "line"] as const;
export const SIZES = ["small", "medium", "large"] as const;
export type Face = (typeof FACES)[number];
export type Size = (typeof SIZES)[number];

/** The size of each picture in points (it is drawn at 3x): the wheel or line area of a small widget, a medium one's left square, a large one's top. */
export const FRAME_POINTS: Record<Size, { w: number; h: number }> = {
  small: { w: 158, h: 100 },
  medium: { w: 140, h: 158 },
  large: { w: 338, h: 176 },
};
export const FRAME_SCALE = 3;
/** The wheel needs more room than a small widget has, so it is laid out at twice the size and drawn at half the scale (each skyling pixel stays a whole point). */
export const FRAME_LAYOUT: Record<Size, number> = { small: 2, medium: 1, large: 1 };
/** At most this many moments for each face and size. */
export const MAX_FRAMES_PER_SET = 48;
/** What the pictures may weigh together before the rest are left out (the phone's own cap is 8 MB). */
export const MAX_FRAME_BYTES = 6 * 1024 * 1024;
/** How often the pictures are made again while the app is open. */
export const FRAMES_EVERY_MS = 10 * 60_000;

/** What the planner reads of the day payload (contract v1), so this file needs nothing from the server. */
export type DayLike = {
  asOf: string;
  tz: string;
  items: { id: string; kind: string; title: string; homeTitle?: string; icon: string; startsAt: string; endsAt: string | null; done: boolean }[];
};

/** Wall-clock minutes from the start of `today` in `tz` for an instant (the engine's own `nowMinutes`, kept here so this file has no DOM). */
export function minutesFromToday(at: Date, tz: string, today: string): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(at)
    .reduce<Record<string, string>>((o, p) => ((o[p.type] = p.value), o), {});
  const date = Date.UTC(+parts.year, +parts.month - 1, +parts.day);
  const [y, m, d] = today.split("-").map(Number);
  return Math.round((date - Date.UTC(y, m - 1, d)) / 86_400_000) * 1440 + (+parts.hour % 24) * 60 + +parts.minute;
}

const CAT: Record<string, ClockCategory> = { class: "class", shift: "work", assignment: "due", task: "due", due: "due" };

/** The clock data the engine reads, made from the widget's own day (so the pictures show exactly what the widget's words say). */
export function clockDataFromDay(day: DayLike): ClockData {
  const today = todayIn(day.tz, new Date(day.asOf));
  const base = localToInstant(today, "00:00", day.tz).getTime();
  const days = [0, 1, 2, 3, 4, 5, 6].map((offset) => {
    const date = addDaysStr(today, offset);
    return { offset, date, short: formatDateStr(date, "EEE"), long: formatDateStr(date, "EEEE, MMM d") };
  });
  const items: ClockItem[] = day.items.map((i) => {
    const start = minutesFromToday(new Date(i.startsAt), day.tz, today);
    const end = i.endsAt ? minutesFromToday(new Date(i.endsAt), day.tz, today) : null;
    return {
      id: i.id,
      kind: end !== null && end > start ? "block" : "due",
      cat: CAT[i.kind] ?? "other",
      icon: emojiOfKey(i.icon) ?? "🗓️", // the engine draws an emoji as its pixel picture
      title: i.homeTitle ?? i.title, // the pictures are the home-screen widgets'
      start,
      end: end !== null && end > start ? end : null,
      allDay: false,
      href: "/",
      source: "",
      subtitle: null,
      origin: i.kind === "class" || i.kind === "event" || i.kind === "due" ? "event" : (i.kind as ClockItem["origin"]),
      done: i.done || undefined,
    };
  });
  return { tz: day.tz, today, base, days, items, steps: null, sleepHours: null, spentTodayCents: null, empty: items.length === 0 };
}

/** The moments to draw, as minutes from the start of today: now (to 15 minutes), each item's start, then every 30 minutes to midnight, 48 at most. */
export function frameMinutes(day: DayLike, now: Date = new Date(day.asOf)): number[] {
  const today = todayIn(day.tz, now);
  const nowMin = minutesFromToday(now, day.tz, today);
  const first = Math.min(1439, Math.floor(nowMin / 15) * 15);
  const set = new Set<number>([first]);
  for (const i of day.items) {
    const s = minutesFromToday(new Date(i.startsAt), day.tz, today);
    if (s >= first && s < 1440) set.add(s);
  }
  for (let m = Math.ceil((first + 1) / 30) * 30; m < 1440 && set.size < MAX_FRAMES_PER_SET; m += 30) set.add(m);
  return [...set].sort((a, b) => a - b).slice(0, MAX_FRAMES_PER_SET);
}

export const frameName = (size: Size, face: Face, minute: number) =>
  `${size}-${face}-${String(Math.floor(minute / 60)).padStart(2, "0")}${String(minute % 60).padStart(2, "0")}.png`;

export const iconName = (key: string, white: boolean) => `icon-${key}${white ? "-white" : ""}.png`;

export type FrameRecord = { face: Face; size: Size; at: string; name: string };
export type FramesManifest = { v: 1; asOf: string; frames: FrameRecord[]; icons: { key: string; name: string }[] };

/** The instant a frame stands for (its wall-clock time on today's date in the person's zone). */
export function frameInstant(day: DayLike, minute: number): string {
  const today = todayIn(day.tz, new Date(day.asOf));
  const hh = String(Math.floor(minute / 60)).padStart(2, "0");
  const mm = String(minute % 60).padStart(2, "0");
  return localToInstant(today, `${hh}:${mm}`, day.tz).toISOString();
}

/** The pictures to make, nearest moments first (all sizes and both faces for one moment before the next), so a limit cuts the far ones. */
export function frameJobs(minutes: number[]): { minute: number; size: Size; face: Face }[] {
  return minutes.flatMap((minute) => SIZES.flatMap((size) => FACES.map((face) => ({ minute, size, face }))));
}

/** Keeps pictures while they fit under the weight limit, in the order given (nearest first); returns what to send. */
export function withinBudget<T extends { bytes: number }>(list: T[], limit = MAX_FRAME_BYTES): T[] {
  const out: T[] = [];
  let total = 0;
  for (const f of list) {
    if (total + f.bytes > limit) break;
    total += f.bytes;
    out.push(f);
  }
  return out;
}
