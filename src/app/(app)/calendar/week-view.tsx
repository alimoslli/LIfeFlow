/**
 * PROPOSAL (owner, 2026-12-06: "we should be going by weeks ... the whole screen shows my one week ... I can also scroll to
 * see the upcoming weeks and the weeks that went by"). One week fills the screen; swipe sideways for the weeks before and
 * after. Each day is one row in plain words: the day's name, then each thing as its picture, its name and its time. No colour
 * codes, no letter-and-number day labels. A tap opens the day. `mode` decides what a "week" is: Monday to Sunday, or the
 * next seven days from today.
 */
import Link from "next/link";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { addDaysStr, formatDateStr, formatIn, localDateOf, weekStart } from "@/lib/dates";
import { titleFor } from "@/lib/day-clock";
import { thingIcon, weekLine } from "@/lib/calendar-month";
import { cn } from "@/lib/utils";
import type { AgendaItem } from "@/server/services/calendar";
import { WeekScroller } from "./week-scroller";

export type WeekMode = "week" | "next7";
const SHOWN = 3;

function when(i: AgendaItem, tz: string) {
  if (i.allDay) return "all day";
  const t = (d: Date, ampm: boolean) => formatIn(d, tz, `${formatIn(d, tz, "mm") === "00" ? "h" : "h:mm"}${ampm ? " a" : ""}`);
  if (i.origin === "assignment" || i.origin === "task" || !i.blocksTime) return `due ${t(i.startsAt, true)}`;
  if (i.origin === "shift" && i.endsAt) {
    const same = formatIn(i.startsAt, tz, "a") === formatIn(i.endsAt, tz, "a");
    return `${t(i.startsAt, !same)} to ${t(i.endsAt, true)}`;
  }
  return t(i.startsAt, true);
}

function name(i: AgendaItem) {
  const t = titleFor(i.title, i.origin).title;
  return t.length > 22 ? `${t.slice(0, 21)}…` : t;
}

export function WeekView({
  mode,
  today,
  tz,
  byDay,
  now,
  dayHref,
}: {
  mode: WeekMode;
  today: string;
  tz: string;
  byDay: Map<string, AgendaItem[]>;
  now: Date;
  dayHref: (day: string) => string;
}) {
  const first = mode === "week" ? weekStart(today) : today;
  const starts = [-2, -1, 0, 1, 2, 3].map((n) => addDaysStr(first, n * 7));
  return (
    <WeekScroller current={2}>
      {starts.map((start, n) => {
        const days = Array.from({ length: 7 }, (_, k) => addDaysStr(start, k));
        const offset = n - 2;
        const title =
          offset === 0
            ? mode === "week"
              ? "This week"
              : "Next 7 days"
            : offset === -1
              ? mode === "week"
                ? "Last week"
                : "The 7 days before"
              : offset === 1
                ? mode === "week"
                  ? "Next week"
                  : "The 7 days after"
                : `Week of ${formatDateStr(start, "MMM d")}`;
        const raw = weekLine(days, byDay, today, now);
        // the next 7 days start today: everything in them is still ahead, so no "this week ... left"
        const line = mode === "next7" && offset === 0 && raw.lead === "This week:" ? { lead: "Coming up:", rest: raw.rest.replace(" left.", ".") } : raw;
        return (
          <section key={start} aria-label={title} className="lf-week" data-testid={offset === 0 ? "this-week" : undefined}>
            <header className="flex flex-col gap-0.5 px-1">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-[1.75rem] leading-tight font-medium">{title}</h2>
                <span className="text-sm text-muted">
                  {formatDateStr(days[0], "MMM d")} to {formatDateStr(days[6], days[6].slice(5, 7) === days[0].slice(5, 7) ? "d" : "MMM d")}
                </span>
              </div>
              <p className="text-[0.875rem] leading-snug text-text-2">
                <span className="font-semibold text-text">{line.lead}</span> {line.rest}
              </p>
            </header>
            <ol className="lf-week-days">
              {days.map((day) => {
                const items = byDay.get(day) ?? [];
                const isToday = day === today;
                const past = day < today;
                return (
                  <li key={day}>
                    <Link
                      href={dayHref(day)}
                      scroll={false}
                      className={cn("lf-week-day", isToday && "lf-week-today", past && "lf-week-past")}
                      aria-label={`${formatDateStr(day, "EEEE, MMMM d")}: ${items.length ? `${items.length} thing${items.length === 1 ? "" : "s"}` : "free"}`}
                    >
                      <span className="lf-week-name">
                        <span className="text-[1rem] font-semibold">{isToday ? "Today" : formatDateStr(day, "EEE")}</span>
                        <span className="text-[0.75rem] text-muted">{formatDateStr(day, "MMM d")}</span>
                      </span>
                      <span className="lf-week-things">
                        {items.length === 0 && <span className="text-[0.875rem] text-muted">Free</span>}
                        {items.slice(0, items.length > SHOWN + 1 ? SHOWN : SHOWN + 1).map((i) => (
                          <span key={i.key} className={cn("lf-week-thing", i.done && "lf-week-done")}>
                            <PixelIcon name={thingIcon(i)} className="h-4 w-4 shrink-0" />
                            <span className="truncate">{name(i)}</span>
                            <span className="shrink-0 text-muted">{when(i, tz)}</span>
                          </span>
                        ))}
                        {items.length > SHOWN + 1 && <span className="pl-6 text-[0.8125rem] text-muted">and {items.length - SHOWN} more</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </WeekScroller>
  );
}

/** Which days the week view needs from the agenda: two weeks back to three ahead. */
export function weekViewRange(mode: WeekMode, today: string) {
  const first = mode === "week" ? weekStart(today) : today;
  return { from: addDaysStr(first, -14), to: addDaysStr(first, 4 * 7 - 1) };
}

export const dayOf = (i: AgendaItem, tz: string) => localDateOf(i.startsAt, tz);
