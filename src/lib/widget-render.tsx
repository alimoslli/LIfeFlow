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
import { ClockBox } from "@/components/widget/clock-box";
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

/** A picture the page could not draw itself, for the phone's own code to take of /widget-frame (the native fallback). */
export type NativeFrame = { name: string; path: string; width: number; height: number; scale: number };
export type RenderedSet = { manifest: FramesManifest; files: { name: string; base64: string }[]; native: NativeFrame[] };

/** How many moments the phone draws for each size and face when the web view cannot (each is a page load). */
export const NATIVE_MOMENTS = 8;
export type RenderDay = DayLike & { skyling: { key: string } };

const KEEP = /(^|[\s,{])(:root|html|body|\*)|dc-|lf-desk|wf-hide|@keyframes|lf-px/;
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

/** `companion` is the person's own choice ("sky" = whoever is up), so each picture shows the skyling of ITS moment, as Today does. */
export function WidgetFrameStage({ companion }: { companion?: string | null }) {
  const choice = useRef(companion);
  useEffect(() => {
    choice.current = companion;
  }, [companion]);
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
      let blocked = false; // the web view refused to give a picture back (a tainted canvas): the phone draws them instead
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
            setSpec({ size, face, data: today, companion: choice.current ?? day.skyling.key });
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
              if (!png) {
                blocked = true;
                full = true;
                break;
              }
              if (!add(name, png)) {
                full = true;
                continue;
              }
              frames.push({ face, size, at: frameInstant(day, minute), name });
            }
          }
        }
      }
      setSpec(null);
      if (!frames.length && blocked) {
        // the same frame list, drawn by the phone from /widget-frame (the same clock, the same box)
        const native: NativeFrame[] = [];
        for (const minute of minutes.slice(0, NATIVE_MOMENTS)) {
          for (const size of SIZES) {
            for (const face of FACES) {
              const at = frameInstant(day, minute);
              const name = frameName(size, face, minute);
              frames.push({ face, size, at, name });
              native.push({
                name,
                path: `/widget-frame?face=${face}&size=${size}&at=${encodeURIComponent(at)}`,
                width: FRAME_POINTS[size].w,
                height: FRAME_POINTS[size].h,
                scale: FRAME_SCALE,
              });
            }
          }
        }
        return { manifest: { v: 1, asOf: day.asOf, frames, icons }, files, native };
      }
      if (!frames.length) return null;
      return { manifest: { v: 1, asOf: day.asOf, frames, icons }, files, native: [] };
    };
    return () => {
      runner = null;
    };
  }, []);

  if (!spec) return null;
  const k = FRAME_LAYOUT[spec.size];
  return createPortal(
    <div
      ref={box}
      aria-hidden="true"
      className="wf-stage"
      style={{
        position: "fixed",
        left: 0,
        opacity: 0, // on screen (the clock measures its place and hides what is outside the window) but not seen
        top: 0,
        width: FRAME_POINTS[spec.size].w * k,
        height: FRAME_POINTS[spec.size].h * k,
        pointerEvents: "none",
        overflow: "hidden",
        zIndex: -1,
      }}
    >
      <ClockBox
        key={`${spec.size}-${spec.face}`}
        size={spec.size}
        data={spec.data}
        companion={spec.companion}
        onControls={(c) => (ctl.current = c)}
        onUi={(u) => (ui.current = u)}
      />
    </div>,
    document.body,
  );
}
