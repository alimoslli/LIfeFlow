// HQ v6, "Room first", phone first. The team talks like people in a real group chat (../VOICE.md).
// Run from the repo root: npx tsx docs/design/2026-11-29-headquarters-platform/v6/build.mts
// Pixel icons, the cloud tile and the sky colours come straight from the app's code. People show by title with a
// pixel department icon; the owner is his own photo; names only on Team, as calm initials. All data is made up.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COLOR, MONO, PIXEL_PALETTE, SOFT } from "../../../../src/components/pixel/art";
import { COMPANIONS } from "../../../../src/lib/companions";
import { pixels } from "../../../../src/components/day-clock/companion";
import { CLOUD_PALETTES, CLOUD_TEXT } from "../../../../src/components/skylings/cloud-tile";

const OUT = dirname(fileURLToPath(import.meta.url));
const FONTS = "../fonts";
const PEOPLE = "../v5/people";
const INK = "#262320";

// ---------------------------------------------------------------- pixel icons
// No green anywhere (owner): the art's greens and teals are drawn in the app's violet and blue instead.
const NO_GREEN: Record<string, string> = { g: "v", G: "V", e: "V", E: "V", m: "b", M: "B" };
type Rows = readonly string[];
function rowsSvg(layers: { rows: Rows; mono?: boolean }[], px: number, cls = "", style = "") {
  let d = "";
  for (const { rows, mono } of layers)
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        let ch = row[x];
        if (ch === ".") continue;
        ch = NO_GREEN[ch] ?? ch;
        const fill = mono ? "currentColor" : ch === "k" ? INK : (PIXEL_PALETTE[ch] ?? "currentColor");
        d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`;
      }
    });
  return `<svg class="px ${cls}" style="${style}" width="${px}" height="${px}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}
/** New 16 x 16 icons in the app's style (ink outline, base, shade, highlight), as in v5. */
function drawIcon(layers: ((set: (x: number, y: number, c: string) => void) => void)[]): string[] {
  const g: string[][] = Array.from({ length: 16 }, () => Array(16).fill("."));
  for (const layer of layers) {
    const own: string[][] = Array.from({ length: 16 }, () => Array(16).fill("."));
    layer((x, y, c) => {
      if (x >= 0 && y >= 0 && x < 16 && y < 16) own[y][x] = c;
    });
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        if (own[y][x] === "." && [own[y]?.[x - 1], own[y]?.[x + 1], own[y - 1]?.[x], own[y + 1]?.[x]].some((c) => c && c !== "." && c !== "k")) g[y][x] = "k";
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (own[y][x] !== ".") g[y][x] = own[y][x];
  }
  return g.map((r) => r.join(""));
}
const NEW: Record<string, string[]> = {
  code: drawIcon([
    (s) => {
      for (let y = 2; y <= 10; y++) for (let x = 1; x <= 14; x++) s(x, y, x === 14 || y === 10 ? "S" : "s");
      for (let y = 3; y <= 9; y++) for (let x = 2; x <= 13; x++) s(x, y, "n");
      s(1, 2, "w");
      s(2, 2, "w");
      for (const [x, y] of [
        [5, 4],
        [4, 5],
        [3, 6],
        [4, 7],
        [5, 8],
        [10, 4],
        [11, 5],
        [12, 6],
        [11, 7],
        [10, 8],
      ])
        s(x, y, "b");
      for (const [x, y] of [
        [8, 4],
        [8, 5],
        [7, 6],
        [7, 7],
        [6, 8],
      ])
        s(x, y, "y");
      s(7, 11, "S");
      s(8, 11, "S");
      for (let x = 5; x <= 10; x++) s(x, 12, x >= 9 ? "S" : "s");
    },
  ]),
  chip: drawIcon([
    (s) => {
      for (const p of [5, 8, 10]) {
        (s(p, 1, "k"), s(p, 2, "k"), s(p, 13, "k"), s(p, 14, "k"), s(1, p, "k"), s(2, p, "k"), s(13, p, "k"), s(14, p, "k"));
      }
      for (let y = 3; y <= 12; y++) for (let x = 3; x <= 12; x++) s(x, y, x === 12 || y === 12 ? "V" : "v");
      s(4, 4, "w");
      s(5, 4, "w");
      s(4, 5, "w");
      for (let y = 6; y <= 9; y++) for (let x = 6; x <= 9; x++) s(x, y, x === 9 || y === 9 ? "Y" : "y");
      s(6, 6, "c");
    },
  ]),
  megaphone: drawIcon([
    (s) => {
      for (let x = 3; x <= 12; x++) {
        const h = 1.6 + (x - 3) * 0.55;
        for (let y = Math.round(7.5 - h); y <= Math.round(7.5 + h); y++) s(x, y, x === 12 ? "c" : y >= Math.round(7.5 + h) - 1 ? "O" : "o");
      }
      for (let y = 6; y <= 9; y++) s(2, y, "n");
      s(5, 6, "c");
      s(6, 5, "c");
    },
    (s) => {
      for (let y = 10; y <= 13; y++) for (let x = 5; x <= 6; x++) s(x, y, x === 6 ? "N" : "n");
    },
  ]),
  // the team, as an org chart (no pixel people): one node on top, a line, three nodes under it
  team: drawIcon([
    (s) => {
      for (let y = 1; y <= 4; y++) for (let x = 6; x <= 9; x++) s(x, y, x === 9 || y === 4 ? "Y" : "y");
      s(6, 1, "c");
      for (const [x0, base, shade] of [
        [1, "b", "B"],
        [6, "v", "V"],
        [11, "r", "R"],
      ] as [number, string, string][])
        for (let y = 10; y <= 13; y++) for (let x = x0; x <= x0 + 3; x++) s(x, y, x === x0 + 3 || y === 13 ? shade : base);
      s(1, 10, "w");
      s(6, 10, "w");
      s(11, 10, "w");
    },
    (s) => {
      for (const y of [6, 7]) (s(7, y, "k"), s(8, y, "k"));
      for (let x = 2; x <= 13; x++) s(x, 7, "k");
      for (const x of [2, 3, 7, 8, 12, 13]) s(x, 8, "k");
    },
  ]),
  feedback: drawIcon([
    (s) => {
      for (let y = 2; y <= 10; y++)
        for (let x = 1; x <= 14; x++) if (!((y === 2 || y === 10) && (x === 1 || x === 14))) s(x, y, x === 14 || y === 10 ? "R" : "r");
      s(4, 11, "r");
      s(5, 11, "R");
      s(4, 12, "R");
      s(2, 3, "p");
      s(3, 3, "p");
      for (const x of [5, 6, 9, 10]) s(x, 4, "w");
      for (let x = 4; x <= 11; x++) s(x, 5, "w");
      for (let x = 5; x <= 10; x++) s(x, 6, "w");
      for (let x = 6; x <= 9; x++) s(x, 7, "w");
      s(7, 8, "w");
      s(8, 8, "w");
    },
  ]),
};
/** Plain carets (mono, like the art's glyphs) for "open this" and "slide up". */
const CARET_DOWN = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "..xx........xx..",
  "..xxx......xxx..",
  "...xxx....xxx...",
  "....xxx..xxx....",
  ".....xxxxxx.....",
  "......xxxx......",
  ".......xx.......",
  "................",
  "................",
  "................",
  "................",
];
/** A speaker, to listen to one text message (VOICE.md 11b). Drawn small on the 16 grid and shown at 32 px, so every
 * pixel is a 2 x 2 block like the rest of the set (never a thin line that reads as a vector stroke). */
const SPEAKER = (() => {
  const g = Array.from({ length: 16 }, () => Array(16).fill("."));
  const on = (x: number, y: number) => (g[y][x] = "x");
  for (let y = 6; y <= 9; y++) for (let x = 3; x <= 5; x++) on(x, y); // the box
  for (let y = 5; y <= 10; y++) on(6, y); // the cone
  for (let y = 4; y <= 11; y++) on(7, y);
  for (const y of [6, 9]) on(9, y); // the near wave
  for (const y of [7, 8]) on(10, y);
  for (const y of [4, 11]) on(11, y); // the far wave
  for (const y of [5, 10]) on(12, y);
  for (let y = 6; y <= 9; y++) on(13, y);
  return g.map((r) => r.join(""));
})();
const MONO_NEW: Record<string, string[]> = { caretDown: CARET_DOWN, caretUp: [...CARET_DOWN].reverse(), speaker: SPEAKER };
/** Small glyphs drawn on a coarse grid and shown at 2 or 3 screen px a cell, so the staircase always shows: at small
 * sizes the 16-grid glyphs land on one screen px a cell and read as smooth vector shapes (critics, round 3). */
const CHUNKY: Record<string, string[]> = {
  play: ["x.....", "xxx...", "xxxxx.", "xxxxxx", "xxxxx.", "xxx...", "x....."],
  check: ["........x", ".......xx", "x.....xx.", "xx...xx..", ".xx.xx...", "..xxx....", "...x....."],
  lock: [".xxxxx.", ".x...x.", ".x...x.", "xxxxxxx", "xxx.xxx", "xxx.xxx", "xxxxxxx"],
  speaker: ["...x.....", "..xx...x.", "xxxx.x..x", "xxxx..x.x", "xxxx..x.x", "xxxx.x..x", "..xx...x.", "...x....."],
  close: ["xx...xx", ".xx.xx.", "..xxx..", ".xx.xx.", "xx...xx"],
};
function glyph(name: string, cell = 2, style = "") {
  const rows = CHUNKY[name],
    w = rows[0].length,
    h = rows.length;
  let d = "";
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch === "x" && (d += `<rect x="${x}" y="${y}" width="1" height="1"/>`)));
  return `<svg class="px g-${name}" style="${style}" width="${w * cell}" height="${h * cell}" viewBox="0 0 ${w} ${h}" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}
function icon(name: string, px = 32, cls = "", style = "") {
  if (name in NEW) return rowsSvg([{ rows: NEW[name] }], px, cls, style);
  if (name in MONO_NEW) return rowsSvg([{ rows: MONO_NEW[name], mono: true }], px, cls, style);
  if (name in MONO) return rowsSvg([{ rows: (MONO as any)[name], mono: true }], px, cls, style);
  const layers: { rows: Rows }[] = [{ rows: (COLOR as any)[name] }];
  if ((SOFT as any)[name]) layers.push({ rows: (SOFT as any)[name] });
  return rowsSvg(layers, px, cls, style);
}
function skyling(key: string, pose: any, size: number) {
  const info = COMPANIONS.find((c) => c.key === key)!;
  const body = pixels(info, pose, 1, false)
    .map(([x, y, c]: any) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`)
    .join("");
  return `<svg class="px" width="${size}" height="${size}" viewBox="0 0 24 24" shape-rendering="crispEdges">${body}</svg>`;
}

