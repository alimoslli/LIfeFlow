import { addDaysStr, formatIn, localDateOf, timeRangeIn, todayIn } from "@/lib/dates";
import { companionOf, currentKey, type CompanionKey } from "@/lib/companions";
import { assistantProfile } from "@/lib/assistant";
import { resolveSkyling } from "@/lib/skyling-now";
import { iconFor } from "@/lib/day-clock";
import { safeStopId } from "@/lib/today-stop";
import { pixelKey } from "@/components/day-clock/pixel-icons";
import { isDueEvent, pickNextUp, type NextUpItem } from "@/lib/next-up";
import { ownTitle, widgetWords } from "@/lib/widget-line";
import { eq } from "drizzle-orm";
import { users, type UserPreferences } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { findConflicts, getAgenda, type AgendaItem } from "./calendar";
import { listAssignments } from "./school";
import { passedStars } from "./stars";
import { listTasks } from "./tasks";

/**
 * What the iPhone widget, its Lock Screen widgets and the Live Activity show for the day (contract v1, docs/design/2026-12-07-iphone-widget).
 * One payload feeds all of them, and a home or lock screen is seen by whoever stands next to the phone, so the same rules as the old
 * line apply (lib/widget-line.ts): a title is said only when a record of its own names it (a course, a job) and it is plainly ordinary,
 * every title is generic with the Money lock on, a to-do is only "To-do", and a place is never in it. Pure reads: nothing is claimed,
 * nothing is saved, and no model is called.
 */

export type WidgetKind = "class" | "shift" | "event" | "assignment" | "task" | "due";
export type WidgetDayItem = {
  id: string;
  kind: WidgetKind;
  title: string;
  /** The item's own words, for the home-screen widgets only (see WidgetTodo). */
  homeTitle?: string;
  icon: string;
  startsAt: string;
  endsAt: string | null;
  done: boolean;
  tickable: boolean;
};
/** `title` is what may be said anywhere, the Lock Screen and the Live Activity included. `homeTitle` is the item's own words, for the home-screen widgets only (never the Lock Screen or the Live Activity): present only when they are plain (not money, health, legal, identity or a place) and the Money lock is off. */
export type WidgetTodo = { id: string; title: string; homeTitle?: string; due: string; done: boolean };
export type WidgetDay = {
  v: 1;
  asOf: string;
  tz: string;
  skyling: { key: CompanionKey; name: string };
  moneyLock: boolean;
  items: WidgetDayItem[];
  next: number | null;
  now: number | null;
  todos: WidgetTodo[];
  starWaiting: boolean;
  clash: { headline: string; detail: string; fixUrl: string } | null;
  tomorrowFirst: { title: string; startsAt: string } | null;
  then: string | null;
};

export const MAX_WIDGET_ITEMS = 16;
const MAX_TITLE = 60;
const cut = (s: string, n = MAX_TITLE) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** The picture's name (the app's own pixel icons, day-clock/pixel-icons.ts) that is safe to show: the kind's own, chosen from the safe title (never from the item's free text). */
const safeIcon = (title: string, kind: string, source: AgendaItem["origin"]) =>
  pixelKey(iconFor(title, kind as Parameters<typeof iconFor>[1], source)) ?? "calendar";

function kindOf(i: AgendaItem): WidgetKind {
  if (i.origin === "shift") return "shift";
  if (i.origin === "assignment") return "assignment";
  if (i.origin === "task") return "task";
  if (i.allDay && isDueEvent(i.title)) return "due";
  return i.kind === "class" ? "class" : "event";
}

/** "Target shift", "Work shift": a shift's words without the "Work · " lead. */
const shiftWords = (t: string) => `${t.replace(/^Work · /, "").trim() || "Work"} shift`;

type Safe = AgendaItem & { safeTitle: string; home?: string };

function safeItem(i: AgendaItem, moneyLock: boolean): Safe {
  const w = widgetWords(i, moneyLock);
  let safeTitle = w.title;
  if (i.origin === "shift") safeTitle = shiftWords(w.title);
  else if (i.origin === "assignment") safeTitle = w.subtitle ? `${w.subtitle} assignment` : "Assignment";
  // a to-do's or event's own words go to the home screen only (`homeTitle`); everywhere else it is its kind
  const home = i.origin === "task" || (i.origin === "event" && i.kind !== "class") ? (ownTitle(i.title, moneyLock) ?? undefined) : undefined;
  return { ...i, safeTitle: cut(safeTitle), home };
}

const dueWord = (dueAt: Date | null, tz: string, today: string) => {
  if (!dueAt) return "Anytime";
  const d = localDateOf(dueAt, tz);
  if (d === today) return "Today";
  if (d === addDaysStr(today, 1)) return "Tomorrow";
  return formatIn(dueAt, tz, "EEE");
};

