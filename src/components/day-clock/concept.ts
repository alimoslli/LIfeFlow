/**
 * DESIGN CONCEPTS ONLY (2026-12-08, never merged): variants of the line, how things attach to it and the sky, chosen by
 * query parameters (?line=sun|trail|pixel|beads, ?attach=pins|on|lantern, ?skyv=painted|pixel|glass). With none of
 * them the app draws exactly what it draws today. Geometry, scale, icons and skylings are untouched; only looks change.
 */
import type { ClockItem } from "@/lib/day-clock";
import { css, mix, type RGB } from "@/lib/sky";

export type LineV = "cur" | "sun" | "trail" | "pixel" | "beads";
export type AttachV = "cur" | "pins" | "on" | "lantern";
export type SkyV = "cur" | "painted" | "pixel" | "glass";
export type Concept = { line: LineV; attach: AttachV; sky: SkyV; lv: "a" | "b"; lw: "2" | "1.5" | "1"; frame: "cur" | "fixed"; extra: "none" | "rewards" | "speech"; tile: "box" | "none" };

let C: Concept | null = null;
export function concept(): Concept {
  // one look (owner, 2026-12-09): the pixel line, stops standing on it, the pixel sky, one frame for the wheel and the
  // full-size line, and the skyling's message over it
  return (C ??= { line: "pixel", attach: "lantern", sky: "pixel", lv: "b", lw: "1.5", frame: "fixed", extra: "speech", tile: "none" });
}

