"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import type { PixelName } from "@/components/pixel/art";
import { Sheet } from "@/components/ui/sheet";
import type { ActionState } from "@/server/actions";
import { EditableBlock, type Block } from "../plan/block-editor";
import { EventDialog } from "./event-dialog";

export type SheetThing = {
  key: string;
  icon: PixelName;
  title: string;
  subtitle: string | null;
  time: string;
  block: Block | null;
  done: boolean;
  overlaps: boolean;
};

/**
 * A day's details as a sheet from below (picture v6-1, "a busy day, a sheet"): each thing with its pixel icon, name, place or
 * class, and time; a tap opens its editor (events, classes, shifts, assignments) or its to-do. From there you can see the day
 * on Today's sky. The sheet is the page's `?date=`, so closing it goes back to the month without the day.
 */
export function DaySheet({
  weekday,
  date,
  holiday,
  things,
  skyHref,
  closeHref,
  defaultDate,
  courses,
  addAction,
}: {
  weekday: string;
  date: string;
  holiday: string | null;
  things: SheetThing[];
  skyHref: string | null;
  closeHref: string;
  defaultDate: string;
  courses: { id: string; name: string; code: string | null }[];
  addAction: (p: ActionState, fd: FormData) => Promise<ActionState>;
}) {
  const router = useRouter();
  return (
    <Sheet open onClose={() => router.replace(closeHref, { scroll: false })} label={`${weekday}, ${date}`}>
      <section aria-label="Selected day" className="flex flex-col gap-4 px-6 pt-2 pb-6">
        <h2 tabIndex={-1} autoFocus className="lf-sheet-title flex items-baseline gap-2">
          <span className="font-display text-[1.75rem] leading-tight font-medium">{weekday}</span>
          <span className="text-sm text-muted">{date}</span>
        </h2>
        {holiday && (
          <p data-testid="holiday-day" className="-mt-3 text-sm text-muted">
            {holiday}
          </p>
        )}
        {things.length === 0 ? (
          <p className="py-4 text-[0.9375rem] text-muted">{holiday ? "A holiday, nothing planned." : "Nothing planned."}</p>
        ) : (
          <ul className="flex flex-col">
            {things.map((t) => (
              <li key={t.key}>
                <EditableBlock block={t.block} className="flex min-h-14 items-center gap-3 rounded-2xl px-1 py-2 transition-colors hover:bg-text/[0.04]">
                  <PixelIcon name={t.icon} className={`h-8 w-8 shrink-0 ${t.done ? "opacity-50" : ""}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[0.9375rem] font-medium ${t.done ? "text-muted line-through" : ""}`}>{t.title}</span>
                    {t.subtitle && <span className="block truncate text-[0.8125rem] text-muted">{t.subtitle}</span>}
                  </span>
                  {t.overlaps && <span className="text-xs text-warning">Overlaps</span>}
                  <span className="tabular shrink-0 text-[0.875rem] font-medium">{t.time}</span>
                </EditableBlock>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between gap-3 pt-1">
          {skyHref ? (
            <Link href={skyHref} className="tap flex items-center gap-2 text-sm font-medium">
              <PixelIcon name="today" className="h-4 w-4" />
              See this day on your sky
            </Link>
          ) : (
            <span />
          )}
          {/* until the one add control ships in the top bar (picture v6-8), the day keeps its own way to add an event */}
          <EventDialog action={addAction} defaultDate={defaultDate} courses={courses} />
        </div>
      </section>
    </Sheet>
  );
}
