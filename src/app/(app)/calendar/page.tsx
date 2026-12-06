import type { Metadata } from "next";
import Link from "next/link";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { addDaysStr, formatDateStr, formatIn, isValidDateStr, localDateOf, monthEnd, monthStart, todayIn, weekStart } from "@/lib/dates";
import { holidaysBetween, isDayOff } from "@/lib/holidays";
import { monthWeeks, openWeekIndex, SHOWN_A_DAY, thingIcon, thingWord, weekLine } from "@/lib/calendar-month";
import { titleFor } from "@/lib/day-clock";
import { stopHref } from "@/lib/today-stop";
import { cn } from "@/lib/utils";
import { withCurrentUser } from "@/server/auth/current-user";
import { series } from "@/server/db/series";
import { findConflicts, getAgenda, type AgendaItem } from "@/server/services/calendar";
import { blocksFor } from "@/server/services/calendar-blocks";
import { listCourses } from "@/server/services/school";
import { createEventAction } from "./actions";
import { DaySheet, type SheetThing } from "./day-sheet";
import { DropDay } from "./drag";
import { MonthLook, type Look } from "./month-looks";
import { WeekView, weekViewRange, type WeekMode } from "./week-view";
import "./calendar.css";

export const metadata: Metadata = { title: "Calendar" };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_RE = /^\d{4}-\d{2}$/;

/**
 * The Calendar (owner's yes on the picture, 2026-12-06, v6-1): a real month grid with day numbers on the page's sky. The week
 * you are in is open, each thing as its pixel icon and one short word in the day's order; the other weeks are small rows with
 * one block per thing, and a tap opens one. A day's details come up as a sheet. No Week/Month tabs and no timeline on top;
 * `/plan` shows this same page.
 */
