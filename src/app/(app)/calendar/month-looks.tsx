/**
 * PROPOSAL ONLY (owner, 2026-12-06: the approved grid reads as "so many numbers and stacks" on a busy month). Three ways to show
 * how each day goes, rendered from the real agenda for pictures; picked by `?look=`. Not shipped until the owner picks one.
 */
import Link from "next/link";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { addDaysStr, formatDateStr, localDateOf, localTimeOf } from "@/lib/dates";
import { thingIcon, thingWord } from "@/lib/calendar-month";
import { cn } from "@/lib/utils";
import type { AgendaItem } from "@/server/services/calendar";

export type Look = "horizon" | "columns" | "weather";
const DAY_FROM = 7 * 60; // waking hours on the strip: 7 AM
const DAY_TO = 23 * 60; //  to 11 PM

type Cat = "class" | "work" | "due" | "other";
function catOf(i: AgendaItem): Cat {
  if (i.origin === "shift" || i.kind === "work") return "work";
  if (i.origin === "assignment" || i.origin === "task" || i.kind === "deadline" || i.kind === "exam") return "due";
  if (i.kind === "class") return "class";
  return "other";
}
const mins = (d: Date, tz: string) => {
  const [h, m] = localTimeOf(d, tz).split(":").map(Number);
  return h * 60 + m;
};
const pct = (m: number) => Math.max(0, Math.min(100, ((m - DAY_FROM) / (DAY_TO - DAY_FROM)) * 100));

/** Blocks on the day's waking-hours line: where each thing sits in the day. Due things are a point (a tick). */
function segments(items: AgendaItem[], tz: string) {
  return items
    .filter((i) => !i.allDay)
    .map((i) => {
      const s = mins(i.startsAt, tz);
      const cat = catOf(i);
      const point = cat === "due" && i.origin !== "event";
      const e = !point && i.endsAt ? Math.max(s + 20, localDateOf(i.endsAt, tz) === localDateOf(i.startsAt, tz) ? mins(i.endsAt, tz) : 24 * 60) : s;
      return { key: i.key, cat, point, left: pct(point ? Math.min(s, DAY_TO - 10) : s), width: point ? 0 : Math.max(3, pct(e) - pct(s)) };
    });
}

function busyHours(items: AgendaItem[]) {
  return items.reduce((h, i) => h + (i.blocksTime && i.endsAt && !i.allDay ? (i.endsAt.getTime() - i.startsAt.getTime()) / 3_600_000 : 0), 0);
}

type Props = {
  look: Look;
  weeks: string[][];
  byDay: Map<string, AgendaItem[]>;
  today: string;
  ym: string;
  tz: string;
  href: (p: { month?: string; week?: string; date?: string }) => string;
};

