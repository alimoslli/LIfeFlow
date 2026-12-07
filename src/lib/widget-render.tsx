"use client";
/**
 * The iPhone widget's pictures (owner's yes, 2026-12-07): the app's real day clock drawn offscreen, at the widget's sizes, at a set of
 * moments, as PNGs. `WidgetFrameStage` sits in the app layout and draws nothing until `renderWidgetSet` asks it to; it mounts one
 * `DayClock` at a time in a box outside the screen, holds the engine's clock still at each moment (`data-frozen-now`), and reads the
 * picture back (src/lib/dom-png.ts). The "+1/+2" count bubbles, the words and the controls are hidden, as in the approved pictures.
 * It also draws the skyling's face and the pixel icons the widget names. Nothing here is saved or sent; the caller hands the result to
 * the plugin. No money, health or place words ever reach it (the day payload is already plain: services/widget-day.ts).
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "@/components/desktop/desktop.css";
import { DayClock } from "@/components/day-clock/day-clock";
import { drawCompanion } from "@/components/day-clock/companion";
import type { ClockUi, DayClockHandle } from "@/components/day-clock/engine";
import { pixelPathsOfKey } from "@/components/day-clock/pixel-icons";
import { companionOf, isCompanionKey } from "@/lib/companions";
import type { ClockData } from "@/lib/day-clock";
import { elementToPng } from "@/lib/dom-png";
import {
  FACES,
  FRAME_LAYOUT,
  FRAME_POINTS,
  FRAME_SCALE,
  MAX_FRAME_BYTES,
  SIZES,
  clockDataFromDay,
  frameInstant,
  frameMinutes,
  frameName,
  iconName,
  type DayLike,
  type Face,
  type FramesManifest,
  type Size,
} from "@/lib/widget-frames";

export type RenderedSet = { manifest: FramesManifest; files: { name: string; base64: string }[] };
export type RenderDay = DayLike & { skyling: { key: string } };

const KEEP = /(^|[\s,{])(:root|html|body|\*)|dc-|lf-desk|wf-hide|@keyframes|lf-px/;
const HIDE_ALWAYS = ".dc-badge,.dc-badge-t,.dc-sub,.dc-hit,.dc-tiles,.dc-pinbar,.dc-hint,.dc-foot,.dc-hap,.dc-back";
const HIDE_WORDS = ".dc-n-t,.dc-n-n,.dc-now-t,.dc-w-tag,.dc-rim-t,.dc-dome text:not(.dc-badge-t)";
const CHUNK = 12;
const ABORT_AFTER_MS = 120_000;

type Spec = { size: Size; face: Face; data: ClockData; companion: string };
type Runner = (day: RenderDay) => Promise<RenderedSet | null>;
let runner: Runner | null = null;
let busy = false;

/** Draws the widget's pictures for this day, or null when the stage isn't on the page or one is already being drawn. */
export async function renderWidgetSet(day: RenderDay): Promise<RenderedSet | null> {
  if (!runner || busy) return null;
  busy = true;
  try {
    return await runner(day);
  } catch {
    return null;
  } finally {
    busy = false;
  }
}

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const frames2 = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
async function until(test: () => boolean, ms: number) {
  const end = Date.now() + ms;
  while (!test()) {
    if (Date.now() > end) return false;
    await wait(40);
  }
  return true;
}

const dataUrlBase64 = (c: HTMLCanvasElement) => c.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");

/** The skyling's face: its idle picture, 64 x 64, transparent (white for the Lock Screen). */
function facePng(companionKey: string, white: boolean): string | null {
  try {
    const src = document.createElement("canvas");
    drawCompanion(src, companionOf(isCompanionKey(companionKey) ? companionKey : "ray"), "idle", 0, false);
    const out = document.createElement("canvas");
    out.width = out.height = 64;
    const g = out.getContext("2d");
    if (!g) return null;
    g.imageSmoothingEnabled = false;
    g.drawImage(src, 8, 8, 48, 48); // whole pixels: 24 x 2
    if (white) {
      g.globalCompositeOperation = "source-in";
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, 64, 64);
    }
    return dataUrlBase64(out);
  } catch {
    return null;
  }
}