export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string; date?: string; week?: string; look?: string }> }) {
  const sp = await searchParams;
  const date = sp.date && isValidDateStr(sp.date) ? sp.date : null;
  const weekMode = (["week", "next7", "fold"] as const).find((l) => l === sp.look) as WeekMode | undefined;
  const look = (["horizon", "columns", "weather"] as const).find((l) => l === sp.look) as Look | undefined;
  const weekAsked = sp.week && isValidDateStr(sp.week) ? sp.week : null;
  const d = await withCurrentUser(async (s, u) => {
    const tz = u.timezone;
    const today = todayIn(tz);
    const month = sp.month && MONTH_RE.test(sp.month) && isValidDateStr(`${sp.month}-01`) ? `${sp.month}-01` : monthStart(date ?? weekAsked ?? today);
    const range = weekMode ? weekViewRange(weekMode, today) : null;
    const gridStart = range ? range.from : weekStart(month);
    const gridEnd = range ? range.to : addDaysStr(weekStart(monthEnd(month)), 6);
    const [items, courses] = await series(
      () => getAgenda(s, tz, gridStart, gridEnd),
      () => listCourses(s),
    );
    // only the chosen day's blocks are read for their editors (the sheet), never the whole month
    const dayItems = date ? items.filter((i) => localDateOf(i.startsAt, tz) === date) : [];
    const blocks = await blocksFor(s, tz, dayItems);
    return { items, courses, blocks, dayItems, today, month, gridStart, gridEnd, tz };
  });
  const { tz, today, month } = d;
  const now = new Date();

  const byDay = new Map<string, AgendaItem[]>();
  for (const i of d.items) {
    const day = localDateOf(i.startsAt, tz);
    byDay.set(day, [...(byDay.get(day) ?? []), i]);
  }
  const holidays = new Map(holidaysBetween(tz, d.gridStart, d.gridEnd).map((h) => [h.date, h.name]));
  // a day a connected calendar already marks as off (a Canvas "Thanksgiving Break") shows that, not the holiday again
  for (const i of d.items) {
    if (!i.allDay || i.origin !== "event" || !isDayOff(i.title)) continue;
    const first = localDateOf(i.startsAt, tz);
    // an all-day event ends at the next midnight; at most 60 days are walked
    const end = i.endsAt ? localDateOf(i.endsAt, tz) : addDaysStr(first, 1);
    for (let day = first, n = 0; n === 0 || (day < end && n <= 60); day = addDaysStr(day, 1), n++) holidays.delete(day);
  }

  const weeks = monthWeeks(month);
  const open = openWeekIndex(weeks, today, { week: weekAsked, date });
  const line = weekLine(weeks[open], byDay, today, now);
  const ym = month.slice(0, 7);
  const prev = monthStart(addDaysStr(month, -1)).slice(0, 7);
  const next = monthStart(addDaysStr(monthEnd(month), 1)).slice(0, 7);
  const href = (p: { month?: string; week?: string; date?: string; look?: string }) =>
    `/calendar?${new URLSearchParams(Object.entries(p).filter((x): x is [string, string] => !!x[1]))}`;

  // "1:00 PM", "4 to 9 PM", "1:00 to 2:15 PM" (the picture's day sheet)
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
    <div className="lf-cal flex flex-col gap-4">
      {weekMode && <WeekView mode={weekMode} today={today} tz={tz} byDay={byDay} now={now} dayHref={(day) => href({ look: weekMode, date: day })} />}
      {!weekMode && (
        <>
          <header className="flex items-center justify-between gap-3">
            <h1 className="font-display text-[1.875rem] leading-[1.1] font-medium tracking-tight whitespace-nowrap sm:text-[2.5rem]">
              {formatDateStr(month, "MMMM")} <span className="text-[0.6em] text-muted">{formatDateStr(month, "yyyy")}</span>
            </h1>
            <nav aria-label="Months" className="flex items-center">
              <Link
                href={href({ month: prev })}
                scroll={false}
                className="tap flex items-center justify-center text-muted hover:text-text"
                aria-label="Previous month"
              >
                <PixelIcon name="back" className="h-4 w-4" />
              </Link>
              <Link href="/calendar" scroll={false} aria-label="Jump to today" className="flex min-h-11 items-center px-1 text-sm font-medium">
                Today
              </Link>
              <Link
                href={href({ month: next })}
                scroll={false}
                className="tap flex items-center justify-center text-muted hover:text-text"
                aria-label="Next month"
              >
                <PixelIcon name="back" className="h-4 w-4 -scale-x-100" />
              </Link>
            </nav>
          </header>

          {look ? (
            <MonthLook look={look} weeks={weeks} byDay={byDay} today={today} ym={ym} tz={tz} href={(q) => href({ ...q, look } as Parameters<typeof href>[0])} />
          ) : (
            <section aria-label="Month" className="lf-cal-grid">
              <div className="lf-cal-row lf-cal-head" aria-hidden>
                {WEEKDAYS.map((w) => (
                  <span key={w}>{w[0]}</span>
                ))}
              </div>
              {weeks.map((week, wi) => {
                if (wi !== open)
                  return (
                    <Link
                      key={week[0]}
                      href={href({ month: ym, week: week[0] })}
                      scroll={false}
                      className="lf-cal-row lf-cal-week"
                      aria-label={`Open the week of ${formatDateStr(week[0], "MMMM d")}`}
                      data-testid="small-week"
                    >
                      {week.map((day) => {
                        const n = (byDay.get(day) ?? []).length;
                        return (
                          <span key={day} className={cn("lf-cal-cell", day.slice(0, 7) !== ym && "lf-cal-out", day < today && "lf-cal-past")} data-day={day}>
                            <span className={cn("lf-cal-num", day === today && "lf-cal-today")}>{Number(day.slice(8))}</span>
                            <span className="lf-cal-blocks" aria-hidden>
                              {Array.from({ length: Math.min(n, SHOWN_A_DAY) }, (_, k) => (
                                <i key={k} />
                              ))}
                            </span>
                          </span>
                        );
                      })}
                    </Link>
                  );
                return (
                  <div key={week[0]} className="lf-cal-row lf-cal-open" data-testid="open-week">
                    {week.map((day) => {
                      const items = byDay.get(day) ?? [];
                      const holiday = holidays.get(day);
                      return (
                        <DropDay
                          key={day}
                          date={day}
                          href={href({ month: ym, week: weekAsked ?? undefined, date: day })}
                          aria-label={`${formatDateStr(day, "EEEE, MMMM d")}${holiday ? `, ${holiday}` : ""}: ${items.length} item${items.length === 1 ? "" : "s"}`}
                          aria-current={day === date ? "date" : undefined}
                          className={cn("lf-cal-cell", day.slice(0, 7) !== ym && "lf-cal-out", day < today && "lf-cal-past", day === date && "lf-cal-picked")}
                        >
                          <span className={cn("lf-cal-num", day === today && "lf-cal-today")}>{Number(day.slice(8))}</span>
                          {holiday && (
                            <span data-testid="holiday" className="lf-cal-thing" title={holiday}>
                              <PixelIcon name="gift" className="h-4 w-4" />
                              <span>Off</span>
                            </span>
                          )}
                          {items.slice(0, SHOWN_A_DAY).map((i) => (
                            <span key={i.key} className={cn("lf-cal-thing", i.done && "lf-cal-done")} title={i.title}>
                              <PixelIcon name={thingIcon(i)} className="h-4 w-4" />
                              <span>{thingWord(i)}</span>
                            </span>
                          ))}
                          {items.length > SHOWN_A_DAY && <span className="lf-cal-more">+{items.length - SHOWN_A_DAY}</span>}
                          {items.length === 0 && !holiday && day === today && <span className="lf-cal-free">free</span>}
                        </DropDay>
                      );
                    })}
                  </div>
                );
              })}
            </section>
          )}

          <div className="flex flex-col gap-1 px-1">
            <p data-testid="week-line" className="text-[0.9375rem] leading-snug">
              <strong className="font-semibold">{line.lead}</strong> {line.rest}
            </p>
            <p className="text-[0.8125rem] text-muted">Tap a week to open it. Tap a day for its details.</p>
          </div>
        </>
      )}

      {date && (
        <DaySheet
          weekday={date === today ? "Today" : formatDateStr(date, "EEEE")}
          date={formatDateStr(date, "MMM d")}
          holiday={holidays.get(date) ?? null}
          things={sheetThings}
          skyHref={firstLive ? stopHref(firstLive.key) : null}
          closeHref={weekMode ? href({ look: weekMode }) : href({ month: ym, week: weeks[open][0] })}
          defaultDate={date}
          courses={d.courses}
          addAction={createEventAction}
        />
      )}
    </div>
  );
}
