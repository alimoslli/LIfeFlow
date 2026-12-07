"use client";
import { useEffect, useRef, useState } from "react";
import type { DayClockHandle, ClockUi } from "@/components/day-clock/engine";
import { ClockBox } from "@/components/widget/clock-box";
import { FRAME_POINTS, clockDataFromDay, type DayLike, type Face, type Size } from "@/lib/widget-frames";

/**
 * Draws one frame of the real day clock and says so when it is painted: `window.__widgetFrameReady = true`. The phone's own code
 * (NativeWidget.renderFrames) waits for it, then takes the picture. Held still at `minute` with the engine's `data-frozen-now`.
 */
export function WidgetFramePicture({ day, face, size, minute }: { day: DayLike & { skyling: { key: string } }; face: Face; size: Size; minute: number }) {
  const ctl = useRef<DayClockHandle | null>(null);
  const ui = useRef<ClockUi | null>(null);
  const [data] = useState(() => clockDataFromDay(day));
  useEffect(() => {
    let dead = false;
    (async () => {
      const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
      const until = async (test: () => boolean, ms: number) => {
        const end = Date.now() + ms;
        while (!test() && Date.now() < end) await wait(40);
      };
      await until(() => !!ctl.current && !!document.querySelector(".dc"), 4000);
      if (dead) return;
      if (face === "line") {
        ctl.current?.setOpen(true);
        await until(() => ui.current?.state === "timeline", 4000);
      }
      await wait(450);
      const root = document.querySelector<HTMLElement>(".dc");
      if (root) root.dataset.frozenNow = String(minute);
      ctl.current?.update(data);
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      await wait(120);
      if (!dead) (window as unknown as { __widgetFrameReady?: boolean }).__widgetFrameReady = true;
    })();
    return () => {
      dead = true;
    };
  }, [face, minute, data]);
  const { w, h } = FRAME_POINTS[size];
  return (
    <div style={{ width: w, height: h, overflow: "hidden", position: "relative" }} data-testid="widget-frame">
      <ClockBox size={size} data={data} companion={day.skyling.key} fit onControls={(c) => (ctl.current = c)} onUi={(u) => (ui.current = u)} />
    </div>
  );
}
