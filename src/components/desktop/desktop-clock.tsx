"use client";
import { useRouter } from "next/navigation";
import { DayClock } from "@/components/day-clock/day-clock";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import type { ClockData } from "@/lib/day-clock";
import type { TodayMode } from "@/lib/theme";
import { isAppPath } from "@/lib/app-routes";
import { desktop } from "./bridge";
import { useMoments } from "./use-moments";
import { usePanelDrag } from "./use-panel-drag";
import { usePanelIdle } from "./use-panel-idle";
import "./desktop.css";

/** The box's window in points: macOS's large widget, a square-ish 364 x 382 (desktop/src/geometry.cjs WIDGET_SIZES.large). One size. */
export const BOX_PX: [number, number] = [364, 382];

/**
 * "My day box" (owner, 2026-12-02, ADR 0036): ONE small window that is the app's own Today wheel and opens into its timeline,
 * the same component, data and actions as Today (DayClock): turn the wheel with a press and drag, tap it to pour the day into
 * the line, slide the line with a press and drag, tap a stop for its card (Done with a star and Undo, Open in LifeFlow), "Back
 * to now", fold it again. It moves only under a press (a pointer passing over it or a trackpad scroll does nothing), and
 * whatever would need more room than the box has (Edit, Pin) opens LifeFlow, so nothing is ever drawn cut off. The empty frame
 * all round it, and its top edge, move the whole window.
 */
export function DesktopClock({
  data,
  next,
  mode,
  companion,
}: {
  data: ClockData;
  next: { text: string; href: string } | null;
  mode: TodayMode;
  companion?: string | null;
}) {
  useMoments();
  usePanelIdle();
  const router = useRouter();
  const drag = usePanelDrag();
  const [w, h] = BOX_PX;
  // "Open in LifeFlow": the person's browser, at that place (the window never navigates away from its own page)
  const open = (href: string) => {
    if (desktop() && isAppPath(href)) desktop()!.openInBrowser(href);
    else router.push(href);
  };
  return (
    <main
      className="lf-desk-window"
      data-view="box"
      data-testid="desktop-box"
      style={{ width: w, height: h }}
      onPointerDown={drag.onPointerDown}
      onPointerMove={drag.onPointerMove}
      onPointerUp={drag.onPointerUp}
      onPointerCancel={drag.onPointerCancel}
    >
      <div className="dc-today lf-desk-body">
        <DayClock data={data} mode={mode} companion={companion} bleed panel onOpenStop={open} undoable>
          {/* under the closed wheel: the one next thing (a tap opens its stop in LifeFlow), then the way to the app */}
          <button type="button" className="lf-desk-next" data-testid="desktop-next" onClick={() => open(next?.href ?? "/")}>
            <span className="lf-desk-next-tag">Next</span>
            <span className="lf-desk-next-text">{next ? next.text.replace(/^Next:\s*/i, "").split(/ · |, /)[0] : "Nothing planned yet"}</span>
          </button>
          <button type="button" className="lf-sb lf-sb-sun lf-sb-sm lf-desk-action" data-testid="desktop-open" onClick={() => open("/")}>
            Open in LifeFlow
          </button>
        </DayClock>
      </div>
      {/* the frame: every empty edge moves the window (cursor: grab); the top edge also holds the close button */}
      <div className="lf-desk-grip" data-drag data-testid="desktop-grip">
        <span className="lf-desk-dots" aria-hidden />
        <button type="button" aria-label="Hide my day box" onClick={() => desktop()?.hide()} className="lf-desk-close">
          <PixelIcon name="close" className="h-4 w-4" />
        </button>
      </div>
      <div className="lf-desk-edge" data-edge="left" data-drag data-testid="desktop-edge" />
      <div className="lf-desk-edge" data-edge="right" data-drag />
      <div className="lf-desk-edge" data-edge="bottom" data-drag />
    </main>
  );
}
