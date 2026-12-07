import type { Metadata } from "next";
import { addDaysStr, formatDateStr, formatIn, isValidDateStr, localDateOf, todayIn, weekStart } from "@/lib/dates";
import { titleFor } from "@/lib/day-clock";
import { holidaysBetween, isDayOff } from "@/lib/holidays";
import { thingIcon, weekStarts } from "@/lib/calendar-week";
import { stopHref } from "@/lib/today-stop";
import { withCurrentUser } from "@/server/auth/current-user";
import { series } from "@/server/db/series";
import { findConflicts, getAgenda, type AgendaItem } from "@/server/services/calendar";
import { blocksFor } from "@/server/services/calendar-blocks";
import { listCourses } from "@/server/services/school";
import { createEventAction } from "./actions";
import { DaySheet, type SheetThing } from "./day-sheet";
import { WeekView } from "./week-view";
import "./calendar.css";

export const metadata: Metadata = { title: "Calendar" };

/**
 * The Calendar by weeks (owner's pick, 2026-12-06, "Go with C"; rule and numbers in lib/calendar-week.ts). One real week fills
 * the screen, swipe for the weeks before and after; in this week the days gone fold away and today leads. `?week=` (any day
 * of a week) opens that week; `?date=` opens a day's sheet. `/plan` shows this same page.
 */
export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ week?: string; date?: string }> }) {
  const sp = await searchParams;
  const date = sp.date && isValidDateStr(sp.date) ? sp.date : null;
  const weekAsked = sp.week && isValidDateStr(sp.week) ? sp.week : null;
  const d = await withCurrentUser(async (s, u) => {
    const tz = u.timezone;
    const today = todayIn(tz);
    const startsOn: 0 | 1 = u.preferences?.weekStartsOn === 0 ? 0 : 1;
    // the weeks a swipe can reach, around this week; a week asked for outside them brings its own window
    const anchor = weekAsked ?? date ?? today;
    let { starts, current } = weekStarts(today, startsOn);
    let open = starts.indexOf(weekStart(anchor, startsOn));
    if (open < 0) {
      starts = weekStarts(anchor, startsOn).starts;
      open = starts.indexOf(weekStart(anchor, startsOn));
      current = starts.indexOf(weekStart(today, startsOn));
    }
    const from = starts[0];
    const to = addDaysStr(starts[starts.length - 1], 6 + 7); // + next week's first days under the last one
    const [items, courses] = await series(
      () => getAgenda(s, tz, from, to),
      () => listCourses(s),
    );
    // only the chosen day's blocks are read for their editors (the sheet), never every week
    const dayItems = date ? items.filter((i) => localDateOf(i.startsAt, tz) === date) : [];
    const blocks = await blocksFor(s, tz, dayItems);
    return { items, courses, blocks, dayItems, today, tz, startsOn, starts, current, open, from, to };
  });
  const { tz, today } = d;
  const now = new Date();

  const byDay = new Map<string, AgendaItem[]>();
  for (const i of d.items) {
    const day = localDateOf(i.startsAt, tz);
    byDay.set(day, [...(byDay.get(day) ?? []), i]);
  }
  const holidays = new Map(holidaysBetween(tz, d.from, d.to).map((h) => [h.date, h.name]));
  // a day a connected calendar already marks as off (a Canvas "Thanksgiving Break") shows that, not the holiday again
  for (const i of d.items) {
    if (!i.allDay || i.origin !== "event" || !isDayOff(i.title)) continue;
    const first = localDateOf(i.startsAt, tz);
    // an all-day event ends at the next midnight; at most 60 days are walked
    const end = i.endsAt ? localDateOf(i.endsAt, tz) : addDaysStr(first, 1);
    for (let day = first, n = 0; n === 0 || (day < end && n <= 60); day = addDaysStr(day, 1), n++) holidays.delete(day);
  }

  const href = (p: { week?: string; date?: string }) => {
    const q = new URLSearchParams(Object.entries(p).filter((x): x is [string, string] => !!x[1]));
    return q.size ? `/calendar?${q}` : "/calendar";
  };
  const openWeek = d.starts[d.open];
  const isThisWeek = (w: string) => w === weekStart(today, d.startsOn);

  // "1:00 PM", "4 to 9 PM", "1:00 to 2:15 PM" (the day's sheet)
  const clock = (at: Date, ampm: boolean, short: boolean) => formatIn(at, tz, `${short ? "h" : "h:mm"}${ampm ? " a" : ""}`);
  const timeOf = (i: AgendaItem) => {
    if (i.allDay) return "All day";
    if (!i.endsAt || !i.blocksTime) return clock(i.startsAt, true, false);
    const short = formatIn(i.startsAt, tz, "mm") === "00" && formatIn(i.endsAt, tz, "mm") === "00";
    const same = formatIn(i.startsAt, tz, "a") === formatIn(i.endsAt, tz, "a");
    return `${clock(i.startsAt, !same, short)} to ${clock(i.endsAt, true, short)}`;
  };
  const conflictKeys = new Set(findConflicts(d.dayItems).flatMap((c) => [c.a.key, c.b.key]));
  const sheetThings: SheetThing[] = d.dayItems.map((i) => ({
    key: i.key,
    icon: thingIcon(i),
    // a shift reads "Work" with its place under it, like Today's cards
    title: titleFor(i.title, i.origin).title,
    subtitle: i.location || titleFor(i.title, i.origin).subtitle || i.subtitle,
    time: timeOf(i),
    block: d.blocks[i.key] ?? null,
    done: !!i.done,
    overlaps: conflictKeys.has(i.key),
  }));
  const firstLive = d.dayItems.find((i) => !i.done);

  return (
    <div className="lf-cal flex flex-col gap-2">
      <h1 className="sr-only">Calendar</h1>
      <WeekView
        starts={d.starts}
        current={d.current}
        open={d.open}
        today={today}
        tz={tz}
        startsOn={d.startsOn}
        byDay={byDay}
        holidays={holidays}
        now={now}
        dayHref={(day, week) => href({ week, date: day })}
      />
      {date && (
        <DaySheet
          weekday={date === today ? "Today" : formatDateStr(date, "EEEE")}
          date={formatDateStr(date, "MMM d")}
          holiday={holidays.get(date) ?? null}
          things={sheetThings}
          skyHref={firstLive ? stopHref(firstLive.key) : null}
          closeHref={href({ week: isThisWeek(openWeek) ? undefined : openWeek })}
          defaultDate={date}
          courses={d.courses}
          addAction={createEventAction}
        />
      )}
    </div>
  );
}