export async function widgetDay(scope: UserScope, user: { timezone: string; preferences: UserPreferences }, now: Date = new Date()): Promise<WidgetDay> {
  const tz = user.timezone || "UTC";
  const moneyLock = user.preferences?.moneyLock?.enabled === true;
  const today = todayIn(tz, now);
  const tomorrow = addDaysStr(today, 1);
  const agenda = (await getAgenda(scope, tz, today, tomorrow, { now })).map((i) => safeItem(i, moneyLock));

  // today's items, then tomorrow's first timed one; an all-day thing is shown only when it is a hand-in
  const shown = agenda.filter((i) => !i.allDay || isDueEvent(i.title));
  const todayItems = shown.filter((i) => localDateOf(i.startsAt, tz) <= today);
  const tomorrowTimed = shown.find((i) => localDateOf(i.startsAt, tz) === tomorrow && !i.allDay && !i.done && i.blocksTime) ?? null;
  const list = [...todayItems.slice(0, tomorrowTimed ? MAX_WIDGET_ITEMS - 1 : MAX_WIDGET_ITEMS), ...(tomorrowTimed ? [tomorrowTimed] : [])];

  const items: WidgetDayItem[] = list.map((i) => ({
    id: safeStopId(i.key),
    kind: kindOf(i),
    title: i.safeTitle,
    ...(i.home && i.home !== i.safeTitle ? { homeTitle: i.home } : {}),
    icon: safeIcon(i.safeTitle, i.kind, i.origin),
    startsAt: i.startsAt.toISOString(),
    endsAt: i.endsAt ? i.endsAt.toISOString() : null,
    done: i.done === true,
    tickable: i.origin === "task" || i.origin === "assignment",
  }));

  // next and now (Today v2 rules, lib/next-up.ts): done work is never next
  const asNextUp = list.map<NextUpItem>((i) => ({ ...i, title: i.safeTitle, location: null }));
  const nu = pickNextUp(asNextUp, now, tz);
  const idxOf = (key: string | undefined) => (key ? list.findIndex((i) => i.key === key) : -1);
  const nextIdx = nu?.state === "next" ? idxOf(nu.item.key) : -1;
  const nowIdx = list.findIndex((i) => i.blocksTime && !i.allDay && !i.done && i.startsAt <= now && (i.endsAt ?? i.startsAt) > now);
  const focus = nowIdx >= 0 ? nowIdx : nextIdx;

  let then: string | null = null;
  if (focus >= 0) {
    const after = list.find((i, k) => k !== focus && !i.done && i.startsAt >= (list[focus].endsAt ?? list[focus].startsAt) && k > focus);
    if (after) {
      const deadline = after.origin === "task" || after.origin === "assignment" || kindOf(after) === "due";
      then = `Then: ${after.safeTitle} ${deadline ? "due" : "at"} ${after.allDay ? localDay(after, tz) : formatIn(after.startsAt, tz, "h:mm a")}`;
    }
  }

  // to-dos: up to three open ones due soonest (to-dos and assignments only, each tickable)
  const [tasks, assigns] = [
    await listTasks(scope, { status: "open", topLevelOnly: true, limit: 50 }),
    await listAssignments(scope, tz, { view: "open", limit: 50, now }),
  ];
  const rows = [
    ...tasks.map((t) => ({ id: `task:${t.id}`, dueAt: t.dueAt, text: "To-do", home: ownTitle(t.title, moneyLock) ?? undefined })),
    ...assigns.map((a) => {
      const w = widgetWords({ origin: "assignment", title: a.title, courseName: a.course.name }, moneyLock);
      return { id: `assignment:${a.id}`, dueAt: a.dueAt, text: w.subtitle ? `${w.subtitle} assignment` : "Assignment", home: undefined as string | undefined };
    }),
  ]
    .sort((a, b) => (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity))
    .slice(0, 3);
  const todos: WidgetTodo[] = rows.map((r) => ({
    id: r.id,
    title: cut(r.text),
    ...(r.home ? { homeTitle: r.home } : {}),
    due: dueWord(r.dueAt, tz, today),
    done: false,
  }));

  // a clash among what is still ahead today: the first pair
  const pair = findConflicts(todayItems.filter((i) => !i.done && (!i.endsAt || i.endsAt > now)))[0];
  const clash = pair
    ? {
        headline: cut(`${(pair.a as Safe).safeTitle} overlaps ${(pair.b as Safe).safeTitle}`, 80),
        detail: `${timeRangeIn(pair.a.startsAt, pair.a.endsAt!, tz)} and ${timeRangeIn(pair.b.startsAt, pair.b.endsAt!, tz)}`,
        fixUrl: `/today?stop=${encodeURIComponent(safeStopId(pair.b.key))}`,
      }
    : null;

  const [row] = await scope.tx.select({ preferences: users.preferences }).from(users).where(eq(users.id, scope.userId));
  const claimedAt = row?.preferences?.starsClaimedAt ? new Date(row.preferences.starsClaimedAt) : null;
  let starWaiting = false;
  if (claimedAt && !Number.isNaN(claimedAt.getTime()) && claimedAt < now) {
    const from = new Date(Math.max(claimedAt.getTime(), now.getTime() - 48 * 3_600_000));
    const passed = await getAgenda(scope, tz, localDateOf(from, tz), today, { now, include: ["event", "shift"] });
    starWaiting = passedStars(passed, from, now).length > 0;
  }

  const prefs = user.preferences;
  const key = resolveSkyling(prefs?.companion, tz, now) ?? currentKey("ray")!;
  return {
    v: 1,
    asOf: now.toISOString(),
    tz,
    skyling: { key, name: cut(assistantProfile(prefs, tz).name || companionOf(key).name, 24) },
    moneyLock,
    items,
    next: nextIdx >= 0 ? nextIdx : null,
    now: nowIdx >= 0 ? nowIdx : null,
    todos,
    starWaiting,
    clash,
    tomorrowFirst: tomorrowTimed ? { title: tomorrowTimed.safeTitle, startsAt: tomorrowTimed.startsAt.toISOString() } : null,
    then,
  };
}

const localDay = (i: AgendaItem, tz: string) => formatIn(i.startsAt, tz, "EEE");

/** The day for the signed-in (or key-holding) person: reads their own row for the zone, the skyling and the Money lock. */
export async function widgetDayForUser(scope: UserScope, now: Date = new Date()): Promise<WidgetDay> {
  const [u] = await scope.tx.select({ timezone: users.timezone, preferences: users.preferences }).from(users).where(eq(users.id, scope.userId));
  return widgetDay(scope, { timezone: u?.timezone ?? "UTC", preferences: u?.preferences ?? {} }, now);
}
