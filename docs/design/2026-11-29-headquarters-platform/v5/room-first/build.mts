// HQ v5, direction "Room first": Home IS the meeting room, in the app's own language.
// Run from the repo root: npx tsx docs/design/2026-11-29-headquarters-platform/v5/room-first/build.mts
// Pixel icons, the cloud tile and the sky colours come straight from the app's code; people are the real portraits in ../people. All data is made up.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COLOR, MONO, PIXEL_PALETTE, SOFT } from "../../../../../src/components/pixel/art";
import { COMPANIONS } from "../../../../../src/lib/companions";
import { pixels } from "../../../../../src/components/day-clock/companion";
import { CLOUD_PALETTES, CLOUD_TEXT } from "../../../../../src/components/skylings/cloud-tile";

const OUT = dirname(fileURLToPath(import.meta.url));
const FONTS = "../../fonts";
const INK = "#262320";

// ---------------------------------------------------------------- pixel helpers
type Rows = readonly string[];
function rowsSvg(layers: { rows: Rows; mono?: boolean }[], px: number, cls = "") {
  let d = "";
  for (const { rows, mono } of layers)
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === ".") continue;
        const fill = mono ? "currentColor" : ch === "k" ? INK : (PIXEL_PALETTE[ch] ?? "currentColor");
        d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`;
      }
    });
  return `<svg class="px ${cls}" width="${px}" height="${px}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}

