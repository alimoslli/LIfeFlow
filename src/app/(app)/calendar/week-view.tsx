/**
 * The Calendar by weeks (owner's pick, 2026-12-06, "Go with C"; the rule is in lib/calendar-week.ts). One real week fills the
 * screen and a swipe moves a week at a time. Each day is one row in plain words: its name and date, then each thing as its
 * picture, its name and its time. No colour codes and no letter-and-number day labels. A tap opens the day's sheet.
 */
import Link from "next/link";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { formatDateStr } from "@/lib/dates";
import { countLine, ROW_SHOWS, thingIcon, thingName, thingTime, weekLayout, weekLine, weekSpan, weekTitle } from "@/lib/calendar-week";
import { cn } from "@/lib/utils";
import type { AgendaItem } from "@/server/services/calendar";
import { BackToThisWeek, WeekArrows, WeekScroller } from "./week-scroller";

type Props = {
  starts: string[];
  current: number;
  open: number;
  today: string;
  tz: string;
  startsOn: 0 | 1;
  byDay: Map<string, AgendaItem[]>;
  holidays: Map<string, string>;
  now: Date;
  dayHref: (day: string, weekStart: string) => string;
};

export function WeekView({ starts, current, open, today, tz, startsOn, byDay, holidays, now, dayHref }: Props) {
  return (
    <WeekScroller current={current} open={open} titles={starts.map((s) => weekTitle(s, today, startsOn))}>
      {starts.map((start, index) => {
        const title = weekTitle(start, today, startsOn);
        const { past, days, next } = weekLayout(start, today);
        const line = weekLine([...past, ...days], byDay, today, now, startsOn);
        const row = (day: string) => (
          <DayRow key={day} day={day} today={today} tz={tz} items={byDay.get(day) ?? []} holiday={holidays.get(day)} href={dayHref(day, start)} />
        );
        const pastCount = countLine(past.flatMap((d) => byDay.get(d) ?? []));
        return (
          <section key={start} aria-label={title} className="lf-week" data-week={start}>
            <header className="flex flex-col gap-0.5 px-1">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-[1.75rem] leading-tight font-medium">{title}</h2>
                <WeekArrows index={index} />
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-muted">{weekSpan(start)}</span>
                <BackToThisWeek index={index} />
              </div>
              <p data-testid="week-line" className="pt-1 text-[0.875rem] leading-snug text-text-2">
                {/* the title already names the week; the line says only what's in it */}
                {line.lead !== `${title}:` && <span className="font-semibold text-text">{line.lead} </span>}
                {line.rest}
              </p>
            </header>
            {past.length > 0 && (
              <details className="lf-week-fold" data-testid="week-fold">
                <summary className="min-h-11">
                  <PixelIcon name="back" className="lf-week-caret h-4 w-4 shrink-0" />
                  <span className="font-medium whitespace-nowrap">Earlier this week</span>
                  <span className="min-w-0 truncate text-text-2">{pastCount || "nothing planned"}</span>
                </summary>
                <ol className="lf-week-days">{past.map(row)}</ol>
              </details>
            )}
            <ol className="lf-week-days">{days.map(row)}</ol>
            {next.length > 0 && (
              <>
                <p className="px-1 pt-1 text-[0.8125rem] font-semibold text-muted">Next week starts</p>
                <ol className="lf-week-days">{next.map(row)}</ol>
              </>
            )}
          </section>
        );
      })}
    </WeekScroller>
  );
}

function DayRow({ day, today, tz, items, holiday, href }: { day: string; today: string; tz: string; items: AgendaItem[]; holiday?: string; href: string }) {
  const isToday = day === today;
  // a fuller day shows ROW_SHOWS things and "and N more"; one more fits in place of that line
  const shown = items.length > ROW_SHOWS + 1 ? items.slice(0, ROW_SHOWS) : items;
  const count = items.length + (holiday ? 1 : 0);
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        className={cn("lf-week-day", isToday && "lf-week-today", day < today && "lf-week-past")}
        aria-current={isToday ? "date" : undefined}
        data-day={day}
      >
        <span className="lf-week-name">
          {/* the row's name is its own words (WCAG label-in-name); a screen reader hears the full weekday */}
          <span className="text-[1rem] font-semibold">
            {isToday ? (
              "Today"
            ) : (
              <abbr title={formatDateStr(day, "EEEE")} className="no-underline">
                {formatDateStr(day, "EEE")}
              </abbr>
            )}
          </span>
          <span className="text-[0.75rem] text-muted">{formatDateStr(day, "MMM d")}</span>
        </span>
        <span className="lf-week-things">
          {holiday && (
            <span className="lf-week-thing" data-testid="holiday">
              <PixelIcon name="gift" className="h-4 w-4 shrink-0" />
              <span className="truncate">{holiday}</span>
            </span>
          )}
          {count === 0 && <span className="text-[0.875rem] text-muted">Free</span>}
          {shown.map((i) => (
            <span key={i.key} className={cn("lf-week-thing", i.done && "lf-week-done")}>
              <PixelIcon name={thingIcon(i)} className="h-4 w-4 shrink-0" />
              <span className="lf-week-thing-name">{thingName(i)}</span>
              <span className="shrink-0 text-muted">{thingTime(i, tz)}</span>
            </span>
          ))}
          {shown.length < items.length && <span className="pl-6 text-[0.8125rem] text-muted">and {items.length - shown.length} more</span>}
        </span>
      </Link>
    </li>
  );
}
