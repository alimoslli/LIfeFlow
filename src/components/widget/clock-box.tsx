"use client";
import "@/components/desktop/desktop.css";
import { DayClock } from "@/components/day-clock/day-clock";
import type { ClockUi, DayClockHandle } from "@/components/day-clock/engine";
import type { ClockData } from "@/lib/day-clock";
import { FRAME_LAYOUT, FRAME_POINTS, type Size } from "@/lib/widget-frames";

/** What is hidden in the widget's pictures: the count bubbles, the controls and (on the smaller two) the words, as in the approved pictures. */
const HIDE_ALWAYS = ".dc-badge,.dc-badge-t,.dc-sub,.dc-hit,.dc-tiles,.dc-pinbar,.dc-hint,.dc-foot,.dc-hap,.dc-back";
const HIDE_WORDS = ".dc-n-t,.dc-n-n,.dc-now-t,.dc-w-tag,.dc-rim-t,.dc-dome text:not(.dc-badge-t)";
export const hideRules = (size: Size) => `.wf-hide :is(${HIDE_ALWAYS}${size === "large" ? "" : `,${HIDE_WORDS}`}){display:none!important}`;

/**
 * One real day clock at a widget picture's size: the same box the offscreen renderer (src/lib/widget-render.tsx) and the native fallback
 * page (/widget-frame) draw, so both make the same picture. It is laid out at `FRAME_LAYOUT` times the size (the wheel needs room) and,
 * when `fit` is on, scaled down to the size in points. The skyling does not say hello here: a picture is a still.
 */
export function ClockBox({
  size,
  data,
  companion,
  fit = false,
  onControls,
  onUi,
}: {
  size: Size;
  data: ClockData;
  companion: string;
  fit?: boolean;
  onControls?: (c: DayClockHandle | null) => void;
  onUi?: (u: ClockUi) => void;
}) {
  const k = FRAME_LAYOUT[size];
  const w = FRAME_POINTS[size].w * k;
  const h = FRAME_POINTS[size].h * k;
  return (
    <>
      <style>{hideRules(size)}</style>
      <div
        className="dc-today lf-desk-window wf-hide"
        data-view="box"
        style={{
          width: w,
          height: h,
          position: "relative",
          overflow: "hidden",
          ...(fit && k !== 1 ? { transform: `scale(${1 / k})`, transformOrigin: "0 0" } : {}),
        }}
      >
        <div className="lf-desk-body" style={{ width: w, height: h }}>
          <DayClock data={data} mode="full" companion={companion} bleed panel still onControls={onControls} onUi={onUi} />
        </div>
      </div>
    </>
  );
}