// ---------------------------------------------------------------- the LifeFlow sun mark on the horizon (asleep at night)
function sunMark(s: number, night: boolean) {
  const W = 26,
    H = 14,
    cx = 12.5,
    cy = 13.6,
    r = 8.7;
  const g: (string | null)[][] = Array.from({ length: H }, () => Array(W).fill(null));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (y <= 13 && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) {
        const d = Math.hypot(x - cx, y - cy);
        g[y][x] = x > cx + 3 && d > r - 2.2 ? "#f5a524" : y > 10 ? "#ffc23d" : "#ffd25e";
      }
  for (const [x, y] of [
    [8, 6],
    [9, 5],
    [10, 5],
    [7, 7],
  ])
    g[y][x] = "#fff1d2";
  const out = g.map((row) => [...row]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (!g[y][x] && [g[y]?.[x - 1], g[y]?.[x + 1], g[y - 1]?.[x], g[y + 1]?.[x]].some(Boolean)) out[y][x] = INK;
  for (let x = 0; x < W; x++) if (out[13][x] === INK) out[13][x] = null;
  const eye = night
    ? [
        [8, 9],
        [9, 10],
        [10, 10],
        [11, 9],
        [14, 9],
        [15, 10],
        [16, 10],
        [17, 9],
      ]
    : [
        [9, 9],
        [10, 9],
        [9, 10],
        [10, 10],
        [15, 9],
        [16, 9],
        [15, 10],
        [16, 10],
      ];
  for (const [x, y] of eye) out[y][x] = INK;
  for (const [x, y] of [
    [6, 11],
    [7, 11],
    [18, 11],
    [19, 11],
  ])
    out[y][x] = "#f08a78";
  const rays: [number, number, string][] = [
    [12, 0, "#ffdc6e"],
    [13, 0, "#ffdc6e"],
    [12, 1, "#f9a63a"],
    [13, 1, "#f9a63a"],
    [4, 2, "#ffdc6e"],
    [5, 2, "#f9a63a"],
    [20, 2, "#f9a63a"],
    [21, 2, "#ffdc6e"],
    [0, 7, "#ffdc6e"],
    [1, 7, "#f9a63a"],
    [24, 7, "#f9a63a"],
    [25, 7, "#ffdc6e"],
  ];
  let d = "";
  for (const [x, y, c] of rays) d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (out[y][x]) d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${out[y][x]}"/>`;
  return `<svg class="px" width="${W * s}" height="${H * s}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}
function sunOnHorizon(left: number, hz: number, s: number, lines = 5) {
  const w = 26 * s,
    h = 14 * s;
  let refl = "";
  for (let i = 0; i < lines; i++) {
    const lw = w * (0.62 - i * 0.1);
    refl += `<span style="position:absolute;left:${left + (w - lw) / 2}px;top:${hz + 8 + i * 10}px;width:${lw}px;height:3px;border-radius:2px;background:#ffc23d;opacity:${0.34 - i * 0.06}"></span>`;
  }
  return `<div style="position:absolute;left:${left - w * 0.6}px;top:${hz - h * 1.6}px;width:${w * 2.2}px;height:${h * 2.6}px;border-radius:50%;background:radial-gradient(closest-side,rgb(255 194 61 / .28),transparent)"></div>
  <div style="position:absolute;left:${left}px;top:${hz - h + 1}px">${sunMark(s, true)}</div>${refl}`;
}

// ---------------------------------------------------------------- the sky
function rng(seed: number) {
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
}
function skyDeco(w: number, h: number, horizon: number, seed = 7, keepOut: [number, number, number, number][] = [], stars = 90, crosses = true) {
  const r = rng(seed);
  let s = "";
  // a star never sits on words: not in a kept-out box and never cut by the screen's edge
  const free = (x: number, y: number) => x > 14 && x < w - 14 && !keepOut.some(([a, b, c, d]) => x > a - 8 && x < c + 8 && y > b - 8 && y < d + 8);
  for (let i = 0; i < stars; i++) {
    const x = r() * w,
      y = r() * (horizon - 20);
    if (!free(x, y)) continue;
    const big = r() > 0.86;
    s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${big ? 3 : 2}" height="${big ? 3 : 2}" fill="#fff" opacity="${(0.3 + r() * 0.5).toFixed(2)}"/>`;
  }
  for (let i = 0; i < (crosses ? Math.round(stars / 10) : 0); i++) {
    const x = Math.round(r() * w),
      y = Math.round(r() * (horizon - 60));
    if (!free(x, y)) continue;
    s += `<g fill="#fff" opacity=".8"><rect x="${x - 4}" y="${y}" width="10" height="2"/><rect x="${x}" y="${y - 4}" width="2" height="10"/></g>`;
  }
  for (let i = 0; i < 40; i++) {
    const x = r() * w,
      y = horizon + 10 + r() * (h - horizon - 20),
      len = 14 + r() * 46;
    if (y > h) continue;
    s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${len.toFixed(0)}" height="2" fill="#fff" opacity=".08"/>`;
  }
  return `<svg class="deco" style="position:absolute;left:0;top:0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${s}</svg>`;
}
const sparkle = (x: number, y: number, size = 18) =>
  `<svg class="px" style="position:absolute;left:${x}px;top:${y}px" width="${size}" height="${size}" viewBox="0 0 9 9" shape-rendering="crispEdges"><g fill="#f7b955"><rect x="4" y="0" width="1" height="9"/><rect x="0" y="4" width="9" height="1"/><rect x="3" y="2" width="3" height="5"/><rect x="2" y="3" width="5" height="3"/></g><rect x="4" y="3" width="1" height="1" fill="#fff1d2"/></svg>`;

// ---------------------------------------------------------------- the pixel cloud (the app's cloud tile)
const CW = 48,
  CH = 21,
  CTOP = 9,
  CBOT = 5;
const SHAPE = {
  puffs: [
    [11, 8, 6.3],
    [19.5, 9, 4.2],
    [38, 9.5, 3.6],
  ] as [number, number, number][],
  left: 26,
  right: 14,
};
function cloudTile(c: { ink: string; body: string; shade: string }) {
  const inBody = (x: number, y: number) => {
    const x0 = 1,
      x1 = CW - 2,
      y0 = CTOP,
      y1 = CH - 2,
      rr = 3.2;
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const cx = x < x0 + rr ? x0 + rr : x > x1 - rr ? x1 - rr : x;
    const cy = y < y0 + rr ? y0 + rr : y > y1 - rr ? y1 - rr : y;
    return (x - cx) ** 2 + (y - cy) ** 2 <= rr * rr + 0.6;
  };
  const filled = (x: number, y: number) => inBody(x, y) || SHAPE.puffs.some(([cx, cy, rr]) => (x - cx) ** 2 + (y - cy) ** 2 <= rr * rr);
  const g: string[][] = [];
  for (let y = 0; y < CH; y++) g.push(Array.from({ length: CW }, (_, x) => (filled(x, y) ? "w" : ".")));
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= CW || y >= CH ? "." : g[y][x]);
  for (let x = 0; x < CW; x++) for (let y = CH - 4; y < CH; y++) if (g[y][x] === "w" && (at(x, y + 1) === "." || at(x, y + 2) === ".")) g[y][x] = "s";
  const out = g.map((row) => [...row]);
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) if (g[y][x] === "." && [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some((ch) => ch !== ".")) out[y][x] = "k";
  const fill: Record<string, string> = { k: c.ink, w: c.body, s: c.shade };
  let rects = "";
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) if (out[y][x] !== ".") rects += `<rect x='${x}' y='${y}' width='1' height='1' fill='${fill[out[y][x]]}'/>`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${CW}' height='${CH}' viewBox='0 0 ${CW} ${CH}' shape-rendering='crispEdges'>${rects}</svg>`;
  return `url("data:image/svg+xml,${svg.replace(/#/g, "%23")}")`;
}
const CLOUD = cloudTile(CLOUD_PALETTES.tip.night);
const CT = CLOUD_TEXT.tip;
/** CSS for a cloud drawn at `k` screen pixels per art pixel, with `pad` px of inner room left and right. */
const cloudCss = (sel: string, k: number, pad: number) => `
${sel} .body{border-width:${CTOP * k}px ${SHAPE.right * k}px ${CBOT * k}px ${SHAPE.left * k}px}
${sel} .in{margin:0 calc(${pad}px - ${SHAPE.right * k}px) 0 calc(${pad}px - ${SHAPE.left * k}px)}`;

// ---------------------------------------------------------------- people (sample data)
type Person = { key: string; title: string; name: string; icon: string; hue: string; team?: string[] };
const COO: Person = { key: "coo", title: "COO", name: "Maya Lin", icon: "flag", hue: "#f7a08f" };
const HEADS: Person[] = [
  { key: "cfo", title: "CFO", name: "Victor Hale", icon: "money", hue: "#ffd66b", team: ["Ruth Kim"] },
  { key: "cpo", title: "Chief Product Officer", name: "Owen Park", icon: "idea", hue: "#ffe9b8", team: ["Nina Brooks", "Ethan Ross"] },
  { key: "cto", title: "CTO", name: "Priya Shah", icon: "code", hue: "#8fb9ee", team: ["Sam Ortiz", "Leo Chen", "Ava Kim", "Ben Carter"] },
  {
    key: "qa",
    title: "Quality and Security Manager",
    name: "Grace Moreno",
    icon: "shield",
    hue: "#c9d6ec",
    team: ["Tara Nguyen", "Daniel Ross", "Hannah Wolfe"],
  },
  { key: "ai", title: "Chief AI Officer", name: "Kenji Mori", icon: "chip", hue: "#c3b8f3", team: ["Sofia Alvarez", "Ezra Lane", "Mina Patel"] },
  { key: "cmo", title: "CMO", name: "Chloe Dubois", icon: "megaphone", hue: "#f9b45c", team: ["Marcus Hill", "Zoe Adams", "Jade Morgan", "Liam Foster"] },
  { key: "fb", title: "Customer Feedback Manager", name: "Rosa Delgado", icon: "feedback", hue: "#f7c1b0", team: ["Noah Price"] },
  { key: "res", title: "Head of Research", name: "Aaron Blake", icon: "find", hue: "#a9cdf5" },
];
const P = (key: string) => [COO, ...HEADS].find((p) => p.key === key)!;
const me = (size: number, ring = "rgb(255 255 255 / .5)", w = 2) =>
  `<img src="${PEOPLE}/ceo-you-avatar.webp" width="${size}" height="${size}" alt="You" style="display:block;flex:none;border-radius:50%;object-fit:cover;box-shadow:0 0 0 ${w}px ${ring},0 8px 20px -10px #000a">`;