/** New 16 x 16 icons in the app's style (ink outline, base, shade, highlight), for things the app doesn't have yet. */
function drawIcon(layers: ((set: (x: number, y: number, c: string) => void) => void)[]): string[] {
  const g: string[][] = Array.from({ length: 16 }, () => Array(16).fill("."));
  for (const layer of layers) {
    const own: string[][] = Array.from({ length: 16 }, () => Array(16).fill("."));
    layer((x, y, c) => {
      if (x >= 0 && y >= 0 && x < 16 && y < 16) own[y][x] = c;
    });
    // this layer's own ink edge, painted over whatever is behind it
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        if (own[y][x] === "." && [own[y]?.[x - 1], own[y]?.[x + 1], own[y - 1]?.[x], own[y + 1]?.[x]].some((c) => c && c !== "." && c !== "k"))
          g[y][x] = "k";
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
      for (const [x, y] of [[5, 4], [4, 5], [3, 6], [4, 7], [5, 8], [10, 4], [11, 5], [12, 6], [11, 7], [10, 8]]) s(x, y, "b");
      for (const [x, y] of [[8, 4], [8, 5], [7, 6], [7, 7], [6, 8]]) s(x, y, "y");
      s(7, 11, "S");
      s(8, 11, "S");
      for (let x = 5; x <= 10; x++) s(x, 12, x >= 9 ? "S" : "s");
    },
  ]),
  chip: drawIcon([
    (s) => {
      for (const p of [5, 8, 10]) {
        s(p, 1, "k"), s(p, 2, "k"), s(p, 13, "k"), s(p, 14, "k"), s(1, p, "k"), s(2, p, "k"), s(13, p, "k"), s(14, p, "k");
      }
      for (let y = 3; y <= 12; y++) for (let x = 3; x <= 12; x++) s(x, y, x === 12 || y === 12 ? "B" : "b");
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
  team: drawIcon([
    (s) => {
      for (const cx of [3, 12]) {
        for (let y = 2; y <= 5; y++) for (let x = cx - 1; x <= cx + 2; x++) s(x, y, x === cx + 2 ? "P" : "p");
        for (let y = 7; y <= 11; y++) for (let x = cx - 2; x <= cx + 3; x++) if (!(y === 7 && (x === cx - 2 || x === cx + 3))) s(x, y, "B");
      }
    },
    (s) => {
      for (let y = 4; y <= 8; y++) for (let x = 6; x <= 9; x++) if (!((y === 4 || y === 8) && (x === 6 || x === 9))) s(x, y, x === 9 ? "P" : "p");
      s(7, 5, "w");
      for (let y = 10; y <= 14; y++) for (let x = 4; x <= 11; x++) if (!(y === 10 && (x === 4 || x === 11))) s(x, y, x >= 10 || y === 14 ? "B" : "b");
      s(5, 11, "w");
    },
  ]),
  feedback: drawIcon([
    (s) => {
      for (let y = 2; y <= 10; y++) for (let x = 1; x <= 14; x++) if (!((y === 2 || y === 10) && (x === 1 || x === 14))) s(x, y, x === 14 || y === 10 ? "R" : "r");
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
  moon: drawIcon([
    (s) => {
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          const a = (x - 7.5) ** 2 + (y - 8) ** 2 <= 36;
          const b = (x - 11) ** 2 + (y - 5.5) ** 2 <= 26;
          if (a && !b) s(x, y, x + y > 15 ? "L" : "l");
        }
      s(3, 6, "w");
      s(3, 7, "w");
    },
  ]),
};

/** Any icon by name: the app's own (COLOR, MONO, SOFT) or one of the new ones above. */
function icon(name: string, px = 32, cls = "") {
  if (name in NEW) return rowsSvg([{ rows: NEW[name] }], px, cls);
  if (name in MONO) return rowsSvg([{ rows: (MONO as any)[name], mono: true }], px, cls);
  const layers: { rows: Rows }[] = [{ rows: (COLOR as any)[name] }];
  if ((SOFT as any)[name]) layers.push({ rows: (SOFT as any)[name] });
  return rowsSvg(layers, px, cls);
}

/** A skyling from the app (only for the video thumbnail: it's the app's star in the video). */
function skyling(key: string, pose: any, size: number) {
  const info = COMPANIONS.find((c) => c.key === key)!;
  const body = pixels(info, pose, 1, false)
    .map(([x, y, c]: any) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`)
    .join("");
  return `<svg class="px" width="${size}" height="${size}" viewBox="0 0 24 24" shape-rendering="crispEdges">${body}</svg>`;
}

// ---------------------------------------------------------------- the LifeFlow sun mark, low on the horizon
// The logo's half sun rising out of the water, drawn on its own pixel grid in the icons' style.
// Day: eyes open. Night: asleep (closed eyes), the company's lights are low.
function sunMark(s: number, night: boolean) {
  const W = 26, H = 14, cx = 12.5, cy = 13.6, r = 8.7;
  const g: (string | null)[][] = Array.from({ length: H }, () => Array(W).fill(null));
  const inside = (x: number, y: number) => y <= 13 && (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (inside(x, y)) {
        const d = Math.hypot(x - cx, y - cy);
        g[y][x] = x > cx + 3 && d > r - 2.2 ? "#f5a524" : y > 10 ? "#ffc23d" : "#ffd25e";
      }
  // highlight on the upper left of the dome
  for (const [x, y] of [[8, 6], [9, 5], [10, 5], [7, 7]]) g[y][x] = "#fff1d2";
  const out = g.map((row) => [...row]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (!g[y][x] && [g[y]?.[x - 1], g[y]?.[x + 1], g[y - 1]?.[x], g[y + 1]?.[x]].some(Boolean)) out[y][x] = INK;
  for (let x = 0; x < W; x++) if (out[13][x] === INK) out[13][x] = null; // the water cuts the bottom
  // face
  const eye = night
    ? [[8, 9], [9, 10], [10, 10], [11, 9], [14, 9], [15, 10], [16, 10], [17, 9]]
    : [[9, 9], [10, 9], [9, 10], [10, 10], [15, 9], [16, 9], [15, 10], [16, 10]];
  for (const [x, y] of eye) out[y][x] = INK;
  if (!night) out[9][9] = "#ffffff", out[9][15] = "#ffffff";
  for (const [x, y] of [[6, 11], [7, 11], [18, 11], [19, 11]]) out[y][x] = "#f08a78";
  // rays
  const rays: [number, number, string][] = [
    [12, 0, "#ffdc6e"], [13, 0, "#ffdc6e"], [12, 1, "#f9a63a"], [13, 1, "#f9a63a"],
    [4, 2, "#ffdc6e"], [5, 2, "#f9a63a"], [20, 2, "#f9a63a"], [21, 2, "#ffdc6e"],
    [0, 7, "#ffdc6e"], [1, 7, "#f9a63a"], [24, 7, "#f9a63a"], [25, 7, "#ffdc6e"],
  ];
  let d = "";
  for (const [x, y, c] of rays) d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (out[y][x]) d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${out[y][x]}"/>`;
  return `<svg class="px" width="${W * s}" height="${H * s}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}
/** The sun mark set on the horizon with its glow and its light on the water. */
function sunOnHorizon(left: number, hz: number, s: number, night: boolean) {
  const w = 26 * s, h = 14 * s;
  let refl = "";
  for (let i = 0; i < 6; i++) {
    const lw = w * (0.62 - i * 0.09);
    refl += `<span style="position:absolute;left:${left + (w - lw) / 2}px;top:${hz + 10 + i * 13}px;width:${lw}px;height:3px;border-radius:2px;background:#ffc23d;opacity:${(night ? 0.34 : 0.5) - i * 0.05}"></span>`;
  }
  return `<div style="position:absolute;left:${left - w * 0.6}px;top:${hz - h * 1.6}px;width:${w * 2.2}px;height:${h * 2.6}px;border-radius:50%;background:radial-gradient(closest-side,${night ? "rgb(255 194 61 / .30)" : "rgb(255 236 180 / .75)"},transparent)"></div>
  <div style="position:absolute;left:${left}px;top:${hz - h + 1}px">${sunMark(s, night)}</div>${refl}`;
}

// ---------------------------------------------------------------- people (sample data)
// Real portraits for the COO and the heads; the owner's own photo. Pixel art never draws a person.
const PEOPLE = "../people";
type Head = { name: string; title: string; short: string; icon: string; file: string; team?: string[] };
const COO: Head = { name: "Maya Lin", title: "COO", short: "COO", icon: "flag", file: "coo-maya-lin" };
const HEADS: Head[] = [
  { name: "Victor Hale", title: "CFO", short: "CFO", icon: "money", file: "cfo-victor-hale", team: ["Ruth Kim"] },
  { name: "Owen Park", title: "Chief Product Officer", short: "Product", icon: "idea", file: "cpo-owen-park", team: ["Nina Brooks", "Ethan Ross"] },
  { name: "Priya Shah", title: "CTO", short: "CTO", icon: "code", file: "cto-priya-shah", team: ["Sam Ortiz", "Leo Chen", "Ava Kim", "Ben Carter"] },
  { name: "Grace Moreno", title: "Quality and Security Manager", short: "Quality", icon: "shield", file: "quality-grace-moreno", team: ["Tara Nguyen", "Daniel Ross", "Hannah Wolfe"] },
  { name: "Kenji Mori", title: "Chief AI Officer", short: "AI", icon: "chip", file: "caio-kenji-mori", team: ["Sofia Alvarez", "Ezra Lane", "Mina Patel"] },
  { name: "Chloe Dubois", title: "CMO", short: "CMO", icon: "megaphone", file: "cmo-chloe-dubois", team: ["Marcus Hill", "Zoe Adams", "Jade Morgan", "Liam Foster"] },
  { name: "Rosa Delgado", title: "Customer Feedback Manager", short: "Feedback", icon: "feedback", file: "feedback-rosa-delgado", team: ["Noah Price"] },
  { name: "Aaron Blake", title: "Head of Research", short: "Research", icon: "find", file: "research-aaron-blake" },
];
const BY = (short: string) => [COO, ...HEADS].find((p) => p.short === short)!;
const photo = (file: string, size: number, ring = "rgb(255 255 255 / .45)", w = 2) =>
  `<img src="${PEOPLE}/${file}-avatar.webp" width="${size}" height="${size}" alt="" style="display:block;flex:none;border-radius:50%;object-fit:cover;box-shadow:0 0 0 ${w}px ${ring},0 8px 20px -10px #000a">`;
const me = (size: number, ring?: string, w?: number) => photo("ceo-you", size, ring, w);
// initials for the people below the heads: calm circles in the app's soft colours (never green)
const SOFTS = ["#8fb9ee", "#ffdc6e", "#f7c1b0", "#b3a6ee", "#fff1d2", "#f9c98a", "#c9dcf6"];
const initials = (name: string, size: number, i: number) =>
  `<span style="width:${size}px;height:${size}px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:${SOFTS[i % SOFTS.length]};color:${INK};font:700 ${Math.round(size * 0.36)}px Geist;letter-spacing:.04em;box-shadow:0 0 0 2px rgb(255 255 255 / .35)">${name
    .split(" ")
    .map((w) => w[0])
    .join("")}</span>`;
// ---------------------------------------------------------------- the sky
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}
/** Stars, little pixel sparkles and the water's dashes, as one SVG behind the scene. */
function skyDeco(w: number, h: number, horizon: number, night: boolean, seed = 7, keepOut: [number, number, number, number][] = []) {
  const r = rng(seed);
  let s = "";
  const free = (x: number, y: number) => !keepOut.some(([a, b, c, d]) => x > a && x < c && y > b && y < d);
  if (night) {
    for (let i = 0; i < 90; i++) {
      const x = r() * w, y = r() * (horizon - 20);
      if (!free(x, y)) continue;
      const big = r() > 0.85;
      s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${big ? 3 : 2}" height="${big ? 3 : 2}" fill="#fff" opacity="${(0.35 + r() * 0.55).toFixed(2)}"/>`;
    }
    for (let i = 0; i < 9; i++) {
      const x = Math.round(r() * w), y = Math.round(r() * (horizon - 60));
      if (!free(x, y)) continue;
      s += `<g fill="#fff" opacity=".85"><rect x="${x - 4}" y="${y}" width="10" height="2"/><rect x="${x}" y="${y - 4}" width="2" height="10"/></g>`;
    }
  }
  // water
  for (let i = 0; i < 46; i++) {
    const x = r() * w, y = horizon + 10 + r() * (h - horizon - 20), len = 14 + r() * 46;
    s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${len.toFixed(0)}" height="2" fill="${night ? "#ffffff" : "#1d4f8f"}" opacity="${night ? 0.1 : 0.1}"/>`;
  }
  if (night)
    for (let i = 0; i < 14; i++) {
      const x = r() * w, y = horizon + 8 + r() * (h - horizon - 16);
      s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="2" height="2" fill="#fff" opacity=".35"/>`;
    }
  return `<svg class="deco" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${s}</svg>`;
}
/** A yellow four-point pixel sparkle, like the ones on Today's sky. */
const sparkle = (x: number, y: number, size = 20) =>
  `<svg class="px" style="position:absolute;left:${x}px;top:${y}px" width="${size}" height="${size}" viewBox="0 0 9 9" shape-rendering="crispEdges"><g fill="#f7b955"><rect x="4" y="0" width="1" height="9"/><rect x="0" y="4" width="9" height="1"/><rect x="3" y="2" width="3" height="5"/><rect x="2" y="3" width="5" height="3"/></g><rect x="4" y="3" width="1" height="1" fill="#fff1d2"/></svg>`;

// ---------------------------------------------------------------- the pixel cloud (the app's cloud tile, drawn bigger)
// The same drawing as components/skylings/cloud-tile.ts, at 3 screen pixels a drawn pixel so the decision reads big.
const CW = 48, CH = 21, CTOP = 9, CBOT = 5, SCALE = 3;
const SHAPE = { puffs: [[11, 8, 6.3], [19.5, 9, 4.2], [38, 9.5, 3.6]] as [number, number, number][], left: 26, right: 14 };
function cloudTile(c: { ink: string; body: string; shade: string }) {
  const inBody = (x: number, y: number) => {
    const x0 = 1, x1 = CW - 2, y0 = CTOP, y1 = CH - 2, rr = 3.2;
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
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (g[y][x] === "." && [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some((ch) => ch !== ".")) out[y][x] = "k";
  const fill: Record<string, string> = { k: c.ink, w: c.body, s: c.shade };
  let rects = "";
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (out[y][x] !== ".") rects += `<rect x='${x}' y='${y}' width='1' height='1' fill='${fill[out[y][x]]}'/>`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${CW}' height='${CH}' viewBox='0 0 ${CW} ${CH}' shape-rendering='crispEdges'>${rects}</svg>`;
  return `url("data:image/svg+xml,${svg.replace(/#/g, "%23")}")`;
}
const CLOUD_NIGHT = cloudTile(CLOUD_PALETTES.tip.night);
const CLOUD_DAY = cloudTile(CLOUD_PALETTES.tip.day);
const CT = CLOUD_TEXT.tip;

// ---------------------------------------------------------------- styles (the app's tokens: night is the soft moonlit blue)
const CSS = `
@font-face{font-family:Fraunces;src:url(${FONTS}/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}/geist-latin.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--ac:#7db3f2;--acs:#233f68;--sun:#f7b955;
 --glass:rgb(42 62 98 / .62);--edge:rgb(255 255 255 / .14);--ring:rgb(255 255 255 / .08);
 --page:#152643;--sky-a:#142451;--sky-b:#233c6e;--sky-c:#3a5a8f;--water:#22365e;--hz:rgb(255 255 255 / .55)}
body.day{--tx:#0f1a2a;--tx2:#36435a;--mu:#5f6b7d;--ac:#2468c4;--acs:#e3eefb;
 --glass:rgb(240 247 255 / .86);--edge:rgb(255 255 255 / .9);--ring:rgb(255 255 255 / .6);
 --page:#f3f6fa;--sky-a:#2a76d0;--sky-b:#6aaae6;--sky-c:#c8e3f8;--water:#c9d8ea;--hz:rgb(255 255 255 / .95)}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);-webkit-font-smoothing:antialiased;letter-spacing:.012em;
 background:linear-gradient(180deg,#14234a 0%,#152643 60%);min-height:100vh;position:relative;overflow:hidden}
body.day{background:linear-gradient(180deg,#a9c6ec 0%,#d7e5f6 30%,#f3f6fa 60%)}
.px{display:block;flex:none;image-rendering:pixelated}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}

/* the rail (laptop), like the app's */
.rail{position:absolute;left:0;top:0;bottom:0;width:104px;display:flex;flex-direction:column;align-items:center;gap:18px;padding-top:34px}
.rail a{position:relative;display:flex;flex-direction:column;align-items:center;gap:7px;width:96px;padding:8px 0;font-size:14px;font-weight:500;color:var(--tx2);text-align:center;line-height:1.2}
.rail a.on{color:var(--tx);font-weight:600}
.rail a.on:before{content:"";position:absolute;left:-4px;top:2px;bottom:2px;width:3px;border-radius:3px;background:var(--ac)}
.corner{position:absolute;top:18px;right:110px;display:flex;align-items:center;gap:14px}
.gear{width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;
 background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring),0 10px 24px -12px #0009}

/* the scene: the sky card with its horizon and water */
.scene{position:absolute;left:212px;right:124px;top:84px;bottom:0;border-radius:34px 34px 0 0;overflow:hidden;
 background:linear-gradient(180deg,var(--sky-a) 0%,var(--sky-b) 55%,var(--sky-c) var(--hzp)),var(--page)}
.scene .deco{position:absolute;left:0;top:0}
.water{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(180deg,var(--water),var(--page) 92%)}
.water:before{content:"";position:absolute;left:0;right:0;top:0;height:2px;background:var(--hz);box-shadow:0 0 14px rgb(255 255 255 / .35)}

/* glass notes: the app's note from the skyling, here from a title */
.note{display:flex;align-items:center;gap:16px;padding:14px 18px 14px 18px;border-radius:26px;background:var(--glass);
 box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring),0 18px 40px -18px #0008;backdrop-filter:blur(18px)}
.note .who{font-size:15px;color:var(--mu);font-weight:500;line-height:1.2}
.note .say{font-size:19px;line-height:1.5;color:var(--tx);font-weight:450}
.note.me{align-self:flex-end;background:var(--acs);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(125 179 242 / .35);padding:10px 12px 10px 22px}
body.day .note.me{background:#dcebfd}
.play{width:44px;height:44px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;color:var(--tx);
 background:rgb(255 255 255 / .1);box-shadow:inset 0 0 0 1.5px rgb(255 255 255 / .25)}
body.day .play{background:#fff;box-shadow:inset 0 0 0 1.5px #c9d3e0}

/* pills */
.pill{display:inline-flex;align-items:center;gap:10px;height:48px;padding:0 20px 0 14px;border-radius:999px;font-size:17px;font-weight:600;color:var(--tx);
 background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring)}
.pill .t{color:var(--mu);font-weight:500}
.listen{display:inline-flex;align-items:center;gap:12px;height:52px;padding:0 22px 0 8px;border-radius:999px;font-size:17px;font-weight:600;color:var(--tx);
 background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring)}
.listen .pb{width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#eef3ff;color:#13213d}
.listen .wave{display:flex;align-items:center;gap:3px}.listen .wave i{display:block;width:3px;border-radius:2px;background:var(--mu)}
.sample{position:absolute;}body.day .sample{color:#f3f8ff;opacity:.9}.sample{font-size:13px;color:var(--mu);opacity:.8;border:1px dashed currentColor;border-radius:8px;padding:2px 9px}

/* the decision: a big pixel cloud with one dark pill */
.cloud{position:relative;filter:drop-shadow(0 6px 0 rgb(10 22 48 / .25))}
.cloud .body{display:block;border-style:solid;border-image-source:${CLOUD_NIGHT};border-image-slice:${CTOP} ${SHAPE.right} ${CBOT} ${SHAPE.left} fill;
 border-image-repeat:stretch;image-rendering:pixelated;border-width:${CTOP * SCALE}px ${SHAPE.right * SCALE}px ${CBOT * SCALE}px ${SHAPE.left * SCALE}px}
body.day .cloud .body{border-image-source:${CLOUD_DAY}}
.cloud .in{margin:0 calc(22px - ${SHAPE.right * SCALE}px) 0 calc(22px - ${SHAPE.left * SCALE}px);display:flex;gap:20px;align-items:center;color:${CT.text};padding:2px 0 6px}
.cloud .who{font-size:15px;font-weight:600;color:${CT.muted}}
.cloud .head{font-size:22px;font-weight:700;line-height:1.35;margin:4px 0 14px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;height:52px;padding:0 24px;border-radius:999px;font:600 18px Geist;letter-spacing:.01em;
 border:2px solid ${CT.buttonOutline};color:${CT.text};background:transparent;white-space:nowrap}
.btn.go{background:${CT.buttonBg};color:${CT.buttonText}}
.say-it{display:flex;align-items:center;gap:8px;font-size:15px;color:${CT.muted};font-weight:500;margin-top:12px}
.thumb{width:92px;flex:none;display:flex;flex-direction:column;align-items:center;gap:6px;color:${CT.text};font-size:15px;font-weight:600}
.thumb .v{width:92px;height:116px;border-radius:16px;position:relative;overflow:hidden;background:linear-gradient(180deg,#2f6fc4,#8fc0ee);box-shadow:0 0 0 2px ${CT.buttonOutline}}
.thumb .v .pb{position:absolute;right:6px;bottom:6px;width:34px;height:34px;border-radius:50%;background:#13213dcc;color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #fff9}

/* the chat bar: the app's round bar with the yellow button, voice first */
.bar{display:flex;align-items:center;gap:14px;height:76px;padding:0 8px 0 12px;border-radius:999px;background:var(--glass);
 box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring),0 18px 40px -18px #0009;backdrop-filter:blur(18px)}
.bar .ph{flex:1;font-size:19px;color:var(--mu)}
.talk{display:flex;align-items:center;justify-content:center;gap:10px;height:60px;padding:0 30px 0 22px;border-radius:999px;color:#262320;font:700 20px Geist;
 background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:inset 0 1px 0 #fffb,0 8px 22px -6px rgb(247 181 69 / .7)}
.to{display:inline-flex;align-items:center;gap:8px;height:46px;padding:0 16px 0 10px;border-radius:999px;font-size:16px;font-weight:600;color:var(--tx);
 background:var(--acs);box-shadow:0 0 0 1px rgb(125 179 242 / .35)}
body.day .to{background:#1b3a73;color:#fff}
`;

const page = (title: string, cls: string, body: string, extra = "") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${CSS}${extra}</style></head><body class="${cls}">${body}</body></html>`;

const PLACES: [string, string][] = [["home", "Home"], ["chat", "Meeting room"], ["team", "Team"], ["shift", "Work"], ["more", "More"]];
const rail = (on: string) => `<nav class="rail">${PLACES.map(([ic, n]) => `<a class="${n === on ? "on" : ""}">${icon(ic, 32)}${n}</a>`).join("")}</nav>`;
const corner = () => `<div class="corner">${me(52, "rgb(255 255 255 / .55)")}<a class="gear" aria-label="Settings">${icon("cog", 32)}</a></div>`;

const wave = (n = 14) => {
  const hs = [6, 12, 18, 10, 22, 14, 8, 16, 20, 9, 13, 6, 11, 7, 15, 9];
  return `<span class="wave">${hs.slice(0, n).map((h) => `<i style="height:${h}px"></i>`).join("")}</span>`;
};
const listen = (label: string, time: string) => `<span class="listen"><span class="pb">${icon("play", 16)}</span>${label}${wave(12)}<span style="color:var(--mu);font-weight:500">${time}</span></span>`;

const note = (p: Head | "you", text: string, opts: { play?: boolean; extra?: string } = {}) =>
  p === "you"
    ? `<div class="note me"><div class="say">${text}</div>${me(44)}</div>`
    : `<div class="note">${icon(p.icon, 40)}<div class="col" style="gap:3px;flex:1;min-width:0"><div class="who">${p.title}</div><div class="say">${text}</div></div>${opts.extra ?? ""}${opts.play ? `<span class="play" aria-label="Listen">${icon("play", 16)}</span>` : ""}</div>`;

const thumb = (size = 72) => `<div class="thumb"><div class="v"><div style="position:absolute;left:${(92 - size) / 2}px;top:6px">${skyling("ray", "celebrate", size)}</div><span class="pb">${icon("play", 16)}</span></div>Watch</div>`;
const decision = (inline = false) => `<div class="cloud"><div class="body"><div class="in">
 <div class="col" style="flex:1;min-width:0">
  <div class="row" style="gap:8px">${icon("megaphone", 24)}<span class="who">CMO</span></div>
  <div class="head">“Study with me” is ready. Post it?</div>
  <div class="row" style="gap:10px"><span class="btn go">${icon("check", 16)}Yes, post it</span><span class="btn">Send changes</span>${inline ? `<span class="say-it" style="margin:0 0 0 10px">${icon("voice", 16)}Or just say it</span>` : ""}</div>
  ${inline ? "" : `<div class="say-it">${icon("voice", 16)}Or just say it</div>`}
 </div>
 ${thumb()}
</div></div></div>`;

const chatBar = (to: string) => `<div class="bar"><span class="to">${icon("chat", 24)}${to}</span><span class="ph">or type…</span><span class="talk">${icon("voice", 24)}Talk</span></div>`;

const files: Record<string, { html: string; w: number; h: number }> = {};

// ---------------------------------------------------------------- Home, laptop (night and day): the room is the hero
function homeLaptop(night: boolean) {
  const W = 1104, H = 816, HZ = 668;
  return page(
    "HQ Home",
    night ? "night" : "day",
    `${rail("Home")}${corner()}
<main class="scene" style="--hzp:${((HZ / H) * 100).toFixed(1)}%">
 ${skyDeco(W, H, HZ, night, night ? 11 : 4, [[440, 20, 1090, 660], [90, 480, 380, 700]])}
 ${night ? sparkle(300, 210) + sparkle(170, 360, 16) + sparkle(360, 430, 14) : ""}
 <div class="water" style="top:${HZ}px"></div>
 ${sunOnHorizon(152, HZ, 8, night)}

 <section class="col" style="position:absolute;left:470px;right:44px;top:40px">
  <div class="row" style="gap:16px">${icon("bell", 48)}<h1 class="serif" style="font-size:56px;line-height:1.05;${night ? "" : "color:#fff;text-shadow:0 2px 12px #0d3b7a55"}">1 thing needs you</h1></div>
  <div style="font-size:21px;margin:12px 0 18px 4px;color:${night ? "var(--tx2)" : "#eaf3ff"}">${night ? "The rest can wait till morning." : "Everything else is on track."}</div>
  <div>${listen("Hear the catch-up", "0:40")}</div>
  <div class="col" style="gap:16px;margin-top:30px">
   ${note(COO, "Nothing ships today. One video waits for your yes.")}
   ${decision()}
  </div>
  <div style="margin-top:22px">${chatBar("Meeting room")}</div>
 </section>
 <span class="sample" style="left:28px;top:24px">Sample data</span>
</main>`,
  );
}
files["home-night-laptop"] = { html: homeLaptop(true), w: 1440, h: 900 };
files["home-day-laptop"] = { html: homeLaptop(false), w: 1440, h: 900 };

// ---------------------------------------------------------------- Meeting room, laptop (night)
{
  const W = 1104, H = 816, HZ = 792;
  const strip: [string, string][] = [["chat", "Everyone"], ...[COO, ...HEADS].map((p) => [p.icon, p.short] as [string, string])];
  const credits = `<div style="width:150px;height:14px;border-radius:8px;background:rgb(255 255 255 / .12);overflow:hidden;flex:none"><i style="display:block;width:30%;height:100%;background:linear-gradient(90deg,#d98a14,#f7b955);border-radius:8px"></i></div>`;
  files["meeting-room-night-laptop"] = {
    w: 1440,
    h: 900,
    html: page(
      "HQ Meeting room",
      "night",
      `${rail("Meeting room")}${corner()}
<main class="scene" style="--hzp:${((HZ / H) * 100).toFixed(1)}%">
 ${skyDeco(W, H, HZ, true, 23, [[150, 160, 960, 800]])}
 <div class="water" style="top:${HZ}px"></div>
 <div class="row" style="position:absolute;left:44px;right:44px;top:32px;gap:16px">
  ${icon("chat", 44)}<h1 class="serif" style="font-size:46px">Meeting room</h1><div style="flex:1"></div>
  <span class="pill" style="height:52px">${icon("pause", 16)}Pause all</span>
 </div>
 <div style="position:absolute;left:44px;right:44px;top:104px">
  <div class="row" style="justify-content:space-between">
   ${strip.map(([ic, n], i) => `<div class="col" style="align-items:center;gap:7px;width:92px"><span style="width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${i === 0 ? "#eef3ff" : "var(--glass)"};box-shadow:inset 0 1px 0 var(--edge),0 0 0 ${i === 0 ? 2 : 1}px ${i === 0 ? "#7db3f2" : "var(--ring)"}">${icon(ic, 32)}</span><span style="font-size:15px;font-weight:${i === 0 ? 700 : 500};color:${i === 0 ? "var(--tx)" : "var(--tx2)"}">${n}</span></div>`).join("")}
  </div>
  <div style="position:relative;height:2px;margin-top:10px;background:rgb(255 255 255 / .22)"><div style="position:absolute;left:38px;top:-8px">${icon("today", 16)}</div></div>
 </div>
 <section class="col room" style="position:absolute;left:170px;right:170px;top:208px;bottom:${H - HZ + 16}px;justify-content:flex-end;gap:10px">
  ${note(COO, "Nothing ships today. One video waits for your yes.", { play: true })}
  ${note(BY("CTO"), "Sync fix is in review.")}
  ${note(BY("CFO"), "Training spend: 18 of 60 credits.", { extra: credits })}
  ${note("you", "Good. Let it run overnight.")}
  <div style="height:6px"></div>
  ${decision(true)}
  <div style="height:4px"></div>
  ${chatBar("Everyone")}
 </section>
 <span class="sample" style="right:28px;top:${HZ - 2 - 30}px">Sample data</span>
</main>`,
      `.room .note{padding:8px 16px 8px 14px;flex:none;gap:14px;border-radius:22px}.room .note>.col{flex-direction:row!important;align-items:baseline;gap:14px!important}
.room .note .say{font-size:18px;line-height:1.4}.room .note .who{font-size:15px;width:36px}.room .note>.px:first-child{width:32px;height:32px}
.room .note .play{width:38px;height:38px}
.room .note.me{padding:6px 8px 6px 20px}.room .note.me img{width:38px;height:38px}
.room .cloud .head{margin:2px 0 12px}.room .thumb .v{height:92px}.room .btn{height:50px}`,
    ),
  };
}

// ---------------------------------------------------------------- Team, laptop (night): the family tree, names and pictures only here
{
  const W = 1104, H = 816, HZ = 776;
  const colW = (W - 48) / HEADS.length;
  const cx = (i: number) => 24 + colW * i + colW / 2;
  const node = (pic: string, name: string, title: string, sub = "", sel = false) =>
    `<div class="col" style="align-items:center;gap:6px;text-align:center">
     <span style="position:relative">${pic}${sub ? `<span style="position:absolute;right:-6px;bottom:-4px;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#1e3150;box-shadow:0 0 0 2px #41608e">${icon(sub, 16)}</span>` : ""}</span>
     <b style="font-size:16px;font-weight:650;line-height:1.2;margin-top:4px">${name}</b><span style="font-size:14px;color:var(--mu);line-height:1.3;max-width:${colW - 8}px">${title}</span></div>`;
  let k = 0;
  const member = (name: string) =>
    `<div class="row" style="gap:9px;width:${colW - 12}px;padding:5px 8px 5px 5px;border-radius:22px;background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring)">
     ${initials(name, 34, k++)}<span style="font-size:14px;font-weight:550;line-height:1.2">${name.split(" ")[0]}<br><span style="color:var(--mu);font-weight:450">${name.split(" ")[1]}</span></span></div>`;
  const line = "rgb(200 220 255 / .35)";
  const busY = 318, headTop = 336, memTop = 520;
  const sel = 5; // the CMO is picked: talk to her or pause her work
  files["team-night-laptop"] = {
    w: 1440,
    h: 900,
    html: page(
      "HQ Team",
      "night",
      `${rail("Team")}${corner()}
<main class="scene" style="--hzp:${((HZ / H) * 100).toFixed(1)}%">
 ${skyDeco(W, H, HZ, true, 41, [[30, 20, 440, 140], [0, 300, 1104, 780], [380, 10, 720, 320]])}
 <div class="water" style="top:${HZ}px"></div>
 <div class="row" style="position:absolute;left:44px;top:32px;gap:16px">${icon("team", 44)}<h1 class="serif" style="font-size:46px">Team</h1></div>
 <div style="position:absolute;left:48px;top:98px;font-size:19px;color:var(--tx2)">Tap anyone to talk.</div>
 <svg style="position:absolute;left:0;top:0" width="${W}" height="${H}" aria-hidden="true">
  <rect x="${W / 2 - 1}" y="160" width="3" height="24" fill="${line}"/>
  <rect x="${W / 2 - 1}" y="296" width="3" height="${busY - 296}" fill="${line}"/>
  <rect x="${cx(0)}" y="${busY}" width="${cx(HEADS.length - 1) - cx(0)}" height="3" fill="${line}"/>
  ${HEADS.map((_, i) => `<rect x="${cx(i) - 1}" y="${busY}" width="3" height="${headTop - busY}" fill="${line}"/>`).join("")}
  ${HEADS.map((h, i) => (h.team ? `<rect x="${cx(i) - 1}" y="${memTop - 22}" width="3" height="20" fill="${line}"/>` : "")).join("")}
 </svg>
 <div style="position:absolute;left:${W / 2 - 100}px;width:200px;top:18px">${node(me(84, "#f7b955", 3), "You", "CEO")}</div>
 <div style="position:absolute;left:${W / 2 - 100}px;width:200px;top:186px">${node(photo(COO.file, 64), COO.name, "COO", COO.icon)}</div>
 ${HEADS.map((h, i) => `<div style="position:absolute;left:${cx(i) - colW / 2}px;width:${colW}px;top:${headTop}px">${node(photo(h.file, 64, i === sel ? "#f7b955" : undefined, i === sel ? 3 : 2), h.name, h.title, h.icon, i === sel)}</div>`).join("")}
 ${HEADS.map((h, i) => (h.team ? `<div class="col" style="position:absolute;left:${cx(i) - (colW - 12) / 2}px;top:${memTop}px;gap:7px">${h.team.map(member).join("")}</div>` : "")).join("")}
 <div class="row" style="position:absolute;left:${cx(sel) - 86}px;width:172px;top:${headTop + 14}px;justify-content:space-between;pointer-events:none">
  <span style="width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#262320;background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:0 6px 16px -6px #f7b545">${icon("voice", 16)}</span>
  <span style="width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--tx);background:#1e3150;box-shadow:0 0 0 1.5px rgb(255 255 255 / .35)">${icon("pause", 16)}</span>
 </div>
 <span class="sample" style="right:28px;top:40px">Sample data</span>
</main>`,
    ),
  };
}

// ---------------------------------------------------------------- Home, phone (night): talk is the big button
{
  const HZ = 282;
  files["home-night-phone"] = {
    w: 390,
    h: 844,
    html: page(
      "HQ Home",
      "night",
      `<main style="position:absolute;inset:0;overflow:hidden;background:linear-gradient(180deg,#142451 0%,#233c6e ${HZ - 60}px,#3a5a8f ${HZ}px,#22365e ${HZ}px,#152643 ${HZ + 90}px,#13213f 100%)">
 ${skyDeco(390, 844, HZ, true, 5, [[14, 70, 380, 210], [14, 10, 260, 62]])}
 <div class="water" style="top:${HZ}px;height:90px;bottom:auto;background:linear-gradient(180deg,#22365e,#152643)"></div>
 <div class="row" style="position:absolute;right:16px;top:14px;gap:10px">${me(44, "rgb(255 255 255 / .55)")}<a class="gear" style="width:48px;height:48px">${icon("cog", 32)}</a></div>
 <span class="sample" style="left:20px;top:26px;font-size:12px">Sample data</span>
 <div style="position:absolute;left:20px;right:16px;top:76px">
  <div class="row" style="gap:10px">${icon("bell", 32)}<h1 class="serif" style="font-size:35px;line-height:1.1">1 thing needs you</h1></div>
  <div style="font-size:17px;color:var(--tx2);margin:8px 0 14px 2px">The rest can wait till morning.</div>
  ${listen("Hear the catch-up", "0:40").replace('class="listen"', 'class="listen" style="height:48px;font-size:16px"')}
 </div>
 ${sunOnHorizon(250, HZ, 4, true)}
 <div class="col" style="position:absolute;left:12px;right:12px;top:${HZ + 16}px;gap:10px">
  ${note(COO, "Nothing ships today. One video waits for your yes.")}
  ${decision()}
 </div>
 <div style="position:absolute;left:12px;right:12px;bottom:104px">
  <div class="bar" style="height:68px;padding:0 10px 0 22px;justify-content:space-between">
   <span class="row" style="gap:8px;font-size:17px;color:var(--mu)">${icon("edit", 24)}Type</span>
   <span class="to" style="height:44px">${icon("chat", 24)}Room</span>
  </div>
  <span class="talk" style="position:absolute;left:50%;top:-22px;transform:translateX(-50%);width:108px;height:108px;padding:0;flex-direction:column;gap:2px;font-size:17px;box-shadow:inset 0 2px 0 #fffb,0 0 0 6px #152643,0 12px 30px -6px rgb(247 181 69 / .8)">${icon("voice", 32)}Talk</span>
 </div>
 <nav style="position:absolute;left:12px;right:12px;bottom:12px;height:80px;border-radius:30px;display:grid;grid-template-columns:1fr 1.45fr 1fr 1fr 1fr;align-items:center;padding:0 6px;
  background:rgb(15 26 46 / .94);box-shadow:inset 0 1px 0 rgb(255 255 255 / .08),0 0 0 1px rgb(255 255 255 / .08)">
  ${PLACES.map(([ic, n], i) => `<a class="col" style="align-items:center;gap:4px;padding:8px 0;border-radius:22px;font-size:12.5px;font-weight:600;white-space:nowrap;color:${i === 0 ? "var(--tx)" : "var(--mu)"};${i === 0 ? "background:#233f68" : ""}">${icon(ic, 32)}${n}</a>`).join("")}
 </nav>
</main>`,
      `.cloud .body{border-width:${CTOP * 2.5}px ${SHAPE.right * 2.5}px ${CBOT * 2.5}px ${SHAPE.left * 2.5}px}
.cloud .in{margin:0 calc(16px - ${SHAPE.right * 2.5}px) 0 calc(16px - ${SHAPE.left * 2.5}px);gap:10px;display:grid;grid-template-columns:1fr 64px;align-items:start}
.cloud .in>.col{display:contents}
.cloud .in>.col>.row:first-child{grid-column:1/3;grid-row:1}
.cloud .head{grid-column:1;grid-row:2;font-size:19px;margin:0}
.cloud .thumb{grid-column:2;grid-row:1/4;width:64px;font-size:13px;gap:4px}.cloud .thumb .v{width:64px;height:72px}.cloud .thumb .v .pb{width:28px;height:28px;right:4px;bottom:4px}
.cloud .thumb .v>div{transform:scale(.72);transform-origin:0 0;left:6px!important}
.cloud .in>.col>.row:nth-child(3){grid-column:1/3;grid-row:4;margin-top:4px}
.cloud .say-it{grid-column:1/3;grid-row:5;margin-top:2px}
.cloud .btn{height:48px;padding:0 16px;font-size:17px;flex:1}
.note{padding:10px 16px 10px 14px;gap:12px}.note .say{font-size:17px;line-height:1.4}`,
    ),
  };
}

// ---------------------------------------------------------------- render
const words: Record<string, number> = {};
const browser = await chromium.launch({ args: ["--no-sandbox"] });
for (const [name, f] of Object.entries(files)) {
  const file = resolve(OUT, name + ".html");
  writeFileSync(file, f.html);
  const ctx = await browser.newContext({ viewport: { width: f.w, height: f.h }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.goto("file://" + file);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForLoadState("networkidle");
  words[name] = await p.evaluate(() => document.body.innerText.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length);
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(words));