/** A pixel icon: 12 x 12 drawn at 3x (36 x 36), in colour or all white. */
function iconPng(key: string, white: boolean): string | null {
  const paths = pixelPathsOfKey(key);
  if (!paths) return null;
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 36;
    const g = c.getContext("2d");
    if (!g) return null;
    g.scale(3, 3);
    for (const p of paths) {
      g.fillStyle = white ? "#ffffff" : p.fill;
      g.fill(new Path2D(p.d));
    }
    return dataUrlBase64(c);
  } catch {
    return null;
  }
}

export function WidgetFrameStage() {
  const [spec, setSpec] = useState<Spec | null>(null);
  const ctl = useRef<DayClockHandle | null>(null);
  const ui = useRef<ClockUi | null>(null);
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    runner = async (day) => {
      const started = Date.now();
      const today = clockDataFromDay(day);
      const minutes = frameMinutes(day);
      const files: { name: string; base64: string }[] = [];
      const frames: FramesManifest["frames"] = [];
      let bytes = 0;
      const add = (name: string, base64: string | null) => {
        if (!base64) return false;
        const size = Math.floor((base64.length * 3) / 4);
        if (bytes + size > MAX_FRAME_BYTES) return false;
        bytes += size;
        files.push({ name, base64 });
        return true;
      };
      // the face and the icons first (small), so the widget always has them
      add("face.png", facePng(day.skyling.key, false));
      add("face-white.png", facePng(day.skyling.key, true));
      const icons: FramesManifest["icons"] = [];
      for (const key of new Set(day.items.map((i) => i.icon))) {
        if (add(iconName(key, false), iconPng(key, false)) && add(iconName(key, true), iconPng(key, true))) icons.push({ key, name: iconName(key, false) });
      }
      let full = false;
      for (let at = 0; at < minutes.length && !full; at += CHUNK) {
        const chunk = minutes.slice(at, at + CHUNK);
        for (const size of SIZES) {
          for (const face of FACES) {
            if (full || document.visibilityState !== "visible" || Date.now() - started > ABORT_AFTER_MS) {
              full = true;
              break;
            }
            ui.current = null;
            ctl.current = null;
            setSpec({ size, face, data: today, companion: day.skyling.key });
            if (!(await until(() => !!ctl.current && !!box.current?.querySelector(".dc"), 4000))) continue;
            if (face === "line") {
              (ctl.current as DayClockHandle | null)?.setOpen(true);
              await until(() => ui.current?.state === "timeline", 4000);
            }
            await wait(450); // the sky settles; the skyling's hello is over
            const root = box.current!.querySelector<HTMLElement>(".dc")!;
            const k = FRAME_LAYOUT[size];
            const { w, h } = FRAME_POINTS[size];
            for (const minute of chunk) {
              root.dataset.frozenNow = String(minute);
              (ctl.current as DayClockHandle | null)?.update(today);
              await frames2();
              await wait(60);
              const wrap = box.current!.querySelector<HTMLElement>(".lf-desk-window")!;
              const png = await elementToPng(wrap, w * k, h * k, FRAME_SCALE / k, KEEP);
              const name = frameName(size, face, minute);
              if (!add(name, png)) {
                if (png) full = true;
                continue;
              }
              frames.push({ face, size, at: frameInstant(day, minute), name });
            }
          }
        }
      }
      setSpec(null);
      if (!frames.length) return null;
      return { manifest: { v: 1, asOf: day.asOf, frames, icons }, files };
    };
    return () => {
      runner = null;
    };
  }, []);

  if (!spec) return null;
  const k = FRAME_LAYOUT[spec.size];
  const w = FRAME_POINTS[spec.size].w * k;
  const h = FRAME_POINTS[spec.size].h * k;
  const hide = HIDE_ALWAYS + (spec.size === "large" ? "" : `,${HIDE_WORDS}`);
  return createPortal(
    <div
      ref={box}
      aria-hidden="true"
      className="wf-stage"
      style={{ position: "fixed", left: -10000, top: 0, width: w, height: h, pointerEvents: "none", overflow: "hidden", zIndex: -1 }}
    >
      <style>{`.wf-hide :is(${hide}){display:none!important}`}</style>
      <div className="dc-today lf-desk-window wf-hide" data-view="box" style={{ width: w, height: h, position: "relative", overflow: "hidden" }}>
        <div className="lf-desk-body" style={{ width: w, height: h }}>
          <DayClock
            key={`${spec.size}-${spec.face}`}
            data={spec.data}
            mode="full"
            companion={spec.companion}
            bleed
            panel
            onControls={(c) => (ctl.current = c)}
            onUi={(u) => (ui.current = u)}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