const initialsOf = (name: string) =>
  name
    .split(" ")
    .map((w) => w[0])
    .join("");
const initials = (name: string, size: number, hue: string, ring = "rgb(255 255 255 / .28)") =>
  `<span class="ini" style="width:${size}px;height:${size}px;background:${hue};font-size:${Math.round(size * 0.36)}px;box-shadow:0 0 0 2px ${ring}">${initialsOf(name)}</span>`;
/** A title's round badge: its pixel department icon on glass. */
const badge = (p: Person, size = 40, iconPx = 32) => `<span class="badge" style="width:${size}px;height:${size}px">${icon(p.icon, iconPx)}</span>`;

// ---------------------------------------------------------------- styles
// Phone frame: an iPhone's safe areas (59 pt on top for the status bar and the island, 34 pt at the bottom for the
// home indicator). Nothing starts above 59 and nothing tappable sits below 810.
const SAFE_TOP = 59,
  SAFE_BOTTOM = 34;
const CSS = `
@font-face{font-family:Fraunces;src:url(${FONTS}/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}/geist-latin.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--ac:#7db3f2;--acs:#233f68;--sun:#f7b955;--page:#152643;--bubble:#2c4470;
 --glass:rgb(42 62 98 / .66);--edge:rgb(255 255 255 / .14);--ring:rgb(255 255 255 / .09);--mine:#d9e8fc;--mine-tx:#0f1d38;
 --safe-top:max(env(safe-area-inset-top),${SAFE_TOP}px);--safe-bottom:max(env(safe-area-inset-bottom),${SAFE_BOTTOM}px)}
html,body{height:100%}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);-webkit-font-smoothing:antialiased;letter-spacing:.01em;background:var(--page);position:relative;overflow:hidden}
.px{display:block;flex:none;image-rendering:pixelated}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}
.glass{background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring),0 18px 40px -20px #000a;backdrop-filter:blur(18px)}
.ini{border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;color:#152643;font-weight:700;letter-spacing:.04em}
.badge{border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:#24385d;box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(255 255 255 / .12)}
/* sample data: said once, quietly, in a corner (Home only) */
.sample{font-size:12px;color:var(--tx);opacity:.55;font-weight:500;white-space:nowrap;letter-spacing:.02em}
.round{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--tx)}
#stars{position:absolute;left:0;top:0;pointer-events:none}

/* voice: play button and waveform */
.play{width:44px;height:44px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:#eef3ff;color:#13213d}
.wave{display:flex;align-items:center;gap:2px;height:28px}.wave i{display:block;width:3px;border-radius:2px;background:rgb(255 255 255 / .42)}
.wave i.on{background:#fff}

/* the cloud: the decision */
.cloud{position:relative;filter:drop-shadow(0 5px 0 rgb(8 18 40 / .28))}
.cloud .body{display:block;border-style:solid;border-image-source:${CLOUD};border-image-slice:${CTOP} ${SHAPE.right} ${CBOT} ${SHAPE.left} fill;border-image-repeat:stretch;image-rendering:pixelated}
.cloud .in{color:${CT.text}}
.cloud .who{font-size:14px;font-weight:650;color:${CT.muted}}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:48px;padding:0 18px;border-radius:999px;font:600 17px Geist;letter-spacing:.01em;
 border:2px solid ${CT.buttonOutline};color:${CT.text};background:transparent;white-space:nowrap}
.btn.go{background:${CT.buttonBg};border-color:${CT.buttonBg};color:${CT.buttonText}}
.sayit{display:flex;align-items:center;justify-content:center;gap:7px;height:44px;font-size:15.5px;font-weight:600;color:${CT.muted};margin:-4px 0 -14px}
.thumb{position:relative;flex:none;border-radius:14px;overflow:hidden;background:linear-gradient(180deg,#2f6fc4,#8fc0ee);box-shadow:0 0 0 2px ${CT.buttonOutline}}
.thumb .watch{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;gap:4px;padding:14px 12px 6px;white-space:nowrap;
 font-size:13px;font-weight:700;color:#fff;background:linear-gradient(180deg,transparent,rgb(10 22 48 / .82) 55%)}

/* the yellow talk button, the app's */
.yellow{color:#262320;background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:inset 0 1px 0 #fffb,0 10px 26px -8px rgb(247 181 69 / .75)}

/* the phone dock, the app's: it ends where the home indicator starts */
.dock{position:absolute;left:12px;right:12px;bottom:var(--safe-bottom);height:72px;border-radius:28px;display:grid;grid-template-columns:repeat(5,1fr);align-items:center;padding:0 6px;
 background:rgb(15 26 46 / .96);box-shadow:inset 0 1px 0 rgb(255 255 255 / .08),0 0 0 1px rgb(255 255 255 / .08);z-index:6}
.dock a{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0 7px;border-radius:20px;font-size:13px;font-weight:600;color:var(--mu)}
.dock a.on{color:var(--tx);background:#233f68}
.dot{position:absolute;top:2px;left:calc(50% + 8px);min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#f08a78;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #0f1a2e}

/* the thumb zone above the dock (Home, Team) and the chat composer: Type + the yellow Talk, one row */
.talkrow{position:absolute;left:12px;right:12px;display:flex;gap:10px;align-items:center;z-index:6}
.typebtn{height:60px;padding:0 20px 0 16px;border-radius:999px;display:flex;align-items:center;gap:8px;font-size:17px;font-weight:600;color:var(--tx2)}
.holdtalk{flex:1;height:60px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:10px;font:700 19px Geist}
/* the composer's glass runs down under the home indicator, with a soft fade on top instead of a line */
.dockglass{position:absolute;left:0;right:0;bottom:0;z-index:4;pointer-events:none;
 background:linear-gradient(180deg,rgb(21 38 67 / 0) 0,rgb(21 38 67 / .62) 24px,rgb(18 32 58 / .78) 100%)}

/* ------------- the group chat */
.chat{position:absolute;left:0;right:0;top:0;display:flex;flex-direction:column;justify-content:flex-end;gap:7px;padding:0 14px;overflow:hidden;z-index:2}
.chat>*,.stack>*{flex-shrink:0}
.run{display:flex;align-items:flex-end;gap:8px}
.run .stack{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0;max-width:316px}
.run .who{font-size:13px;font-weight:650;margin:0 0 0 14px;letter-spacing:.02em;line-height:1.2}
.run.wide .stack{max-width:none;flex:1}.run.wide .stack>.cloud{align-self:stretch}.run.wide .who{margin-left:14px}
/* bubbles are solid: no star ever shows through words */
.b{position:relative;padding:10px 14px 11px;border-radius:22px;font-size:17px;line-height:1.36;background:var(--bubble);color:var(--tx);box-shadow:inset 0 1px 0 rgb(255 255 255 / .1)}
/* a run hugs its sender: square-ish corners between bubbles, and a small tail on the last one, by the badge or photo */
.run .b{border-radius:8px 22px 22px 8px}
.run .first .b,.run .b.first{border-top-left-radius:22px}
.run .b.last{border-bottom-left-radius:6px}
/* his own: right-aligned, only as wide as the words, capped at 256 px (about two thirds of the screen), with a tail by his
   small photo; one rule for every bubble of his, text or voice, on every screen */
.run .stack>.b,.run .bw>.b{max-width:280px}
.run.me{justify-content:flex-end}.run.me .stack{align-items:flex-end;max-width:256px}
.run.me .b{width:fit-content;max-width:256px;background:var(--mine);color:var(--mine-tx);box-shadow:none;border-radius:22px 8px 8px 22px}
.run.me .b.first{border-top-right-radius:22px}.run.me .b.last{border-bottom-right-radius:6px}
/* Text mode (VOICE.md 11b): every text bubble carries its own small speaker, right after its last word, inside the
   bubble (no second column of circles). The drawn glyph is small; its tap area is 44 x 44 pt. */

.sp{position:relative;display:inline-block;width:18px;height:16px;margin-left:9px;vertical-align:-2px;color:rgb(238 243 251 / .6)}
.sp:after,.hit:after{content:"";position:absolute;left:50%;top:50%;width:44px;height:44px;transform:translate(-50%,-50%)}
.run.me .sp{color:rgb(15 29 56 / .55)}
.q{display:block;margin:-2px -6px 6px;padding:5px 10px;border-radius:12px;font-size:14px;line-height:1.3;background:#3a5384;border-left:3px solid var(--ac)}
.q b{display:block;font-size:12.5px;font-weight:650;color:#a9cdf5}
.q span{color:var(--tx2);display:block}
.run.me .q{background:#c3d6f1;border-left-color:#2468c4}.run.me .q b{color:#1d4f97}.run.me .q span{color:#34425c}
.voice{padding:6px 14px 7px 6px;width:fit-content}
.voice .q{margin:0 -6px 6px 0}
.voice .vrow{display:flex;align-items:center;gap:9px}
.voice .play{position:relative;width:36px;height:36px}
.voice .len{font-size:14px;color:var(--tx2);font-variant-numeric:tabular-nums;font-weight:500}
.voice .vt{font-size:15.5px;line-height:1.26;color:var(--tx);margin:1px 0 0 6px}
.run.me .voice .play{background:#1b3a73;color:#fff}.run.me .voice .wave i{background:rgb(15 29 56 / .28)}.run.me .voice .wave i.on{background:#1b3a73}
.run.me .voice .len,.run.me .voice .vt{color:#34425c}
/* a reaction sits under its bubble, never on it: one pattern everywhere, the pixel thumb and the face of who reacted */
.bw{display:flex;flex-direction:column;align-items:flex-end;max-width:100%}
.react{position:relative;display:flex;align-items:center;gap:5px;height:28px;margin:4px 10px 0 0;padding:0 4px 0 8px;border-radius:14px;background:#2c4672;box-shadow:inset 0 0 0 1px rgb(255 255 255 / .12);color:var(--tx)}
.stamp{align-self:center;font-size:13px;color:rgb(238 243 251 / .62);font-weight:550;letter-spacing:.03em}
.seen{align-self:flex-end;font-size:12.5px;color:rgb(238 243 251 / .6);font-weight:500;margin:-5px 8px 0 0}
/* "Tonight": the day divider, which also plays everything new (a real chat's unread line) */
.newpill{align-self:center;display:flex;align-items:center;gap:9px;height:44px;padding:0 16px 0 6px;border-radius:999px;font-size:14px;font-weight:600;color:rgb(238 243 251 / .82);
 background:rgb(15 26 46 / .72);box-shadow:inset 0 0 0 1px rgb(255 255 255 / .1)}
.newpill .play{width:32px;height:32px}
.newpill b{color:var(--tx);font-weight:650}
/* someone writing: nobody records anything (VOICE.md 11a), so it is the chat's own typing line, three pixel dots */
.typing{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--tx2);font-weight:500}
.typing .writing{display:flex;align-items:center;gap:10px;height:38px;padding:0 16px 0 14px;border-radius:20px;background:var(--bubble);color:var(--tx2)}
.pdots{display:flex;gap:4px}.pdots i{display:block;width:6px;height:6px;background:#c8d3e4}.pdots i:nth-child(2){opacity:.7}.pdots i:nth-child(3){opacity:.45}
.chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{height:48px;padding:0 20px;border-radius:999px;display:flex;align-items:center;font-size:17px;font-weight:600;color:var(--tx);background:#1d335a;box-shadow:inset 0 0 0 2px #7db3f2}

/* chat header: frosted night glass under the status bar, with a short fade so messages slide under it cleanly */
.top{position:absolute;left:0;right:0;top:0;padding:var(--safe-top) 14px 8px;display:flex;align-items:center;gap:10px;z-index:5;
 background:rgb(21 38 67 / .9);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
.top:after{content:"";position:absolute;left:0;right:0;top:100%;height:14px;background:linear-gradient(180deg,rgb(21 38 67 / .9),rgb(21 38 67 / 0));pointer-events:none}
.top h1{font-size:22px;line-height:1.15;white-space:nowrap}
.top .sub{font-size:13.5px;color:var(--tx2);font-weight:500;margin-top:3px;display:flex;align-items:center;gap:6px}
/* Text / Voice: the app's horizon tabs (plain words on a line, a little pixel sun rises under the one you're on), one
   tap, remembered on this phone (VOICE.md 11b). Never a sliding pill. Each word is a 52 pt tall target. */
.hz{display:flex;box-shadow:inset 0 -2px 0 rgb(238 243 251 / .16)}
.hz span{position:relative;display:flex;align-items:flex-start;justify-content:center;min-width:56px;height:52px;padding:12px 12px 0;font-size:15px;font-weight:500;color:var(--tx2)}
.hz span[aria-checked="true"]{font-weight:650;color:var(--tx)}
.hz span[aria-checked="true"]:after{content:"";position:absolute;bottom:0;left:50%;width:32px;height:16px;margin-left:-16px;background:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 8' width='16' height='8' shape-rendering='crispEdges'><rect x='7' y='0' width='2' height='1' fill='%23f9a63a'/><rect x='2' y='1' width='1' height='1' fill='%23f9a63a'/><rect x='7' y='1' width='2' height='1' fill='%23f9a63a'/><rect x='13' y='1' width='1' height='1' fill='%23f9a63a'/><rect x='3' y='2' width='1' height='1' fill='%23f9a63a'/><rect x='5' y='2' width='6' height='1' fill='%23262320'/><rect x='12' y='2' width='1' height='1' fill='%23f9a63a'/><rect x='4' y='3' width='1' height='1' fill='%23262320'/><rect x='5' y='3' width='6' height='1' fill='%23ffdc6e'/><rect x='11' y='3' width='1' height='1' fill='%23262320'/><rect x='3' y='4' width='1' height='1' fill='%23262320'/><rect x='4' y='4' width='1' height='1' fill='%23ffdc6e'/><rect x='5' y='4' width='1' height='1' fill='%23ffffff'/><rect x='6' y='4' width='6' height='1' fill='%23ffdc6e'/><rect x='12' y='4' width='1' height='1' fill='%23262320'/><rect x='0' y='5' width='2' height='1' fill='%23f9a63a'/><rect x='3' y='5' width='1' height='1' fill='%23262320'/><rect x='4' y='5' width='1' height='1' fill='%23ffdc6e'/><rect x='5' y='5' width='1' height='1' fill='%23ffffff'/><rect x='6' y='5' width='5' height='1' fill='%23ffdc6e'/><rect x='11' y='5' width='1' height='1' fill='%23dcae35'/><rect x='12' y='5' width='1' height='1' fill='%23262320'/><rect x='14' y='5' width='2' height='1' fill='%23f9a63a'/><rect x='3' y='6' width='1' height='1' fill='%23262320'/><rect x='4' y='6' width='7' height='1' fill='%23ffdc6e'/><rect x='11' y='6' width='1' height='1' fill='%23dcae35'/><rect x='12' y='6' width='1' height='1' fill='%23262320'/><rect x='3' y='7' width='1' height='1' fill='%23262320'/><rect x='4' y='7' width='6' height='1' fill='%23ffdc6e'/><rect x='10' y='7' width='2' height='1' fill='%23dcae35'/><rect x='12' y='7' width='1' height='1' fill='%23262320'/></svg>") center/contain no-repeat;image-rendering:pixelated}
`;
/** The phone's own status bar, drawn only so the safe area reads as the phone's (not part of HQ). */
const statusBar = (time: string) => `<div class="status" aria-hidden="true"><span>${time}</span><span class="row" style="gap:6px">
 <svg width="18" height="12" viewBox="0 0 18 12"><g fill="#eef3fb"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2.5" width="3" height="9.5" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></g></svg>
 <svg width="26" height="13" viewBox="0 0 26 13"><rect x=".5" y=".5" width="22" height="12" rx="3.5" fill="none" stroke="#eef3fb" opacity=".5"/><rect x="2.5" y="2.5" width="15" height="8" rx="2" fill="#eef3fb"/><rect x="24" y="4.5" width="1.6" height="4" rx=".8" fill="#eef3fb" opacity=".5"/></svg></span></div>`;
