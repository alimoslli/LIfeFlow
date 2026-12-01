"use client";
import { useRouter } from "next/navigation";
import { DayClock, flipClockItem } from "@/components/day-clock/day-clock";
import { celebrate } from "@/components/motion/burst";
import { cheerSkylings } from "@/components/skylings/night";
import { toast } from "@/components/ui/toaster";
import { SHOW_STOP } from "@/lib/today-stop";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import type { ClockData, ClockItem } from "@/lib/day-clock";
import type { TodayMode } from "@/lib/theme";
import { isAppPath } from "@/lib/app-routes";
import { useShell } from "@/components/shell/app-shell";
import { desktop } from "./bridge";
import { useMoments } from "./use-moments";
import "./desktop.css";

export type WidgetSize = "small" | "medium" | "large";
/** macOS widget sizes in points, the window's own (desktop/src/geometry.cjs WIDGET_SIZES). */
export const WIDGET_PX: Record<WidgetSize, [number, number]> = { small: [170, 170], medium: [364, 170], large: [364, 382] };

const clockTime = (ms: number, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(ms));

/** What is still ahead today, from the clock's own saved items (never a guess): not done, not all-day, from now on. */
function upcoming(data: ClockData, now: number): ClockItem[] {
  const nowMin = (now - data.base) / 60_000;
  return data.items
    .filter((i) => !i.done && !i.allDay && i.start >= nowMin - 1 && i.start < 24 * 60 && !["day", "holiday", "spend", "spent"].includes(i.origin ?? ""))
    .sort((a, b) => a.start - b.start)
    .slice(0, 8);
}

/**
 * The wheel or the timeline as a macOS-widget-sized window (ADR 0036): the app's own day clock, same data and same engine.
 * Small (170 x 170): the closed wheel and the one next thing. Medium (364 x 170, the timeline): today's line, scrolled or
 * dragged through the days; a tap on a stop opens its card, whose Open goes to LifeFlow. Large (364 x 382): the wheel (or the
 * line) with what is next under it, scrolling inside for more, and one action. The grip and close button show on hover only.
 */
export function DesktopClock({
  data,
  view,
  size,
  next,
  now,
  mode,
  companion,
}: {
  data: ClockData;
  view: "wheel" | "timeline";
  size: WidgetSize;
  /** Today's next real thing (services/next-up.ts) and where its stop is. */
  next: { text: string; href: string } | null;
  /** The server's time for this render (the page is rendered again every minute), so the list is worked out from it. */
  now: number;
  mode: TodayMode;
  companion?: string | null;
}) {
  useMoments();
  const router = useRouter();
  const { tz } = useShell();
  const [w, h] = WIDGET_PX[size];
  // "Open in LifeFlow": the person's browser, at that stop (the window never navigates away from its own page)
  const open = (href: string) => {
    if (desktop() && isAppPath(href)) desktop()!.openInBrowser(href);
    else router.push(href);
  };
  // a stop opens on the wheel itself, as its own card (the app's own: Done, Edit, Open)
  const showHere = (id: string) => window.dispatchEvent(new CustomEvent(SHOW_STOP, { detail: id }));
  // a tick from the list: the same action as the card's Done and the app's to-dos, with the star and Undo
  const tick = async (it: ClockItem, at: DOMRect) => {
    const r = await flipClockItem(it);
    if (r?.ok) {
      celebrate(at, "small");
      cheerSkylings();
      toast(r.message ?? `Done: ${it.title}.`, {
        action: {
          label: "Undo",
          run: async () => {
            const back = await flipClockItem(it);
            toast(back?.ok ? (back.message ?? "Undone.") : (back?.error ?? "Couldn't undo."), { tone: back?.ok ? "success" : "danger" });
            if (!back?.ok) router.refresh();
          },
        },
      });
    } else {
      toast(r?.error ?? "That didn't save. Try again.", { tone: "danger" });
      router.refresh();
    }
  };
  // the large wheel lists what is next; the clock above it is the app's own
  const ahead = view === "wheel" && size === "large" ? upcoming(data, now) : [];
  return (
    <main className="lf-desk-window" data-view={view} data-size={size} data-testid={`desktop-${view}`} style={{ width: w, height: h }}>
      <div className="lf-desk-grip" data-testid="desktop-grip">
        <span className="lf-desk-dots" aria-hidden />
        <button type="button" aria-label={`Hide the ${view}`} onClick={() => desktop()?.hide()} className="lf-desk-close">
          <PixelIcon name="close" className="h-4 w-4" />
        </button>
      </div>
      {size === "small" ? (
        // the small widget is the large wheel, shown small and still, with the one next thing in words at its foot
        <>
          <div className="lf-desk-shrink" aria-hidden>
            <div className="dc-today lf-desk-big">
              <DayClock data={data} mode={mode} companion={companion} bleed />
            </div>
          </div>
          <button type="button" className="lf-desk-next" data-testid="desktop-next" onClick={() => open(next?.href ?? "/")}>
            <span className="lf-desk-next-tag">Next</span>
            <span className="lf-desk-next-text">{next ? next.text.replace(/^Next:\s*/i, "").split(/ · |, /)[0] : "Nothing planned yet"}</span>
          </button>
        </>
      ) : (
        <>
          <div className="dc-today lf-desk-body">
            <DayClock data={data} mode={mode} companion={companion} open={view === "timeline"} compact={size === "medium"} bleed onOpenStop={open} undoable />
          </div>
          {view === "wheel" && size === "large" && (
            <div className="lf-desk-list" data-testid="desktop-list">
              {ahead.length === 0 && <p className="lf-desk-empty">{next ? next.text : "Nothing planned yet"}</p>}
              {ahead.map((it) => (
                <div key={it.id} className="lf-desk-rowwrap">
                  {it.ref && (it.origin === "task" || it.origin === "assignment") && (
                    <button
                      type="button"
                      className="lf-desk-tick"
                      aria-label={`Mark ${it.title} done`}
                      data-testid="desktop-tick"
                      onClick={(e) => void tick(it, e.currentTarget.getBoundingClientRect())}
                    >
                      <PixelIcon name="box" className="h-4 w-4" />
                    </button>
                  )}
                  <button type="button" className="lf-desk-row" onClick={() => showHere(it.id)}>
                    <span className="lf-desk-row-title">{it.title}</span>
                    <span className="lf-desk-row-time">{clockTime(data.base + it.start * 60_000, tz)}</span>
                  </button>
                </div>
              ))}
              <button type="button" className="lf-sb lf-sb-sun lf-sb-sm lf-desk-action" onClick={() => open(next?.href ?? "/")}>
                Open in LifeFlow
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