const NS = "http://www.w3.org/2000/svg";
const DAY = 1440;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mod = (m: number) => ((m % DAY) + DAY) % DAY;
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const WHITE: RGB = [255, 255, 255];
const INK = "#1f2a44";
const DEEP = hex("#06101f");
function el(tag: string, a: Record<string, string | number>, parent: Element) {
  const e = document.createElementNS(NS, tag);
  for (const k in a) e.setAttribute(k, String(a[k]));
  parent.appendChild(e);
  return e;
}
const poly = (pts: number[][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
function path(parent: Element, pts: number[][], stroke: string, width: number, more: Record<string, string | number> = {}) {
  return el("path", { d: poly(pts), fill: "none", stroke, "stroke-width": width.toFixed(2), "stroke-linecap": "round", "stroke-linejoin": "round", ...more }, parent);
}

/* ---------- the light of each hour (L1 "Sun path") ---------- */
const LIGHT: [number, "rise" | "set" | "noon", string][] = [
  [-95, "rise", "#a7b6ea"], // night: silver indigo
  [-40, "rise", "#f39ab6"], // dawn rose
  [8, "rise", "#ffa46e"], // sunrise peach
  [95, "rise", "#ffc955"], // morning
  [0, "noon", "#ffd43d"], // noon gold
  [-70, "set", "#ffbb38"], // golden hour
  [-6, "set", "#ff8638"], // sunset orange
  [28, "set", "#f2708a"], // after sunset rose
  [85, "set", "#a7b6ea"], // night
];
export function hourLight(t: number, rise: number, set: number): RGB {
  const m = mod(t);
  const noon = (rise + set) / 2;
  const keys = LIGHT.map(([d, f, c]) => [(f === "rise" ? rise : f === "set" ? set : noon) + d, hex(c)] as const).sort((a, b) => a[0] - b[0]);
  const ext = [[keys[keys.length - 1][0] - DAY, keys[keys.length - 1][1]] as const, ...keys, [keys[0][0] + DAY, keys[0][1]] as const];
  for (let i = 1; i < ext.length; i++)
    if (m <= ext[i][0]) {
      const [a, b] = [ext[i - 1], ext[i]];
      return mix(a[1], b[1], clamp((m - a[0]) / (b[0] - a[0] || 1), 0, 1));
    }
  return keys[0][1];
}

/** The pieces of a sampled line ([x, y, t]) between two moments, cut wherever a point is missing or out of view. */
export function runsOf(pts: number[][], from: number, to: number, keep: (p: number[]) => boolean) {
  const out: number[][][] = [[]];
  for (const q of pts) {
    if (!Number.isNaN(q[0]) && q[2] >= from && q[2] <= to && keep(q)) out[out.length - 1].push(q);
    else if (out[out.length - 1].length) out.push([]);
  }
  return out.filter((r) => r.length > 1);
}

let gid = 0;
/** A left-to-right gradient whose colour at each x is the colour of that x's moment. */
function xGrad(defs: Element, run: number[][], color: (t: number) => RGB, alpha: (t: number, x: number) => number = () => 1) {
  const id = `cg${gid++}`;
  const s = [...run].sort((a, b) => a[0] - b[0]);
  const [x0, x1] = [s[0][0], Math.max(s[s.length - 1][0], s[0][0] + 0.5)];
  const gr = el("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: x0.toFixed(1), x2: x1.toFixed(1), y1: 0, y2: 0 }, defs);
  let last = -Infinity;
  s.forEach((p, i) => {
    if (p[0] - last < 4 && i < s.length - 1) return;
    last = p[0];
    el("stop", { offset: ((p[0] - x0) / (x1 - x0)).toFixed(4), "stop-color": css(color(p[2])), "stop-opacity": clamp(alpha(p[2], p[0]), 0, 1).toFixed(3) }, gr);
  });
  return `url(#${id})`;
}
/** The point of a run at a moment (the run is in time order). */
function atT(run: number[][], t: number): [number, number] | null {
  for (let i = 1; i < run.length; i++)
    if (run[i][2] >= t && run[i - 1][2] <= t) {
      const u = (t - run[i - 1][2]) / (run[i][2] - run[i - 1][2] || 1);
      return [run[i - 1][0] + (run[i][0] - run[i - 1][0]) * u, run[i - 1][1] + (run[i][1] - run[i - 1][1]) * u];
    }
  return null;
}
/** The y (and moment) of a run at an x (the run goes left to right). */
function atX(run: number[][], x: number): [number, number] | null {
  for (let i = 1; i < run.length; i++) {
    const [a, b] = run[i - 1][0] <= run[i][0] ? [run[i - 1], run[i]] : [run[i], run[i - 1]];
    if (x >= a[0] && x <= b[0]) {
      const u = (x - a[0]) / (b[0] - a[0] || 1);
      return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    }
  }
  return null;
}

export type LineCtx = {
  now: number;
  rise: number;
  set: number;
  dark: (t: number) => number;
  keep: (p: number[]) => boolean;
  defs: Element;
  /** round 2: a calmer (a) or richer (b) strength */
  lv?: "a" | "b";
  /** how much of the line shows at a moment and a place (the ends dissolving in while it moves, the window's edges) */
  alpha?: (t: number, x: number) => number;
  /** where the 4 px grid starts (the open line's own grid, so the wheel's pixels land on the line's) */
  grid?: [number, number];
  /** the wheel's horizon: the ribbon is mirrored in the water under it */
  reflect?: { hy: number; op: number; depth: number };
};

/** The direction across a run at a moment (a unit normal pointing down the screen) and its point. */
function across(run: number[][], t: number): { p: [number, number]; n: [number, number] } | null {
  const p = atT(run, t);
  if (!p) return null;
  const a = atT(run, t - 3) ?? p;
  const b = atT(run, t + 3) ?? p;
  let [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dy) || 1;
  [dx, dy] = [dx / l, dy / l];
  let n: [number, number] = [-dy, dx];
  if (n[1] < 0) n = [-n[0], -n[1]];
  return { p, n };
}
/** Where now is on the line: the furthest point that still is now (the open line holds now while the skyling stands). */
function nowPoint(runs: number[][][], now: number): [number, number] | null {
  let best: [number, number] | null = null;
  for (const r of runs)
    for (const q of r) if (Math.abs(q[2] - now) < 0.75 && (!best || q[0] > best[0])) best = [q[0], q[1]];
  if (best) return best;
  for (const r of runs) {
    const p = atT(r, now);
    if (p) return p;
  }
  return null;
}
const daysOf = (r: number[][]) => [Math.floor(r[0][2] / DAY) - 1, Math.floor(r[r.length - 1][2] / DAY) + 1];

/** The line itself, in one of the concept looks; the same function draws the wheel's rim, the pour and the open line. */
export function drawLineV(parent: Element, pts: number[][], mode: LineV, c: LineCtx) {
  const NOW = c.now;
  const past = runsOf(pts, -Infinity, c.now, c.keep);
  const ahead = runsOf(pts, c.now, Infinity, c.keep);
  const all = runsOf(pts, -Infinity, Infinity, c.keep);
  const dk = c.dark;
  const A = c.alpha ?? (() => 1);
  const rich = c.lv === "b";
  if (mode === "sun") {
    // the sun's path: each hour in its own light, the lived part rich, the part ahead the same light, quieter; a soft glow
    // under it that the water mirrors, a highlight along its top, hour ticks, the sun rising and setting on it, and now
    const col = (t: number) => hourLight(t, c.rise, c.set);
    const G = (r: number[][], f: (t: number) => RGB, a: (t: number) => number = () => 1) => xGrad(c.defs, r, f, (t, x) => a(t) * A(t, x));
    const blur = (sd: number) => {
      const f = el("filter", { id: `cf${gid++}`, filterUnits: "userSpaceOnUse", x: -5000, y: -5000, width: 20000, height: 20000 }, c.defs);
      el("feGaussianBlur", { stdDeviation: sd }, f);
      return `url(#${f.id})`;
    };
    // the wheel's ribbon in the water: mirrored at the horizon, blurred, fading with depth
    const rf = c.reflect;
    if (rf && rf.op > 0.01) {
      const id = `cm${gid++}`;
      const m = el("mask", { id, maskUnits: "userSpaceOnUse", x: -5000, y: rf.hy, width: 20000, height: rf.depth }, c.defs);
      const lg = el("linearGradient", { id: `${id}g`, x1: 0, y1: 0, x2: 0, y2: 1 }, c.defs);
      el("stop", { offset: 0, "stop-color": "#fff", "stop-opacity": 1 }, lg);
      el("stop", { offset: 1, "stop-color": "#fff", "stop-opacity": 0 }, lg);
      el("rect", { x: -5000, y: rf.hy + 1, width: 20000, height: rf.depth, fill: `url(#${id}g)` }, m);
      const g = el("g", { mask: `url(#${id})`, opacity: rf.op.toFixed(3) }, parent);
      const flip = el("g", { transform: `matrix(1 0 0 -1 0 ${(2 * rf.hy).toFixed(1)})`, filter: blur(rich ? 2.2 : 1.6) }, g);
      for (const r of runsOf(pts, -Infinity, Infinity, (q) => c.keep(q) && q[1] <= rf.hy + 0.5)) path(flip, r, G(r, col), rich ? 9 : 7);
    }
    const glow = blur(rich ? 5 : 3.5);
    for (const r of all) path(parent, r, G(r, col, (t) => (t <= NOW ? (rich ? 0.6 : 0.4) : rich ? 0.22 : 0.14)), rich ? 20 : 13, { filter: glow });
    // a soft shadow under the ribbon, so it sits on the sky rather than being drawn on it
    for (const r of all) path(parent, r, G(r, () => DEEP, (t) => (t <= NOW ? 0.2 : 0.12)), 8.5, { transform: "translate(0 1.4)" });
    for (const r of ahead) {
      path(parent, r, G(r, col, () => (rich ? 0.5 : 0.42)), 6);
      path(parent, r, G(r, (t) => mix(col(t), WHITE, 0.6), () => 0.7), 1.4, { transform: "translate(0 -1.1)" });
    }
    for (const r of past) {
      path(parent, r, G(r, col), rich ? 7 : 6);
      if (rich) path(parent, r, G(r, (t) => mix(col(t), DEEP, 0.32), () => 0.6), 1.6, { transform: "translate(0 2.6)" });
      path(parent, r, G(r, (t) => mix(col(t), WHITE, 0.66), () => 0.92), rich ? 2 : 1.6, { transform: "translate(0 -1.3)" });
    }
    // hour ticks across the ribbon: every three hours (calm), every hour with the threes longer (rich)
    for (const r of all)
      for (let h = Math.ceil(r[0][2] / 60) * 60; h <= r[r.length - 1][2]; h += 60) {
        const big = mod(h) % 180 === 0;
        if (!big && !rich) continue;
        const q = across(r, h);
        if (!q) continue;
        const len = big ? 4.6 : 3;
        const op = (h <= NOW ? 0.7 : 0.5) * (big ? 1 : 0.6) * A(h, q.p[0]);
        if (op < 0.02) continue;
        el(
          "line",
          {
            x1: (q.p[0] - q.n[0] * len).toFixed(1),
            y1: (q.p[1] - q.n[1] * len).toFixed(1),
            x2: (q.p[0] + q.n[0] * len).toFixed(1),
            y2: (q.p[1] + q.n[1] * len).toFixed(1),
            stroke: h <= NOW ? css(mix(col(h), DEEP, 0.45)) : "#ffffff",
            "stroke-width": big ? 1.4 : 1,
            "stroke-linecap": "round",
            "stroke-opacity": op.toFixed(3),
          },
          parent,
        );
      }
    // the sun rises and sets on its own path: a half sun sitting on the ribbon at sunrise and sunset; the moon at midnight
    for (const r of all) {
      const [d0, d1] = daysOf(r);
      for (let d = d0; d <= d1; d++) {
        for (const t of [d * DAY + c.rise, d * DAY + c.set]) {
          const q = across(r, t);
          if (!q) continue;
          const a = A(t, q.p[0]);
          if (a < 0.02) continue;
          const [x, y] = q.p;
          const rr = rich ? 7 : 5.5;
          const sg = el("g", { opacity: a.toFixed(3) }, parent);
          const id = `cc${gid++}`;
          const cp = el("clipPath", { id }, c.defs);
          el("rect", { x: x - 20, y: y - 20, width: 40, height: 19.2 }, cp);
          if (rich)
            for (let i = 0; i < 7; i++) {
              const an = Math.PI * (0.08 + (0.84 * i) / 6);
              el(
                "line",
                {
                  x1: (x + Math.cos(an) * (rr + 2.5)).toFixed(1),
                  y1: (y - 1 - Math.sin(an) * (rr + 2.5)).toFixed(1),
                  x2: (x + Math.cos(an) * (rr + 5.5)).toFixed(1),
                  y2: (y - 1 - Math.sin(an) * (rr + 5.5)).toFixed(1),
                  stroke: "#ffd76a",
                  "stroke-width": 1.6,
                  "stroke-linecap": "round",
                },
                sg,
              );
            }
          el("circle", { cx: x.toFixed(1), cy: (y - 1).toFixed(1), r: rr, fill: "#fff1b8", stroke: "#ff9a3d", "stroke-width": 1.6, "clip-path": `url(#${id})` }, sg);
        }
        if (rich) {
          const t = d * DAY + c.set + (DAY - c.set + c.rise) / 2;
          const q = across(r, t);
          if (q && A(t, q.p[0]) > 0.02) {
            const [x, y] = [q.p[0], q.p[1] - 15];
            const sg = el("g", { opacity: (0.95 * A(t, q.p[0])).toFixed(3) }, parent);
            const id = `cm${gid++}`;
            const m = el("mask", { id, maskUnits: "userSpaceOnUse", x: x - 10, y: y - 10, width: 20, height: 20 }, c.defs);
            el("circle", { cx: x, cy: y, r: 5.5, fill: "#fff" }, m);
            el("circle", { cx: x + 2.8, cy: y - 2, r: 4.6, fill: "#000" }, m);
            el("circle", { cx: x, cy: y, r: 5.5, fill: "#f4f6ff", mask: `url(#${id})` }, sg);
          }
        }
      }
    }
    // now: a ring on the ribbon (under the skyling's feet) and a drop under it that shows past them
    // the open line holds now for a stretch (the skyling stands at its end), so the marker goes where the skyling is
    const nowP = nowPoint(all, NOW);
    const q = nowP && { p: nowP };
    if (q && A(NOW, q.p[0]) > 0.02) {
      const [x, y] = q.p;
      const g = el("g", { opacity: A(NOW, x).toFixed(3) }, parent);
      const c0 = col(NOW);
      if (rich) el("circle", { cx: x.toFixed(1), cy: (y + 14).toFixed(1), r: 11, fill: css(c0), opacity: 0.5, filter: glow }, g);
      el("line", { x1: x.toFixed(1), y1: (y + 4).toFixed(1), x2: x.toFixed(1), y2: (y + 9).toFixed(1), stroke: "#ffffff", "stroke-width": 1.6, "stroke-linecap": "round", opacity: 0.85 }, g);
      el("path", { d: `M${x.toFixed(1)} ${(y + 8).toFixed(1)}l4.6 6.2l-4.6 6.2l-4.6 -6.2z`, fill: css(c0), stroke: "#ffffff", "stroke-width": 1.8, "stroke-linejoin": "round" }, g);
      el("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 5.2, fill: css(c0), stroke: "#ffffff", "stroke-width": 2.2 }, g);
    }
    return;
  }
  if (mode === "trail") {
    // a crisp hairline for the whole day; behind now a soft glowing trail that fades with distance; a bright bead at now
    const hair = (t: number) => mix(WHITE, hex("#d8e4ff"), dk(t));
    for (const r of all) path(parent, r, "#0b1a33", 3.6, { "stroke-opacity": 0.12 });
    for (const r of all) path(parent, r, xGrad(c.defs, r, hair, (t) => 0.95 - 0.25 * dk(t)), 1.8);
    const warm = (t: number) => mix(hex("#ffe49a"), hex("#cfe0ff"), dk(t));
    const fade = (t: number) => Math.pow(clamp(1 - (c.now - t) / 330, 0, 1), 1.4);
    const f = el("filter", { id: `cf${gid++}`, filterUnits: "userSpaceOnUse", x: -5000, y: -5000, width: 20000, height: 20000 }, c.defs);
    el("feGaussianBlur", { stdDeviation: 3 }, f);
    for (const r of past) {
      path(parent, r, xGrad(c.defs, r, warm, (t) => fade(t)), 14, { filter: `url(#${f.id})` });
      path(parent, r, xGrad(c.defs, r, (t) => mix(warm(t), WHITE, 0.5), (t) => 0.45 + 0.55 * fade(t)), 3.2);
    }
    const r0 = past.find((r) => r[r.length - 1][2] >= c.now - 1) ?? ahead.find((r) => r[0][2] <= c.now + 1);
    const p = r0 && (atT(r0, c.now) ?? [r0[r0.length - 1][0], r0[r0.length - 1][1]]);
    if (p) {
      el("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 11, fill: css(warm(c.now)), opacity: 0.55, filter: `url(#${f.id})` }, parent);
      el("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 4.6, fill: "#ffffff", stroke: css(warm(c.now)), "stroke-width": 2 }, parent);
    }
    return;
  }
  if (mode === "pixel") {
    // the skylings' own pixels: the line rasterised on the 4 px grid column by column (so the same curve always lights the
    // same cells, nothing crawls while the wheel turns), a 2 px ink outline all round, a highlight on its top edge and a
    // shade under it, like the icons; the lived part in the hour's own light, the part ahead pale. Hour notches hang under
    // it, a pixel arrow points at now from under the skyling's feet, and (rich) a few sparkles trail behind now.
    const P = 4;
    const [gx, gy] = c.grid ?? [0, 0];
    type Cell = { x: number; y: number; t: number };
    const cells = new Map<string, Cell>();
    const put = (cx: number, cy: number, t: number) => {
      const key = `${cx},${cy}`;
      if (!cells.has(key)) cells.set(key, { x: cx, y: cy, t });
    };
    for (const r of all) {
      const s = [...r].sort((a, b) => a[0] - b[0] || a[2] - b[2]);
      for (let i = 1; i < s.length; i++) {
        const [a, b] = [s[i - 1], s[i]];
        const c0 = Math.floor((a[0] - gx) / P);
        const c1 = Math.floor((b[0] - gx) / P);
        for (let ci = c0; ci <= c1; ci++) {
          const xl = Math.max(a[0], gx + ci * P);
          const xr = Math.min(b[0], gx + ci * P + P);
          const yAt = (x: number) => (b[0] - a[0] < 1e-6 ? null : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]));
          const ys = b[0] - a[0] < 1e-6 ? [a[1], b[1]] : [yAt(xl) as number, yAt(xr) as number];
          const r0 = Math.floor((Math.min(...ys) - gy) / P);
          const r1 = Math.floor((Math.max(...ys) - gy) / P);
          const tm = b[0] - a[0] < 1e-6 ? (a[2] + b[2]) / 2 : a[2] + ((b[2] - a[2]) * ((xl + xr) / 2 - a[0])) / (b[0] - a[0]);
          for (let ri = r0; ri <= r1; ri++) put(ci, ri, tm);
        }
      }
    }
    // a cell dissolves (ordered dither) where the line is only partly there: the ends while it moves, the window's edges
    for (const [k, cl] of cells) {
      const a = A(cl.t, gx + cl.x * P + 2);
      if (a < 0.5) cells.delete(k);
    }
    // the lived part, a little thicker in the rich strength
    const LW = concept().lw;
    if (rich && LW === "2") for (const cl of [...cells.values()]) if (cl.t <= NOW) put(cl.x, cl.y + 1, cl.t);
    // 1.5 steps: the lived part gets a half-cell (2 px) row under it, still on whole pixels
    const halfRow = rich && LW === "1.5";
    const LV = 6;
    const lightOf = (t: number): RGB => {
      // the hour's light in a few steps (a pixel palette), never a smooth blend
      const q = Math.round(t / 40) * 40;
      const c0 = hourLight(q, c.rise, c.set);
      return c0.map((v) => Math.round(v / (256 / LV)) * (256 / LV)).map((v) => Math.min(255, v)) as RGB;
    };
    const d: Record<string, string> = {};
    const add = (k: string, x: number, y: number, w: number, h: number) => (d[k] = `${d[k] ?? ""}M${x} ${y}h${w}v${h}h${-w}z`);
    const fills = new Map<string, [string, number]>();
    for (const cl of cells.values()) {
      const lived = cl.t <= NOW;
      const nite = dk(cl.t) > 0.5;
      const [x, y] = [gx + cl.x * P, gy + cl.y * P];
      const below = cells.has(`${cl.x},${cl.y + 1}`);
      const hb = halfRow && lived && !below ? 2 : 0;
      add(nite ? "inkN" : "inkD", x - 2, y - 2, P + 4, P + 4 + hb);
      let base: RGB;
      let op = 1;
      if (lived) base = rich ? lightOf(cl.t) : nite ? hex("#f2c060") : hex("#ffb43c");
      else [base, op] = nite ? [hex("#b2c1e6"), 0.78] : [hex("#e6eef9"), 0.88];
      const bk = `b${css(base)}|${op}`;
      fills.set(bk, [css(base), op]);
      add(bk, x, y, P, P + hb);
      const hk = `h${css(mix(base, WHITE, 0.62))}|${op}`;
      fills.set(hk, [css(mix(base, WHITE, 0.62)), op]);
      if (!cells.has(`${cl.x},${cl.y - 1}`)) add(hk, x, y, P, 2);
      const sk = `s${css(mix(base, DEEP, 0.3))}|${op}`;
      fills.set(sk, [css(mix(base, DEEP, 0.3)), op]);
      // the shade under it, dithered in the rich strength (every other pixel)
      if (!below && (!rich || (cl.x + cl.y) % 2 === 0)) add(sk, x, y + 2 + hb, P, 2);
      else if (rich && !below) add(sk, x + 2, y + 2 + hb, 2, 2);
    }
    const g = el("g", { "shape-rendering": "crispEdges" }, parent);
    // outlines first, so neighbouring pixels share one outline
    if (d.inkD) el("path", { d: d.inkD, fill: INK, opacity: 0.88 }, g);
    if (d.inkN) el("path", { d: d.inkN, fill: "#0d1730", opacity: 0.8 }, g);
    for (const pre of ["b", "s", "h"]) for (const [k, [f, op]] of fills) if (k.startsWith(pre) && d[k]) el("path", { d: d[k], fill: f, opacity: op }, g);
    const cellAt = (t: number) => {
      for (const r of all) {
        const p = atT(r, t);
        if (p) return { cx: Math.floor((p[0] - gx) / P), cy: Math.floor((p[1] - gy) / P), x: p[0] };
      }
      return null;
    };
    // the lowest lit cell in a column (notches and the arrow hang under the line)
    const lowest = (cx: number, cy: number) => {
      let y = cy;
      while (cells.has(`${cx},${y + 1}`)) y++;
      return y;
    };
    // hour notches: a short ink tick under the line every hour (calm: every three hours), longer every three
    const ink = (t: number) => (dk(t) > 0.5 ? "#dfe8ff" : INK);
    for (const r of all)
      for (let h = Math.ceil(r[0][2] / 60) * 60; h <= r[r.length - 1][2]; h += 60) {
        const big = mod(h) % 180 === 0;
        if (!big && !rich) continue;
        const q = cellAt(h);
        if (!q || !cells.has(`${q.cx},${q.cy}`)) continue;
        const y = gy + (lowest(q.cx, q.cy) + 1) * P + 2;
        const x = gx + q.cx * P + 1;
        el("rect", { x, y, width: 2, height: big ? 6 : 2, fill: ink(h), opacity: (h <= NOW ? 0.85 : 0.6) * A(h, q.x) }, g);
      }
    // sunrise and sunset: a pixel half sun sitting on the line; the moon at midnight (rich)
    const HALF_SUN = ["..yyy..", ".yyyyy.", "yyyyyyy"];
    const MOON_PX = [".mm.", "mm..", "mm..", ".mm."];
    const art = (rows: string[], cx: number, cy: number, pal: Record<string, string>, op: number, s = 2) => {
      rows.forEach((row, j) =>
        [...row].forEach((ch, i) => {
          if (pal[ch]) el("rect", { x: cx + i * s, y: cy + j * s, width: s, height: s, fill: pal[ch], opacity: op }, g);
        }),
      );
    };
    for (const r of all) {
      const [d0, d1] = daysOf(r);
      for (let dd = d0; dd <= d1; dd++) {
        for (const t of [dd * DAY + c.rise, dd * DAY + c.set]) {
          const q = cellAt(t);
          if (!q) continue;
          const a = A(t, q.x);
          if (a < 0.05) continue;
          if (concept().frame === "fixed") continue;
          const [x, y] = [gx + q.cx * P - 6, gy + q.cy * P - 8];
          art(HALF_SUN.map((rw) => `.${rw}.`), x - 2, y - 2, { y: INK }, 0.8 * a, 2);
          art(HALF_SUN, x, y, { y: "#ffd84a" }, a, 2);
          el("rect", { x: x + 4, y: y, width: 2, height: 2, fill: "#fff6c8", opacity: a }, g);
        }
        if (rich && concept().frame !== "fixed") {
          const t = dd * DAY + c.set + (DAY - c.set + c.rise) / 2;
          const q = cellAt(t);
          if (q && A(t, q.x) > 0.05) art(MOON_PX, gx + q.cx * P - 4, gy + q.cy * P - 20, { m: "#eef3ff" }, A(t, q.x), 2);
        }
      }
    }
    // a few pixel sparkles behind now, fixed to their own moments (so they ride the line, never shimmer)
    const STEP = rich ? 10 : 20;
    const span = rich ? 130 : 90;
    for (let t = Math.floor(NOW / STEP) * STEP; t > NOW - span; t -= STEP) {
      const hsh = Math.abs(Math.sin(t * 12.9898) * 43758.5453) % 1;
      if (hsh < (rich ? 0.25 : 0.45)) continue;
      const q = cellAt(t);
      if (!q) continue;
      const fade = 1 - (NOW - t) / span;
      const a = fade * A(t, q.x);
      if (a < 0.08) continue;
      const side = hsh > 0.62 ? -1 : 1;
      const lift = 2 + Math.floor(hsh * 7) % 3;
      const x = gx + q.cx * P;
      const y = gy + (side < 0 ? q.cy - lift : lowest(q.cx, q.cy) + lift) * P;
      const sc = dk(t) > 0.5 ? "#fff6d6" : "#fffbe8";
      const big = hsh > 0.8;
      el("rect", { x, y, width: 2, height: 2, fill: sc, opacity: a }, g);
      if (big)
        for (const [dx, dy] of [
          [-2, 0],
          [2, 0],
          [0, -2],
          [0, 2],
        ])
          el("rect", { x: x + dx, y: y + dy, width: 2, height: 2, fill: "#ffd84a", opacity: a * 0.8 }, g);
    }
    // now: a pixel arrow under the line, pointing up at the skyling's feet
    const np = nowPoint(all, NOW);
    const qn = np && { cx: Math.floor((np[0] - gx) / P), cy: Math.floor((np[1] - gy) / P), x: np[0] };
    if (qn) {
      const a = A(NOW, qn.x);
      const x = gx + qn.cx * P + 2;
      const y = gy + (lowest(qn.cx, qn.cy) + 1) * P + 4;
      const rows: [number, number][] = [
        [0, 1],
        [2, 3],
        [4, 5],
      ];
      for (const [i, hw] of rows) el("rect", { x: x - hw - 2, y: y + i - 2, width: hw * 2 + 4, height: 6, fill: INK, opacity: a }, g);
      for (const [i, hw] of rows) el("rect", { x: x - hw, y: y + i, width: hw * 2, height: 2, fill: i === 0 ? "#ffffff" : "#ffd84a", opacity: a }, g);
      el("rect", { x: x - 1, y: y + 6, width: 2, height: 4, fill: INK, opacity: a }, g);
    }
    return;
  }
  if (mode === "beads") {
    // a clean line that reads as hours: a bead every hour, a bigger one every three; lived ones filled, coming ones hollow
    const lived = (t: number) => mix(hex("#ffcf6b"), hex("#ffe6ad"), dk(t));
    for (const r of ahead) path(parent, r, xGrad(c.defs, r, (t) => mix(WHITE, hex("#d6e2ff"), dk(t)), (t) => 0.8 - 0.2 * dk(t)), 2.2);
    for (const r of past) path(parent, r, xGrad(c.defs, r, lived), 3.4);
    for (const r of all) {
      for (let h = Math.ceil(r[0][2] / 60) * 60; h <= r[r.length - 1][2]; h += 60) {
        const p = atT(r, h);
        if (!p) continue;
        const big = mod(h) % 180 === 0;
        const rad = big ? 4.6 : 2.7;
        if (h <= c.now) el("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: rad, fill: css(lived(h)), stroke: "#ffffff", "stroke-width": big ? 1.6 : 1.1 }, parent);
        else {
          el("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: rad, fill: "#0b1a36", "fill-opacity": 0.3 }, parent);
          el("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: rad, fill: "none", stroke: "#ffffff", "stroke-width": big ? 1.8 : 1.4, "stroke-opacity": 0.95 - 0.15 * dk(h) }, parent);
        }
      }
    }
  }
}

/* ---------- how things attach ---------- */
export const isDeadline = (it: Pick<ClockItem, "cat" | "origin">) => it.cat === "due" || it.origin === "assignment";
export const isSpan = (it: Pick<ClockItem, "end" | "allDay" | "someday">) => it.end != null && !it.allDay && !it.someday;
/** Where a thing's icon sits from its point on the open line (px; up is negative). day-clock.css follows it through --lift. */
export function iconLift(mode: AttachV, it: Pick<ClockItem, "cat" | "origin">): number {
  if (mode === "pins") return -27;
  if (mode === "on") return isDeadline(it) ? -27 : 0;
  if (mode === "lantern") return concept().tile === "none" ? -18 : isDeadline(it) ? -33 : 33;
  return 0;
}
/** The moment a thing hangs from: a block's middle when blocks are the line itself. */
export const anchorOf = (mode: AttachV, it: Pick<ClockItem, "start" | "end" | "allDay" | "someday">) =>
  mode === "on" && isSpan(it) ? (it.start + (it.end as number)) / 2 : it.start;

/** The 4 px cells a sampled curve lights, column by column (the same curve always lights the same cells). */
function raster(runs: number[][][], gx: number, gy: number, P = 4) {
  const cells = new Map<string, { x: number; y: number; t: number }>();
  for (const r of runs) {
    const s = [...r].sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    for (let i = 1; i < s.length; i++) {
      const [a, b] = [s[i - 1], s[i]];
      const flat = b[0] - a[0] < 1e-6;
      for (let ci = Math.floor((a[0] - gx) / P); ci <= Math.floor((b[0] - gx) / P); ci++) {
        const xl = Math.max(a[0], gx + ci * P);
        const xr = Math.min(b[0], gx + ci * P + P);
        const yAt = (x: number) => a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
        const ys = flat ? [a[1], b[1]] : [yAt(xl), yAt(xr)];
        const tm = flat ? (a[2] + b[2]) / 2 : a[2] + ((b[2] - a[2]) * ((xl + xr) / 2 - a[0])) / (b[0] - a[0]);
        for (let ri = Math.floor((Math.min(...ys) - gy) / P); ri <= Math.floor((Math.max(...ys) - gy) / P); ri++) {
          const key = `${ci},${ri}`;
          if (!cells.has(key)) cells.set(key, { x: ci, y: ri, t: tm });
        }
      }
    }
  }
  return cells;
}

/** The spans of timed things along the line. */
export function drawSpansV(
  parent: Element,
  pts: number[][],
  items: ClockItem[],
  now: number,
  mode: AttachV,
  keep: (p: number[]) => boolean,
  color: (it: ClockItem) => string,
  o: { lv?: "a" | "b"; alpha?: (t: number, x: number) => number; defs?: Element; pixel?: [number, number] } = {},
) {
  const A = o.alpha ?? (() => 1);
  const rich = o.lv === "b";
  const bare = concept().tile === "none" && !!o.pixel;
  for (const it of items) {
    if (!isSpan(it)) continue;
    const op = (it.end as number) <= now ? 0.55 : 0.95;
    const runs = runsOf(pts, it.start, it.end as number, keep);
    if (o.pixel) {
      // the pixel line: the span's own cells in its colour, with a lighter top pixel row
      const [gx, gy] = o.pixel;
      const cells = raster(runs, gx, gy);
      const g = el("g", { "shape-rendering": "crispEdges" }, parent);
      let d = "";
      let hi = "";
      for (const c of cells.values()) {
        const a = A(c.t, gx + c.x * 4 + 2);
        if (a < 0.5) continue;
        d += `M${gx + c.x * 4} ${gy + c.y * 4}h4v4h-4z`;
        if (!cells.has(`${c.x},${c.y - 1}`)) hi += `M${gx + c.x * 4} ${gy + c.y * 4}h4v2h-4z`;
        if (rich && !cells.has(`${c.x},${c.y + 1}`)) d += `M${gx + c.x * 4} ${gy + c.y * 4 + 4}h4v2h-4z`;
      }
      if (bare) {
        // the line stays the same thin line; a tiny pixel notch marks where each thing starts and ends
        const kept = [...cells.values()].filter((c) => A(c.t, gx + c.x * 4 + 2) >= 0.5);
        if (!kept.length) continue;
        const xs = kept.map((c) => c.x);
        const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
        const notch = (x: number) => {
          const ys = kept.filter((c) => c.x === x).map((c) => c.y);
          return `M${gx + x * 4 + 1} ${gy + Math.min(...ys) * 4 - 3}h2v${(Math.max(...ys) - Math.min(...ys)) * 4 + 10}h-2z`;
        };
        el("path", { d: notch(x0) + notch(x1), fill: INK, opacity: op }, g);
        continue;
      }
      if (d) el("path", { d, fill: color(it), opacity: op }, g);
      if (hi) el("path", { d: hi, fill: "#ffffff", opacity: 0.55 * op }, g);
      continue;
    }
    for (const r of runs) {
      const paint = (c: string, a: number) => (o.defs ? xGrad(o.defs, r, () => hex(c), (t, x) => a * A(t, x)) : c);
      const so = o.defs ? 1 : op;
      if (mode === "on") {
        path(parent, r, paint("#0b1426", 0.18 * op), 14, { "stroke-opacity": o.defs ? 1 : 0.18 * op });
        path(parent, r, paint(color(it), op), 11, { "stroke-opacity": so });
        path(parent, r, paint("#ffffff", 0.5 * op), 2.6, { "stroke-opacity": o.defs ? 1 : 0.5 * op, transform: "translate(0 -2)" });
      } else if (mode === "pins") {
        // a band of its colour inside the ribbon, a soft halo of it (rich), and a fine light edge on top
        if (rich) path(parent, r, paint(color(it), 0.3 * op), 13, { "stroke-opacity": o.defs ? 1 : 0.3 * op });
        path(parent, r, paint(color(it), op), rich ? 5 : 6, { "stroke-opacity": so });
        path(parent, r, paint("#ffffff", 0.7 * op), 1.2, { "stroke-opacity": o.defs ? 1 : 0.7 * op, transform: "translate(0 -1.2)" });
      } else path(parent, r, paint(color(it), op), 5, { "stroke-opacity": so });
    }
  }
}

/** A small rounded pixel tile (stepped corners), the lantern's lamp: a cap on top, a coloured sill and a little shadow. */
export function pixelTile(parent: Element, cx: number, cy: number, s: number, night: boolean, edge?: string) {
  const [l, t] = [Math.round(cx - s / 2), Math.round(cy - s / 2)];
  const [r, b] = [l + Math.round(s), t + Math.round(s)];
  const shape = (dx: number, dy: number) =>
    `M${l + 4 + dx} ${t + dy}H${r - 4 + dx}V${t + 2 + dy}H${r - 2 + dx}V${t + 4 + dy}H${r + dx}V${b - 4 + dy}H${r - 2 + dx}V${b - 2 + dy}H${r - 4 + dx}V${b + dy}H${l + 4 + dx}V${b - 2 + dy}H${l + 2 + dx}V${b - 4 + dy}H${l + dx}V${t + 4 + dy}H${l + 2 + dx}V${t + 2 + dy}H${l + 4 + dx}Z`;
  el("path", { d: shape(2, 4), fill: "#06101f", opacity: night ? 0.35 : 0.18, "shape-rendering": "crispEdges" }, parent);
  el("path", { d: shape(0, 0), fill: night ? "#22375c" : "#fffaf0", stroke: night ? "#0d1730" : INK, "stroke-width": 2, "shape-rendering": "crispEdges", "paint-order": "stroke" }, parent);
  el("rect", { x: l + 2, y: t + 2, width: 2, height: 2, fill: "#ffffff", opacity: night ? 0.35 : 0.9, "shape-rendering": "crispEdges" }, parent);
  el("rect", { x: Math.round(cx) - 4, y: t - 4, width: 8, height: 3, fill: night ? "#0d1730" : INK, "shape-rendering": "crispEdges" }, parent);
  if (edge) el("rect", { x: l + 4, y: b - 5, width: r - l - 8, height: 2, fill: edge, "shape-rendering": "crispEdges" }, parent);
}

/* ---------- the sky ---------- */
const bell = (d: number, w: number) => Math.exp(-((d / w) * (d / w)));
/** How strong the warm light on the horizon is (sunrise and sunset), and its colour. */
export function horizonGlow(t: number, rise: number, set: number): { g: number; c: RGB } {
  const m = mod(t);
  const a = bell(m - rise + 10, 70);
  const b = bell(m - set - 8, 75);
  return a > b ? { g: a, c: hex("#ffa06a") } : { g: b, c: mix(hex("#ff7f3e"), hex("#f0607a"), clamp((m - set) / 60, 0, 1)) };
}
/** The calm glass palette: the sky's own colours, softened toward a pale light (or a soft night). */
export function glassCols(top: RGB, mid: RGB, bot: RGB, dk: number): [RGB, RGB, RGB] {
  const day: [RGB, RGB, RGB] = [mix(top, hex("#dbe8f6"), 0.42), mix(mid, hex("#edf3fb"), 0.42), mix(bot, WHITE, 0.3)];
  const nite: [RGB, RGB, RGB] = [mix(top, hex("#30497a"), 0.35), mix(mid, hex("#3d5689"), 0.35), mix(bot, hex("#5d77ab"), 0.3)];
  return [0, 1, 2].map((i) => mix(day[i], nite[i], dk)) as [RGB, RGB, RGB];
}
/** The painted sky's richer stops: top, upper, middle, low and the horizon (with its warm glow). */
export function paintedCols(top: RGB, mid: RGB, bot: RGB, glow: { g: number; c: RGB }): RGB[] {
  const hor = mix(bot, glow.c, 0.55 * glow.g);
  return [mix(top, DEEP, 0.08), mix(top, mid, 0.4), mid, mix(mid, hor, 0.55), hor];
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bay = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];
const hash = (a: number, b: number) => {
  let h = Math.imul(a * 374761393 + b * 668265263, 1274126177);
  h ^= h >>> 13;
  return ((Math.imul(h, 1103515245) >>> 0) % 10000) / 10000;
};
export type PixCol = { top: RGB; mid: RGB; bot: RGB; dk: number; glow: number; glowC: RGB };
const grad3 = (a: RGB, b: RGB, c: RGB, u: number) => (u < 0.55 ? mix(a, b, u / 0.55) : mix(b, c, (u - 0.55) / 0.45));
const CLOUD = ["...wwww.......", "..wwwwww.www..", ".wwwwwwwwwwww.", "wwwwwwwwwwwwww", ".ssssssssssss."];
const MOON = ["..mmm.", ".mmm..", "mmm...", "mmm...", "mmm...", ".mmm..", "..mmm."];
const SUN = ["..yyy..", ".yyyyy.", "yyyyyyy", "yyyyyyy", "yyyyyyy", ".yyyyy.", "..yyy.."];

/**
 * The pixel sky (S2) at one pixel a cell: banded, dithered gradients; a stepped glow on the horizon; pixel clouds by day,
 * pixel stars and a moon at night; the water as the sky upside down with a few ripple rows.
 */
export function pixelSky(cols: number, rows: number, horRow: number, column: (x: number) => PixCol, marks: { sun: number[][]; moon: number[][]; clouds: number[][] }) {
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(cols));
  cv.height = Math.max(1, Math.round(rows));
  const ctx = cv.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(cv.width, cv.height);
  const put = (x: number, y: number, c: RGB, a = 1) => {
    if (x < 0 || y < 0 || x >= cv.width || y >= cv.height) return;
    const i = (y * cv.width + x) * 4;
    for (let k = 0; k < 3; k++) img.data[i + k] = img.data[i + k] * (1 - a) + c[k] * a;
    img.data[i + 3] = 255;
  };
  const N = 9;
  for (let x = 0; x < cv.width; x++) {
    const c = column(x);
    const wt = mix(c.bot, DEEP, 0.16);
    const wm = mix(c.mid, DEEP, 0.32);
    const wb = mix(c.top, DEEP, 0.46);
    for (let y = 0; y < cv.height; y++) {
      const sky = y < horRow;
      const u = sky ? y / Math.max(1, horRow) : (y - horRow) / Math.max(1, cv.height - horRow);
      const v = u * (N - 1);
      const band = Math.min(N - 1, Math.floor(v) + (v - Math.floor(v) > bay(x, y) ? 1 : 0)) / (N - 1);
      let col = sky ? grad3(c.top, c.mid, c.bot, band) : grad3(wt, wm, wb, band);
      if (c.glow > 0.02) {
        const reach = sky ? clamp(1 - (horRow - y) / (horRow * 0.5), 0, 1) : clamp(1 - (y - horRow) / ((cv.height - horRow) * 0.7), 0, 1);
        const lv = Math.floor(c.glow * reach * 3 + bay(x + 1, y) * 0.9) / 3;
        col = mix(col, c.glowC, lv * (sky ? 0.7 : 0.4));
      }
      if (!sky && [2, 5, 9, 14, 20, 27].includes(y - horRow) && hash(Math.floor(x / 5), y) < 0.38) col = mix(col, WHITE, 0.14);
      if (y === horRow) col = mix(col, WHITE, 0.4);
      put(x, y, col);
      if (sky && y < horRow - 2 && c.dk > 0.4) {
        const h = hash(x, y);
        if (h < 0.006) put(x, y, WHITE, c.dk);
        else if (h < 0.0075 && x > 1 && y > 1) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + dx, y + dy, WHITE, c.dk * (dx || dy ? 0.6 : 1));
      }
    }
  }
  const art = (rowsA: string[], x0: number, y0: number, pal: Record<string, RGB>, a: number) =>
    rowsA.forEach((row, j) => [...row].forEach((ch, i) => pal[ch] && put(Math.round(x0) + i, Math.round(y0) + j, pal[ch], a)));
  for (const [x, y, a] of marks.clouds) art(CLOUD, x - 7, y - 2, { w: hex("#ffffff"), s: hex("#d9e6f5") }, a);
  for (const [x, y, a] of marks.sun) {
    art(["..ooo..", ".ooooo.", "ooooooo", "ooooooo", "ooooooo", ".ooooo.", "..ooo.."].map((r) => `.${r}.`), x - 4.5, y - 3.5, { o: hex("#ffe08a") }, 0.45 * a);
    art(SUN, x - 3.5, y - 3.5, { y: hex("#fff4c8") }, a);
  }
  for (const [x, y, a] of marks.moon) art(MOON, x - 3, y - 3.5, { m: hex("#eef3ff") }, a);
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL();
}

/* ---------- the open line's ends: it fades out at the window's sides instead of being cut by the frame ---------- */
const EDGE_FADE = 18;
/** A mask for the open line's group, in the strip's own coordinates; `stripEdge` keeps it on the window as it scrolls. */
export function edgeMask(defs: Element, line: Element, w: number, h: number) {
  const gr = el("linearGradient", { id: "dc-edge-g", gradientUnits: "userSpaceOnUse", x1: 0, x2: w, y1: 0, y2: 0 }, defs);
  for (const o of [0, 0.05, 0.95, 1]) el("stop", { offset: o, "stop-color": "#fff", "stop-opacity": o === 0 || o === 1 ? 0 : 1 }, gr);
  const m = el("mask", { id: "dc-edge-m", maskUnits: "userSpaceOnUse", x: -50, y: -50, width: w + 100, height: h + 100 }, defs);
  el("rect", { x: -50, y: -50, width: w + 100, height: h + 100, fill: "url(#dc-edge-g)" }, m);
  line.setAttribute("mask", "url(#dc-edge-m)");
}
/** The window is from..from+vw in the strip's coordinates. */
export function stripEdge(svg: Element, from: number, vw: number) {
  const gr = svg.querySelector("#dc-edge-g");
  if (!gr) return;
  gr.setAttribute("x1", from.toFixed(1));
  gr.setAttribute("x2", (from + vw).toFixed(1));
  const f = clamp(EDGE_FADE / Math.max(1, vw), 0, 0.3);
  const st = gr.querySelectorAll("stop");
  if (st.length === 4) {
    st[1].setAttribute("offset", f.toFixed(4));
    st[2].setAttribute("offset", (1 - f).toFixed(4));
  }
}

/* ---------- round 3 (a): what their stars and suns really earned, small in the sky's background ---------- */