/** Each phone screen is one moment of the same night, so the clocks run in order: Home at 10:00 (the ask still open),
 * holding Talk at 10:02, the room right after at 10:03, the private chat with the CTO at 10:15. */
const page = (title: string, body: string, extra = "", phone: string | false = "10:00") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${title}</title><style>${CSS}${extra}
.status{position:absolute;left:0;right:0;top:0;height:54px;padding:18px 34px 0 46px;display:flex;justify-content:space-between;align-items:flex-start;font:600 17px Geist;color:#eef3fb;z-index:20;pointer-events:none}</style></head><body>${body}${phone ? statusBar(phone) : ""}</body></html>`;

// ---------------------------------------------------------------- the app's star field
// Dots, small white crosses and a few gold sparkles, like Today's night sky. Placed after layout, so a star never
// lands on or right beside words, a card or a button (the app's rule: nothing lies over anything).
const AVOID = ".b,.who,.stamp,.seen,.newpill,.cloud,header,.talkrow,.typing,.chips,h1,.catch,.dock,.lead,.hrow,.opened,.status,.sample,.sub,img,.avoid,.rec>*,.badge,.hz,.dockglass,section,.rail,.px";
const stars = (seed: number, maxY: number, tries: number, gold = 0.08, minY = 12) => `<svg id="stars" width="100%" height="100%" aria-hidden="true"></svg>
<script>(function(){let s=${seed};const r=()=>(s=(s*1664525+1013904223)>>>0)/4294967296;
Promise.all([document.fonts.load("600 20px Fraunces"),document.fonts.load("500 16px Geist")]).then(()=>document.fonts.ready).then(()=>requestAnimationFrame(()=>{
 const W=innerWidth,H=${maxY},A=[...document.querySelectorAll(${JSON.stringify(AVOID)})].map(e=>e.getBoundingClientRect());
 const free=(x,y,m)=>x>14&&x<W-14&&y>${minY}&&!A.some(a=>x>a.left-m&&x<a.right+m&&y>a.top-m&&y<a.bottom+m);
 let o="";const P=[];const near=(x,y)=>P.some(([a,b])=>Math.abs(a-x)<18&&Math.abs(b-y)<18);
 for(let i=0;i<${tries};i++){const x=Math.round(r()*W),y=Math.round(r()*H),k=r(),op=(.35+r()*.5).toFixed(2);if(near(x,y))continue;P.push([x,y]);
  if(k<${gold}){if(!free(x,y,20))continue;o+='<g transform="translate('+(x-6)+' '+(y-6)+')" fill="#f7b955"><rect x="5" y="0" width="2" height="12"/><rect x="0" y="5" width="12" height="2"/><rect x="4" y="3" width="4" height="6"/><rect x="3" y="4" width="6" height="4"/><rect x="5" y="4" width="1" height="1" fill="#fff1d2"/></g>';}
  else if(k<.24){if(!free(x,y,20))continue;o+='<g fill="#fff" opacity="'+Math.min(.9,+op+.2)+'"><rect x="'+(x-3)+'" y="'+y+'" width="8" height="2"/><rect x="'+x+'" y="'+(y-3)+'" width="2" height="8"/></g>';}
  else{if(!free(x,y,8))continue;const z=k>.9?3:2;o+='<rect x="'+x+'" y="'+y+'" width="'+z+'" height="'+z+'" fill="#fff" opacity="'+op+'"/>';}}
 document.getElementById("stars").innerHTML=o;document.body.dataset.stars="1";}));})();</script>`;

// ---------------------------------------------------------------- pieces
const HS = [8, 14, 20, 12, 24, 18, 10, 16, 22, 26, 14, 9, 18, 24, 12, 20, 8, 15, 22, 11, 17, 6, 13, 19, 10, 7];
let waveSeed = 0;
const wave = (n: number, played = 0, scale = 1) =>
  `<span class="wave">${[...HS, ...HS]
    .slice((waveSeed = (waveSeed + 7) % HS.length), waveSeed + n)
    .map((h, i) => `<i class="${i < played ? "on" : ""}" style="height:${Math.round(h * scale)}px"></i>`)
    .join("")}</span>`;
/** The phone reads a message at a calm talking pace (VOICE.md 11a): about 2.6 words a second, plus a breath. */
const secs = (t: string) => Math.max(2, Math.round(t.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length / 2.6) + 1);
const len = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

type Mode = "voice" | "text";
type Msg = { t: string; q?: [string, string]; react?: string } | { html: string };
/** One message. Every bubble, his own included, follows the chat's Text / Voice switch (VOICE.md 11b). Voice: the play
 * button, waveform and length, with the words under the waveform (VOICE.md 10, so no separate "Read it"). Text: the
 * words, with a small speaker tucked in the bubble's corner on every bubble. A reaction sits under the bubble. */
/** The words with the small speaker held to the last word, so it never wraps onto a line of its own. */
const withSpeaker = (t: string) => {
  const at = t.lastIndexOf(" ");
  return `${t.slice(0, at + 1)}<span style="white-space:nowrap">${t.slice(at + 1)}<span class="sp" aria-label="Listen">${glyph("speaker", 2)}</span></span>`;
};
function bubble(m: Msg, i: number, n: number, mode: Mode, mineSide: boolean) {
  if ("html" in m) return m.html;
  const quote = m.q ? `<span class="q"><b>${m.q[0]}</b><span>${m.q[1]}</span></span>` : "";
  const cls = `b${i === 0 ? " first" : ""}${i === n - 1 ? " last" : ""}`;
  let b: string;
  if (mode === "text") b = `<div class="${cls} tx">${quote}${withSpeaker(m.t)}</div>`;
  else {
    const s = secs(m.t);
    const bars = Math.min(20, 10 + s * 2);
    b = `<div class="${cls} voice">${quote}<div class="vrow"><span class="play hit" aria-label="Play">${glyph("play", 2, "margin-left:3px")}</span>${wave(bars, mineSide ? bars : 0)}<span class="len">${len(s)}</span></div><div class="vt">${m.t}</div></div>`;
  }
  return m.react ? `<div class="bw">${b}<span class="react hit">${m.react}</span></div>` : b;
}
const run = (p: Person, msgs: Msg[], mode: Mode, wide = false) =>
  `<div class="run${wide ? " wide" : ""}">${badge(p, 38, 32)}<div class="stack"><div class="who" style="color:${p.hue}">${p.title}</div>${msgs.map((m, i) => bubble(m, i, msgs.length, mode, false)).join("")}</div></div>`;
const mine = (msgs: Msg[], mode: Mode) =>
  `<div class="run me"><div class="stack">${msgs.map((m, i) => bubble(m, i, msgs.length, mode, true)).join("")}</div>${me(30, "rgb(255 255 255 / .35)", 1.5)}</div>`;
/** His reaction: the pixel thumb and his small photo (the one reaction pattern on every screen). */
const myReact = `${icon("thumbup", 16)}${me(20, "transparent", 0)}`;

/** The video's thumbnail with "Watch" on it. */
const thumb = (w: number, h: number, sk: number) => `<div class="thumb" style="width:${w}px;height:${h}px">
   <div style="position:absolute;left:${(w - sk) / 2}px;top:0">${skyling("ray", "celebrate", sk)}</div>
   <span class="watch">${glyph("play", 2)}Watch</span></div>`;

// ---------------------------------------------------------------- the one decision, worded once (VOICE.md: a person asking their boss)
const ASK_TITLE = "“Study with me” is ready.";
const ASK = "Can I post it Monday 7:30\u00a0PM?";
const ANSWERS = { yes: "Yes, post it", wait: "Not yet", change: "Change something" };
/** The same card on every screen: the question, Watch on the video, his three answers, and "Or just say it". */
function decision(o: { cls: string; q: number; th: [number, number, number]; h: number; f: number; who?: boolean; inline?: boolean }) {
  const b = (cls: string, label: string, style = "") => `<span class="btn ${cls}" style="height:${o.h}px;font-size:${o.f}px;${style}">${label}</span>`;
  const answers = o.inline
    ? `<div class="row" style="gap:12px;margin-top:16px">${b("go", glyph("check", 3) + ANSWERS.yes, "padding:0 24px")}${b("", ANSWERS.wait, "padding:0 22px")}${b("", ANSWERS.change, "padding:0 22px")}</div>`
    : `<div class="col" style="gap:8px;margin-top:12px">${b("go", glyph("check", 3) + ANSWERS.yes)}<div class="row" style="gap:8px">${b("", ANSWERS.wait, "flex:1;padding:0 10px")}${b("", ANSWERS.change, "flex:1.55;padding:0 10px")}</div></div>`;
  return `<div class="cloud ${o.cls}"><div class="body"><div class="in">
   <div class="row" style="gap:14px;align-items:flex-start">
    <div class="col" style="flex:1;min-width:0">
     ${o.who ? `<div class="row" style="gap:8px;margin-bottom:4px">${icon("megaphone", 16)}<span class="who">CMO</span></div>` : ""}
     <div style="font-size:${o.q}px;font-weight:700;line-height:1.28">${ASK_TITLE} ${ASK}</div>
    </div>
    ${thumb(...o.th)}
   </div>
   ${answers}
   <div class="sayit">${icon("voice", 16)}Or just say it</div>
  </div></div></div>`;
}

/** The chat's sky: the app's stars up top, a low soft horizon and the water behind the composer, like Today. */
const HZ_CHAT = 780;
const chatSky = (seed = 13) => `<div style="position:absolute;inset:0;background:linear-gradient(180deg,#132241 0%,#1b3160 42%,#2b4878 ${HZ_CHAT}px,#1f3459 ${HZ_CHAT}px,#152643 100%)"></div>
 ${stars(seed, HZ_CHAT - 16, 260, 0.06)}
 <div style="position:absolute;left:0;right:0;top:${HZ_CHAT}px;height:1px;background:rgb(255 255 255 / .34);box-shadow:0 0 12px 1px rgb(255 255 255 / .22)"></div>
 <svg style="position:absolute;left:0;top:${HZ_CHAT + 6}px" width="390" height="96" aria-hidden="true">${(() => {
   const r = rng(seed + 3);
   let s = "";
   for (let i = 0; i < 18; i++) s += `<rect x="${Math.round(r() * 360)}" y="${Math.round(r() * 90)}" width="${Math.round(16 + r() * 44)}" height="2" fill="#fff" opacity=".1"/>`;
   return s;
 })()}</svg>`;

const backBtn = `<span class="round glass" aria-label="Back">${icon("back", 32)}</span>`;
const modeSwitch = (mode: Mode) =>
  `<div class="hz" role="radiogroup" aria-label="Show messages as"><span role="radio" aria-checked="${mode === "text"}">Text</span><span role="radio" aria-checked="${mode === "voice"}">Voice</span></div>`;
/** The room's header: one calm row. Back, the room's name, the Text / Voice switch. */
const roomHeader = (mode: Mode) => `<header class="top">
  ${backBtn}
  <h1 class="serif" style="flex:1;min-width:0">Meeting room</h1>
  ${modeSwitch(mode)}
</header>`;

const composer = `<div class="dockglass" style="top:${HZ_CHAT - 26}px"></div>
<div class="talkrow" style="bottom:calc(var(--safe-bottom) + 6px)">
  <span class="typebtn glass">${icon("edit", 32)}Type</span>
  <span class="holdtalk yellow">${icon("voice", 32)}Hold to talk</span>
</div>`;
const CHAT_BOTTOM = 112; // the chat ends 16 pt above the composer

const CHATCLOUD = cloudCss(".chatcloud", 2, 14) + `.chatcloud .in{padding:4px 0 0}.chatcloud .btn{padding:0 14px}.chatcloud .sayit{margin-top:6px;font-size:15px}`;
const files: Record<string, { html: string; w: number; h: number; dpr: number }> = {};

// ---------------------------------------------------------------- the room tonight (VOICE.md: people texting their boss)
// One thread, in time order, the same in Text and Voice (only the drawing changes). Unread when he opens it: the CMO's
// ask, training on track, the CTO owning the chat outage in two quick ones. Then at 10:02 PM he answers the CMO by voice
// (phone-recording), quoting her older ask; she takes it like an employee in two quick ones, and the COO is writing.
const TRAINING = "Training's on track, done around 6\u00a0AM.";
const NIGHT = {
  cto: [{ t: "My fault, the chat broke for 10\u00a0minutes." }, { t: "Fixed now. Nothing for you.", react: myReact }] as Msg[],
  training: [{ t: TRAINING }] as Msg[],
  cmo: [{ t: "Got it, on it." }, { t: "I'll cut it and post Monday 7:30\u00a0PM." }] as Msg[],
};
/** The catch-up is the COO's one note about everything new; its length comes from its words, the same everywhere. */
const CATCH_LINE = "The chat broke for 10 minutes, it's fixed. Training's on track.";
const CATCH_LEN = len(secs(CATCH_LINE));
const NEW_COUNT = 1 + NIGHT.cto.length + NIGHT.training.length;
const newPill = `<div class="newpill"><span class="play">${glyph("play", 2, "margin-left:3px")}</span><span><b>Catch-up</b> · ${CATCH_LEN} · ${NEW_COUNT} new</span></div>`;
const cmoAsk = (mode: Mode) =>
  run(P("cmo"), [{ html: decision({ cls: "chatcloud", q: 16, th: [76, 70, 46], h: 42, f: 15.5 }) }], mode, true).replace('<div class="stack">', '<div class="stack" style="flex:1">');
const MY_REPLY = "Yes, post it Monday. Just cut the slow start.";
const writingLine = (p: Person) =>
  `<div class="typing">${badge(p, 38, 32)}<span class="writing"><span class="pdots"><i></i><i></i><i></i></span>${p.title} is writing…</span></div>`;
/** The thread; each view shows its newest part, from `from` on. */
const THREAD = (mode: Mode) => [
  newPill,
  cmoAsk(mode),
  run(P("ai"), NIGHT.training, mode),
  run(P("cto"), NIGHT.cto, mode),
  `<div class="stamp">10:02 PM</div>`,
  mine([{ t: MY_REPLY, q: ["CMO", ASK] }], mode),
  run(P("cmo"), NIGHT.cmo, mode),
  writingLine(COO),
];
const roomNow = (mode: Mode, from: number) => THREAD(mode).slice(from);

// ---------------------------------------------------------------- phone: meeting room (Voice, the default)
// Both views are the same moment, scrolled to the newest. Voice notes are taller, so Voice shows from the CTO's two on
// (training sits just above); Text fits from training on. The catch-up line and the CMO's ask sit above both.
const ROOM_FROM = { voice: 3, text: 2 };
files["phone-meeting-room"] = {
  w: 390,
  h: 844,
  dpr: 3,
  html: page(
    "HQ Meeting room",
    `${chatSky()}
<div class="chat" style="bottom:${CHAT_BOTTOM}px">
 ${roomNow("voice", ROOM_FROM.voice).join("\n ")}
</div>
${roomHeader("voice")}
${composer}`,
    CHATCLOUD,
    "10:03",
  ),
};
// ---------------------------------------------------------------- phone: meeting room in Text mode, the same moment
files["phone-meeting-room-text"] = {
  w: 390,
  h: 844,
  dpr: 3,
  html: page(
    "HQ Meeting room, text",
    `${chatSky(17)}
<div class="chat" style="bottom:${CHAT_BOTTOM}px">
 ${roomNow("text", ROOM_FROM.text).join("\n ")}
</div>
${roomHeader("text")}
${composer}`,
    CHATCLOUD,
    "10:03",
  ),
};
// ---------------------------------------------------------------- phone: recording (holding Talk, replying to the CMO)
// The big button comes up where his thumb pressed: the centre of "Hold to talk" (x 249), not the screen's centre.
const TALK_X = Math.round((12 + 98 + 10 + (390 - 12)) / 2);
// Behind it, blurred, is the room as it really stands a moment before his reply: the same CTO and Chief AI Officer
// messages the room screens show at the top. Two places to let go besides sending, in our own form and words: a pixel X
// on the left ("Let go here to drop it") and a pixel lock above ("Let go here for hands-free"), each a 56 pt target.
const HOLD_H = 288,
  HOLD_C = 172; // the big button's centre, from the top of the hold area
files["phone-recording"] = {
  w: 390,
  h: 844,
  dpr: 3,
  html: page(
    "HQ Recording",
    `${chatSky()}
<div class="chat" style="top:134px;bottom:auto;justify-content:flex-start;filter:blur(3px);opacity:.3">
 ${THREAD("voice").slice(2, 4).join("\n ")}
</div>
${roomHeader("voice")}
<div style="position:absolute;inset:0;background:linear-gradient(180deg,transparent 0,rgb(10 22 48 / .45) 20%,rgb(10 22 48 / .93) 48%);z-index:5"></div>
<section class="rec">
 <div class="row" style="justify-content:center;gap:8px;font-size:19px;font-weight:650;font-variant-numeric:tabular-nums"><span class="live">${icon("voice", 32)}</span>${len(secs(MY_REPLY))}</div>
 <div class="row" style="margin-top:14px;padding:8px 14px 8px 8px;border-radius:18px;gap:10px;background:#22375c;box-shadow:inset 0 1px 0 var(--edge);border-left:3px solid #f9b45c">${badge(P("cmo"), 32, 16)}<div class="col" style="gap:1px;min-width:0"><b style="font-size:13px;color:#f9b45c">Replying to CMO</b><span style="font-size:15px;color:var(--tx2)">${ASK}</span></div></div>
 <p class="words">${MY_REPLY.replace("the slow start.", "<span>the slow start.</span>")}</p>
 <div class="livewave">${Array.from({ length: 34 }, (_, i) => `<i style="height:${[10, 18, 30, 22, 40, 26, 14, 34, 46, 30, 18, 24, 38, 50, 28, 16, 36, 44, 22, 12, 30, 40, 26, 18, 10, 22, 34, 16, 8, 12, 6, 8, 5, 4][i]}px;opacity:${i > 27 ? 0.35 : 1}"></i>`).join("")}</div>
 <div class="hold">
  <span class="zone drop" aria-label="Drop it">${icon("close", 32)}</span>
  <span class="zonetx droptx">Let go here<br>to drop it</span>
  <span class="trail">${"<i></i>".repeat(3)}</span>
  <span class="zone free" aria-label="Hands-free">${glyph("lock", 3)}</span>
  <span class="zonetx freetx">Let go here for hands-free</span>
  <span class="ring r2"></span><span class="ring r1"></span>
  <span class="bigtalk yellow">${icon("voice", 48)}</span>
 </div>
 <div class="release">Let go to send</div>
</section>`,
    `.rec{position:absolute;left:0;right:0;bottom:0;padding:0 22px calc(var(--safe-bottom) + 10px);z-index:6}
.live{color:var(--sun)}
.words{font-size:27px;line-height:1.3;font-weight:600;margin:16px 0 8px;text-wrap:pretty;color:#fff}
.words span{color:rgb(238 243 251 / .55)}
.words span:after{content:"";display:inline-block;width:3px;height:28px;margin-left:3px;vertical-align:-4px;border-radius:2px;background:var(--sun)}
.livewave{display:flex;align-items:center;justify-content:center;gap:4px;height:56px}
.livewave i{display:block;width:5px;border-radius:3px;background:var(--sun)}
.hold{position:relative;height:${HOLD_H}px;margin:16px -22px 0}
.hold>*{position:absolute}
.bigtalk{left:${TALK_X - 66}px;top:${HOLD_C - 66}px;width:132px;height:132px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 2px 0 #fffb,0 14px 40px -6px rgb(247 181 69 / .9);z-index:2}
.ring{border-radius:50%;transform:translate(-50%,-50%);left:${TALK_X}px;top:${HOLD_C}px;background:rgb(247 185 85 / .14);box-shadow:inset 0 0 0 2px rgb(247 185 85 / .3)}
.ring.r1{width:166px;height:166px}.ring.r2{width:196px;height:196px;background:rgb(247 185 85 / .07);box-shadow:inset 0 0 0 1.5px rgb(247 185 85 / .16)}
.zone{width:56px;height:56px;display:flex;align-items:center;justify-content:center;color:var(--tx);background:#22375c;box-shadow:inset 0 1px 0 var(--edge),0 0 0 2px rgb(200 211 228 / .35);border-radius:18px}
.zone.drop{left:40px;top:${HOLD_C - 28}px}
.zone.free{left:${TALK_X - 28}px;top:0}
.zonetx{font-size:14px;line-height:1.3;font-weight:600;color:var(--tx2);white-space:nowrap}
.droptx{left:8px;width:120px;top:${HOLD_C + 36}px;text-align:center}
.freetx{right:${390 - (TALK_X - 28) + 12}px;top:${28 - 9}px;text-align:right}
.trail{left:${40 + 56 + 10}px;top:${HOLD_C - 3}px;display:flex;gap:8px}.trail i{display:block;width:6px;height:6px;background:rgb(200 211 228 / .45)}
.release{position:relative;left:${TALK_X - 195}px;text-align:center;font-size:22px;font-weight:700;margin-top:-6px}` + CHATCLOUD,
    "10:02",
  ),
};

// ---------------------------------------------------------------- phone: a private chat with the CTO (Text mode)
{
  const cto = P("cto");
  files["phone-dm"] = {
    w: 390,
    h: 844,
    dpr: 3,
    html: page(
      "HQ CTO",
      `${chatSky(29)}
<div class="chat" style="bottom:${CHAT_BOTTOM}px">
 <div class="stamp">10:14 PM</div>
 ${mine([{ t: "What broke earlier?" }], "text")}
 ${run(cto, [{ t: "Honestly, my fault." }, { t: "My change made the chat give up too fast when it got busy." }, { t: "Undid it in 10 minutes, then fixed it properly." }], "text")}
 ${mine([{ t: "Will it happen again?" }], "text")}
 ${run(cto, [{ t: "Shouldn't. A new check catches it first.", react: myReact }, { t: "Want a heads-up on small stuff too?" }], "text")}
 <div class="chips" style="padding-left:46px">
  <span class="chip">Yes, always</span><span class="chip">Only big stuff</span>
 </div>
</div>
<header class="top">
  ${backBtn}
  ${badge(cto, 44, 32)}
  <div class="col" style="flex:1;min-width:0">
   <h1 class="serif">CTO</h1>
   <div class="sub">${glyph("lock", 2, "color:var(--tx2)")}Just you two</div>
  </div>
  ${modeSwitch("text")}
</header>
${composer}`,
      `.run .who{display:none}.chat .stamp{margin-bottom:4px}`,
      "10:15",
    ),
  };
}

// ---------------------------------------------------------------- the dock
const PLACES: [string, string, string?][] = [
  ["home", "Home"],
  ["chat", "Room", String(NEW_COUNT)],
  ["team", "Team"],
  ["shift", "Work"],
  ["more", "More"],
];
const dock = (on: string) =>
  `<nav class="dock">${PLACES.map(([ic, n, dot]) => `<a class="${n === on ? "on" : ""}">${ic === "home" ? `<span style="height:32px;display:flex;align-items:flex-end">${sunMark(2, true)}</span>` : icon(ic, 32)}${n}${dot ? `<span class="dot">${dot}</span>` : ""}</a>`).join("")}</nav>`;
/** The thumb zone above the dock: Type and the yellow Talk, 8 px clear of the dock. */
const DOCK_TOP_FROM_BOTTOM = SAFE_BOTTOM + 72;
const homeTalk = (label = "Hold to talk") => `<div class="talkrow" style="bottom:${DOCK_TOP_FROM_BOTTOM + 8}px">
  <span class="typebtn glass">${icon("edit", 32)}Type</span>
  <span class="holdtalk yellow">${icon("voice", 32)}${label}</span>
</div>`;

// ---------------------------------------------------------------- phone: home
{
  // the sun sits centred on the horizon in clear sky: 24 px of open sky over its top ray, clear of both cards
  const HZ = Number(process.env.HZ ?? 370),
    SUN_S = 3;
  files["phone-home"] = {
    w: 390,
    h: 844,
    dpr: 3,
    html: page(
      "HQ Home",
      `<main style="position:absolute;inset:0;overflow:hidden;background:linear-gradient(180deg,#132241 0%,#233c6e ${HZ - 80}px,#3a5a8f ${HZ}px,#22365e ${HZ}px,#152643 ${HZ + 110}px,#13213f 100%)">
 ${stars(5, HZ - 10, 320, 0.07)}
 <div style="position:absolute;left:0;right:0;top:${HZ}px;height:2px;background:rgb(255 255 255 / .55);box-shadow:0 0 14px rgb(255 255 255 / .35)"></div>
 <div class="avoid" style="position:absolute;left:${195 - 13 * SUN_S - 24}px;top:${HZ - 14 * SUN_S - 8}px;width:${26 * SUN_S + 48}px;height:${14 * SUN_S + 8}px"></div>
 ${sunOnHorizon(195 - 13 * SUN_S, HZ, SUN_S, 2)}
 <div class="row" style="position:absolute;left:20px;right:16px;top:${SAFE_TOP}px;height:44px;justify-content:space-between">
  <span class="sample">Sample data</span>${me(44)}
 </div>
 <div style="position:absolute;left:20px;right:16px;top:${SAFE_TOP + 48}px">
  <h1 class="serif avoid" style="font-size:36px;line-height:1.1;width:max-content">1 thing needs you</h1>
  <div class="avoid" style="font-size:18px;color:var(--tx2);margin:6px 0 0 2px;width:max-content">The rest can wait till morning.</div>
 </div>
 <div class="glass catch" style="position:absolute;left:14px;right:14px;top:${SAFE_TOP + 124}px">
  <div class="row" style="gap:12px">
   <span class="play" style="width:52px;height:52px">${glyph("play", 3, "margin-left:4px")}</span>
   <div class="col" style="flex:1;gap:2px">
    <b style="font-size:19px;font-weight:650">Hear the catch-up</b>
    <span class="row" style="gap:6px;font-size:14px;color:var(--tx2);font-weight:500">${icon("flag", 16)}COO · ${CATCH_LEN}</span>
   </div>
   ${wave(12, 0, 0.9)}
  </div>
  <div style="font-size:15px;line-height:1.35;color:var(--tx);margin:8px 2px 0">${CATCH_LINE}</div>
 </div>
 <div style="position:absolute;left:12px;right:12px;top:${HZ + 8}px">
  ${decision({ cls: "homecloud", q: 19, th: [74, 80, 58], h: 46, f: 16.5, who: true })}
 </div>
 ${homeTalk()}
 ${dock("Home")}
</main>`,
      cloudCss(".homecloud", 2.5, 16) + `.homecloud .in{padding:2px 0 2px}.homecloud .thumb{margin:10px 2px 0 0}.homecloud .sayit{margin-top:8px}.catch{padding:10px 16px 12px 10px;border-radius:28px}`,
    ),
  };
}

// ---------------------------------------------------------------- phone: team (the family tree; names only here)
// You at the top, the COO under you, the heads hanging off one spine. A tap on a card opens that head's team (the
// CTO's is open), and the talk row at the thumb turns into "Talk to Priya" while it is. Initials stay whole: the
// department icon sits beside the title, never on the circle. The lines are drawn after layout, so they always meet.
{
  const open = "cto";
  const head = (p: Person) => {
    const isOpen = p.key === open;
    const top = `<div class="hrow">
      ${initials(p.name, 38, p.hue)}
      <div class="col" style="flex:1;min-width:0;gap:1px"><b>${p.name}</b><span class="t">${icon(p.icon, 16)}${p.title}</span></div>
      ${p.team ? `<span style="color:var(--tx2)">${icon(isOpen ? "caretUp" : "caretDown", 16)}</span>` : `<span style="width:16px"></span>`}
    </div>`;
    if (!isOpen) return `<div class="branch">${top}</div>`;
    return `<div class="branch"><div class="opened">${top}
      <div class="members">${p.team!.map((n) => `<span class="col" style="align-items:center;gap:2px;width:58px">${initials(n, 34, p.hue)}<span style="font-size:13.5px;font-weight:600;color:var(--tx2)">${n.split(" ")[0]}</span></span>`).join("")}</div>
      </div></div>`;
  };
  files["phone-team"] = {
    w: 390,
    h: 844,
    dpr: 3,
    html: page(
      "HQ Team",
      `<div style="position:absolute;inset:0;background:linear-gradient(180deg,#132241 0%,#1b3160 50%,#22365e 100%)"></div>
${stars(41, 104, 70, 0.1, 58)}
<svg id="lines" style="position:absolute;left:0;top:0;z-index:1" width="390" height="844" aria-hidden="true"></svg>
<div class="row" style="position:absolute;left:16px;top:${SAFE_TOP}px;height:44px;gap:10px">${icon("team", 32)}<h1 class="serif" style="font-size:30px">Team</h1></div>
<div style="position:absolute;left:12px;right:12px;top:${SAFE_TOP + 48}px;z-index:2" class="col">
 <div class="lead you" style="align-self:flex-start">${me(38, "#f7b955", 3)}<div class="col"><b>You</b><span>CEO</span></div></div>
 <div class="lead coo" style="align-self:flex-start;margin-top:16px">${initials(COO.name, 38, COO.hue, "rgb(255 255 255 / .45)")}<div class="col"><b>${COO.name}</b><span class="row" style="gap:6px">${icon(COO.icon, 16)}COO</span></div></div>
 <div class="col tree" style="gap:3px;margin-top:8px">${HEADS.map(head).join("")}</div>
</div>
<script>document.fonts.ready.then(()=>requestAnimationFrame(()=>{
 const c=e=>{const r=e.getBoundingClientRect();return{x:r.left+r.width/2,top:r.top,bottom:r.bottom,y:r.top+r.height/2}};
 const you=c(document.querySelector(".lead.you img")),coo=c(document.querySelector(".lead.coo .ini"));
 const heads=[...document.querySelectorAll(".tree .hrow")].map(e=>({row:e.getBoundingClientRect(),ini:c(e.querySelector(".ini"))}));
 const X=Math.round(you.x)-1,st='stroke="rgb(200 220 255 / .45)" stroke-width="2" fill="none"';
 let d='<path '+st+' d="M'+X+' '+(you.bottom+3)+' V'+(coo.top-3)+'"/>';
 const last=heads[heads.length-1].ini.y;
 d+='<path '+st+' d="M'+X+' '+(coo.bottom+3)+' V'+last+'"/>';
 for(const h of heads){const y=Math.round(h.ini.y);d+='<path '+st+' d="M'+X+' '+y+' H'+(h.row.left)+'"/>';}
 document.getElementById("lines").innerHTML=d;document.body.dataset.lines="1";}))</script>
<div style="position:absolute;left:0;right:0;bottom:0;height:${DOCK_TOP_FROM_BOTTOM + 8 + 60 + 12}px;background:linear-gradient(180deg,rgb(30 48 85 / 0),rgb(30 48 85 / .96) 12px);z-index:5"></div>
<div class="talkrow" style="bottom:${DOCK_TOP_FROM_BOTTOM + 8}px">
  <span class="holdtalk yellow">${icon("voice", 32)}Talk to Priya</span>
  <span class="typebtn glass" style="padding:0 20px 0 14px;color:var(--tx)">${icon("chat", 24)}Message</span>
</div>
${dock("Team")}`,
      `.lead{display:flex;align-items:center;gap:10px;padding:3px 16px 3px 3px;border-radius:999px;background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring)}
.lead b{font-size:16.5px;font-weight:650;line-height:1.2}.lead .col>span{font-size:14px;color:var(--tx2)}
.lead.you{box-shadow:inset 0 1px 0 var(--edge),0 0 0 1.5px rgb(247 185 85 / .55)}
.branch{position:relative;padding-left:44px}
.hrow{display:flex;align-items:center;gap:12px;min-height:44px;padding:3px 14px 3px 3px;border-radius:24px;background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring)}
.hrow b{font-size:16px;font-weight:650;line-height:1.2}.hrow .t{display:flex;align-items:center;gap:6px;font-size:13.5px;color:var(--tx2);line-height:1.25;white-space:nowrap}
.opened{padding:0 0 8px;border-radius:24px;background:rgb(52 76 118 / .9);box-shadow:inset 0 1px 0 var(--edge),0 0 0 2px #f7b955}
.opened .hrow{background:transparent;box-shadow:none}
.opened .members{display:flex;gap:6px;padding:2px 12px 0 12px}`,
    ),
  };
}

// ---------------------------------------------------------------- laptop: home (secondary: the same story, and a glance at the room)
// The rail starts with the LifeFlow sun (the Home tab itself, named, as on the app's laptop rail). The story column sits
// left, a slim "Tonight in the room" column on the right shows the newest messages, and the sun rests on the horizon
// 48 px under the talk bar, so the sky holds the content instead of empty water.
{
  const W = 1440,
    H = 900;
  const L = 172,
    COLW = 680,
    RL = 912,
    RW = 420;
  const HZ = 804,
    SUN_S = 6;
  const SUN_X = L + COLW / 2 - 13 * SUN_S;
  // the room column ends level with the talk bar and is as tall as what it shows
  const ROOM_BOTTOM = 647;
  const lapRun = (p: Person, msgs: Msg[]) =>
    `<div class="run">${badge(p, 34, 32)}<div class="stack"><div class="who" style="color:${p.hue}">${p.title}</div>${msgs.map((m, i) => bubble(m, i, msgs.length, "text", false)).join("")}</div></div>`;
  files["laptop-home"] = {
    w: W,
    h: H,
    dpr: 2,
    html: page(
      "HQ Home",
      `<main style="position:absolute;inset:0;overflow:hidden;background:linear-gradient(180deg,#14234a 0%,#1d3466 55%,#3a5a8f ${HZ}px,#22365e ${HZ}px,#152643 100%)">
 ${stars(11, HZ - 14, 420, 0.025)}
 <div class="avoid" style="position:absolute;left:${SUN_X - 40}px;top:${HZ - 14 * SUN_S - 16}px;width:${26 * SUN_S + 80}px;height:${14 * SUN_S + 16}px"></div>
 <div style="position:absolute;left:0;right:0;top:${HZ}px;height:2px;background:rgb(255 255 255 / .55);box-shadow:0 0 14px rgb(255 255 255 / .35)"></div>
 ${sunOnHorizon(SUN_X, HZ, SUN_S, 4)}
</main>
<nav class="rail">
 <a class="on sunmark">${sunMark(2, true)}Home</a>
 ${PLACES.filter(([, n]) => n !== "Home")
   .map(([ic, n, dot]) => `<a>${icon(ic, 32)}${n}${dot ? `<span class="dot" style="left:56px;top:0">${dot}</span>` : ""}</a>`)
   .join("")}
</nav>
<div class="row" style="position:absolute;top:24px;right:28px;gap:14px"><span class="sample">Sample data</span>${me(52)}</div>
<section class="col" style="position:absolute;left:${L}px;width:${COLW}px;top:56px">
 <h1 class="serif" style="font-size:52px;line-height:1.05">1 thing needs you</h1>
 <div style="font-size:20px;margin:8px 0 18px 4px;color:var(--tx2)">The rest can wait till morning.</div>
 <div class="glass catch" style="border-radius:30px;padding:12px 22px 14px 12px">
  <div class="row" style="gap:14px">
   <span class="play" style="width:54px;height:54px">${glyph("play", 3, "margin-left:4px")}</span>
   <div class="col" style="flex:1;gap:2px"><b style="font-size:20px;font-weight:650">Hear the catch-up</b><span class="row" style="gap:6px;font-size:15px;color:var(--tx2);font-weight:500">${icon("flag", 16)}COO · ${CATCH_LEN}</span></div>
   ${wave(16)}
  </div>
  <div style="font-size:16px;color:var(--tx);margin:10px 4px 0">${CATCH_LINE}</div>
 </div>
 <div style="margin-top:20px">${decision({ cls: "lapcloud", q: 23, th: [100, 108, 80], h: 50, f: 17, who: true, inline: true })}</div>
 <div class="glass row lapbar" style="margin-top:18px;height:76px;border-radius:999px;padding:0 8px 0 22px;gap:12px">
  ${icon("edit", 32)}<span style="flex:1;font-size:19px;color:var(--tx2)">Type to the team…</span>
  <span class="yellow row" style="height:60px;padding:0 30px 0 22px;border-radius:999px;gap:10px;font:700 20px Geist">${icon("voice", 32)}Hold to talk</span>
 </div>
</section>
<section class="roomcol glass" style="position:absolute;left:${RL}px;width:${RW}px;bottom:${H - ROOM_BOTTOM}px">
 <div class="row" style="gap:10px;padding:0 4px">${icon("chat", 32)}<div class="col" style="flex:1"><h2 class="serif" style="font-size:22px;line-height:1.15">Tonight in the room</h2><span style="font-size:14px;color:var(--tx2);font-weight:500">${NEW_COUNT} new since you looked</span></div></div>
 <div class="chat" style="position:static;padding:0;margin-top:16px;gap:8px">
  <div class="run">${badge(P("cmo"), 34, 32)}<div class="stack"><div class="who" style="color:${P("cmo").hue}">CMO</div><div class="b first last tx">${withSpeaker(`${ASK_TITLE} ${ASK}`)}<span class="needs">Waiting on your answer</span></div></div></div>
  ${lapRun(P("ai"), NIGHT.training)}
  ${lapRun(P("cto"), NIGHT.cto)}
  ${writingLine(COO).replace(badge(COO, 38, 32), badge(COO, 34, 32))}
 </div>
 <span class="openroom">Open the room</span>
</section>`,
      `.rail{position:absolute;left:0;top:0;bottom:0;width:104px;display:flex;flex-direction:column;align-items:center;gap:16px;padding-top:26px;z-index:3;
 background:rgb(16 28 56 / .55);box-shadow:inset -1px 0 0 rgb(255 255 255 / .06)}
.rail a{position:relative;display:flex;flex-direction:column;align-items:center;gap:7px;width:96px;padding:8px 0;font-size:14px;font-weight:500;color:var(--tx2)}
.rail a.on{color:var(--tx);font-weight:600}.rail a.on:before{content:"";position:absolute;left:-4px;top:2px;bottom:2px;width:3px;border-radius:3px;background:var(--ac)}
.rail a.sunmark{padding:12px 0 8px;gap:8px}
.lapcloud .in{padding:4px 0 6px}.lapcloud .sayit{justify-content:flex-start;margin-top:12px;font-size:16px}
.roomcol{padding:18px 18px 18px;border-radius:30px;display:flex;flex-direction:column}
.roomcol .run .stack{max-width:336px}.roomcol .run .stack>.b,.roomcol .run .bw>.b{max-width:340px}.roomcol .needs{display:flex;align-items:center;gap:6px;margin-top:6px;font-size:13.5px;font-weight:650;color:var(--sun)}.roomcol .b{font-size:16px;padding:9px 14px 10px}.roomcol .b.reacted{padding-bottom:18px}.roomcol .who{font-size:12.5px}
.openroom{align-self:stretch;margin-top:18px;height:48px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:600;color:var(--tx);box-shadow:inset 0 0 0 2px rgb(125 179 242 / .7)}` +
        cloudCss(".lapcloud", 3, 24),
      false,
    ),
  };
}
// ---------------------------------------------------------------- render + checks
const only = process.argv[2];
const words: Record<string, number> = {};
const report: Record<string, unknown> = {};
const browser = await chromium.launch({ args: ["--no-sandbox"] });
// Team belongs to another designer this round: its page is still defined above, but this build never writes or renders it.
const HANDS_OFF = new Set(["phone-team"]);
for (const [name, f] of Object.entries(files)) {
  if (HANDS_OFF.has(name)) continue;
  const file = resolve(OUT, name + ".html");
  writeFileSync(file, f.html);
  if (only && !name.includes(only)) continue;
  const ctx = await browser.newContext({ viewport: { width: f.w, height: f.h }, deviceScaleFactor: f.dpr });
  const p = await ctx.newPage();
  await p.goto("file://" + file);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForLoadState("networkidle");
  if (f.html.includes('id="stars"')) await p.waitForFunction(() => document.body.dataset.stars === "1");
  if (f.html.includes('id="lines"')) await p.waitForFunction(() => document.body.dataset.lines === "1");
  words[name] = await p.evaluate(() => document.body.innerText.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length);
  // what a reader would trip on: a chat item cut by the header or the composer, cut text, small or low tap targets,
  // and anything lying over the initials on Team
  report[name] = await p.evaluate(() => {
    const out: string[] = [];
    const head = document.querySelector("header.top")?.getBoundingClientRect();
    const talk = document.querySelector(".talkrow")?.getBoundingClientRect();
    if (head) {
      const items = [...document.querySelectorAll(".chat > *")].map((e) => e.getBoundingClientRect());
      const cut = items.find((r) => r.top < head.bottom && r.bottom > head.top);
      if (cut) out.push(`item cut by header: top ${Math.round(cut.top)} bottom ${Math.round(cut.bottom)} header ${Math.round(head.bottom)}`);
      const lastB = Math.max(...items.map((r) => r.bottom));
      out.push(`chat ${Math.round(Math.min(...items.map((r) => r.top)))}..${Math.round(lastB)} (header ${Math.round(head.bottom)}, composer ${talk ? Math.round(talk.top) : "-"})`);
    }
    for (const e of document.querySelectorAll(".t,.who,b,h1,.vt,.q span"))
      if ((e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1) out.push(`cut text: ${(e as HTMLElement).innerText}`);
    for (const e of document.querySelectorAll(".btn,.chip,.holdtalk,.typebtn,.dock a,.round,.hz span,.newpill,.sayit")) {
      const r = e.getBoundingClientRect();
      if (r.height < 44) out.push(`small target ${Math.round(r.height)}: ${(e as HTMLElement).innerText}`);
      if (innerWidth < 500 && r.bottom > 810) out.push(`below 810 (${Math.round(r.bottom)}): ${(e as HTMLElement).innerText}`);
      if (innerWidth < 500 && r.top < 59) out.push(`above 59 (${Math.round(r.top)}): ${(e as HTMLElement).innerText}`);
      if (r.right > innerWidth || r.left < 0) out.push(`off screen: ${(e as HTMLElement).innerText}`);
    }
    const bar = document.querySelector(".lapbar")?.getBoundingClientRect();
    const sun = [...document.querySelectorAll("main svg.px")].map((e) => e.getBoundingClientRect()).sort((x, y) => y.width - x.width)[0];
    if (bar && sun) out.push(`talk bar ends ${Math.round(bar.bottom)}, sun starts ${Math.round(sun.top)} (gap ${Math.round(sun.top - bar.bottom)})`);
    const roomcol = document.querySelector(".roomcol")?.getBoundingClientRect();
    if (roomcol) out.push(`room column ${Math.round(roomcol.top)}..${Math.round(roomcol.bottom)}`);
    const cloud = document.querySelector(".homecloud,.lapcloud")?.getBoundingClientRect();
    if (cloud && talk) out.push(`cloud ends ${Math.round(cloud.bottom)}, talk starts ${Math.round(talk.top)}`);
    const tree = document.querySelector(".tree")?.getBoundingClientRect();
    if (tree) out.push(`tree ends ${Math.round(tree.bottom)}, talk starts ${Math.round(talk!.top)}`);
    return out;
  });
  // headless Chromium now and then fails a capture of a blurred page; one retry is enough
  await p.screenshot({ path: resolve(OUT, name + ".png") }).catch(() => p.waitForTimeout(500).then(() => p.screenshot({ path: resolve(OUT, name + ".png") })));
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(words));
console.log(JSON.stringify(report, null, 1));