export function MonthLook(p: Props) {
  if (p.look === "columns") return <Columns {...p} />;
  return (
    <section aria-label="Month" className="lf-cal-grid">
      <div className="lf-cal-row lf-cal-head" aria-hidden>
        {["M", "T", "W", "T", "F", "S", "S"].map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>
      {p.weeks.map((week) => (
        <div key={week[0]} className="lf-cal-row">
          {week.map((day) => {
            const items = (p.byDay.get(day) ?? []).filter((i) => !i.done);
            return (
              <Link
                key={day}
                href={p.href({ month: p.ym, date: day })}
                scroll={false}
                aria-label={`${formatDateStr(day, "EEEE, MMMM d")}: ${items.length} item${items.length === 1 ? "" : "s"}`}
                className={cn("lf-cal-cell lf-look-cell", day.slice(0, 7) !== p.ym && "lf-cal-out", day < p.today && "lf-cal-past")}
              >
                <span className={cn("lf-cal-num", day === p.today && "lf-cal-today")}>{Number(day.slice(8))}</span>
                {p.look === "horizon" ? <Horizon items={items} tz={p.tz} /> : <Weather items={items} />}
              </Link>
            );
          })}
        </div>
      ))}
      {p.look === "horizon" && (
        <p className="lf-look-key" aria-hidden>
          <span>
            <i className="lf-seg-class" /> Class
          </span>
          <span>
            <i className="lf-seg-work" /> Work
          </span>
          <span>
            <i className="lf-seg-other" /> Plans
          </span>
          <span>
            <i className="lf-tick" /> Due
          </span>
          <span className="text-muted">7 AM to 11 PM</span>
        </p>
      )}
    </section>
  );
}

function Horizon({ items, tz }: { items: AgendaItem[]; tz: string }) {
  return (
    <span className="lf-horizon-day" aria-hidden>
      {segments(items, tz).map((s) =>
        s.point ? (
          <i key={s.key} className="lf-tick" style={{ left: `${s.left}%` }} />
        ) : (
          <i key={s.key} className={`lf-seg lf-seg-${s.cat}`} style={{ left: `${s.left}%`, width: `${s.width}%` }} />
        ),
      )}
    </span>
  );
}

function Weather({ items }: { items: AgendaItem[] }) {
  const h = busyHours(items);
  const due = items.filter((i) => catOf(i) === "due").length;
  const sky = items.length === 0 ? null : h <= 3 ? "clear" : h <= 7 ? "cloudy" : "full";
  return (
    <span className="flex flex-col items-center gap-0.5" aria-hidden>
      {sky === "clear" && <PixelIcon name="today" className="h-4 w-4" />}
      {sky === "cloudy" && <PixelIcon name="cloud" className="h-4 w-4" />}
      {sky === "full" && <PixelIcon name="cloud" className="h-4 w-4 brightness-75" />}
      {sky && <span className="text-[0.625rem] text-muted">{h >= 1 ? `${Math.round(h)}h` : "light"}</span>}
      {due > 0 && <span className="text-[0.625rem] font-medium text-sun-ink">{due} due</span>}
    </span>
  );
}

/** Two weeks as columns that run down through the day: the shape of every day, side by side. */
function Columns({ weeks, byDay, today, tz, href, ym }: Props) {
  const found = weeks.findIndex((w) => w.includes(today));
  const i = found >= 0 ? found : 2;
  const shown = weeks.slice(i, i + 2);
  return (
    <section aria-label="Weeks" className="flex flex-col gap-5">
      {shown.map((week) => (
        <div key={week[0]}>
          <p className="mb-1 px-1 text-[0.8125rem] font-medium text-muted">Week of {formatDateStr(week[0], "MMM d")}</p>
          <div className="lf-cols">
            {week.map((day) => {
              const items = (byDay.get(day) ?? []).filter((x) => !x.done && !x.allDay);
              return (
                <Link key={day} href={href({ month: ym, date: day })} scroll={false} className={cn("lf-col", day < today && "lf-cal-past")}>
                  <span className={cn("lf-cal-num mx-auto", day === today && "lf-cal-today")}>
                    <span className="mr-0.5 text-[0.625rem] text-muted">{formatDateStr(day, "EEEEE")}</span>
                    {Number(day.slice(8))}
                  </span>
                  <span className="lf-col-day">
                    {items.map((it) => {
                      const s = mins(it.startsAt, tz);
                      const e = it.endsAt && catOf(it) !== "due" ? mins(it.endsAt, tz) : s + 45;
                      return (
                        <span
                          key={it.key}
                          className={`lf-col-block lf-seg-${catOf(it)}`}
                          style={{ top: `${pct(Math.min(s, DAY_TO - 45))}%`, height: `${Math.max(7, pct(e) - pct(s))}%` }}
                        >
                          <PixelIcon name={thingIcon(it)} className="h-4 w-4" />
                          {e - s >= 75 && <span>{thingWord(it)}</span>}
                        </span>
                      );
                    })}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
      <p className="px-1 text-[0.8125rem] text-muted">
        Each column runs from 7 AM at the top to 11 PM at the bottom. Next: {formatDateStr(addDaysStr(shown[shown.length - 1][0], 7), "MMM d")}
      </p>
    </section>
  );
}
