"use client";
import { DayClock } from "@/components/day-clock/day-clock";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import type { ClockData } from "@/lib/day-clock";
import type { TodayMode } from "@/lib/theme";
import { desktop } from "./bridge";
import { useMoments } from "./use-moments";
import "./desktop.css";

/**
 * The wheel or the timeline as a floating window (ADR 0036): the app's own day clock, same data and same engine, in a window
 * of its own. "wheel" stays closed (a tap on it opens its day); "timeline" is open as a line. A thin grip on top drags the
 * window (the clock's own gestures own the rest) and a close button puts it away (it comes back from the menu bar).
 */
export function DesktopClock({ data, view, mode, companion }: { data: ClockData; view: "wheel" | "timeline"; mode: TodayMode; companion?: string | null }) {
  useMoments();
  return (
    <main className="lf-desk-window" data-view={view} data-testid={`desktop-${view}`}>
      <div className="lf-desk-grip" data-testid="desktop-grip">
        <span className="lf-desk-dots" aria-hidden />
        <button type="button" aria-label={`Hide the ${view}`} onClick={() => desktop()?.hide()} className="lf-desk-close">
          <PixelIcon name="close" className="h-4 w-4" />
        </button>
      </div>
      <div className="dc-today lf-desk-body">
        <DayClock data={data} mode={mode} companion={companion} open={view === "timeline"} />
      </div>
    </main>
  );
}
