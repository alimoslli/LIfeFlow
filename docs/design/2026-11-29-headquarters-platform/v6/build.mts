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
      for (const [x0, base, shade] of [[1, "b", "B"], [6, "v", "V"], [11, "r", "R"]] as [number, string, string][])
        for (let y = 10; y <= 13; y++) for (let x = x0; x <= x0 + 3; x++) s(x, y, x === x0 + 3 || y === 13 ? shade : base);
      s(1, 10, "w");
      s(6, 10, "w");
      s(11, 10, "w");
    },
    (s) => {
      for (const y of [6, 7]) s(7, y, "k"), s(8, y, "k");
      for (let x = 2; x <= 13; x++) s(x, 7, "k");
      for (const x of [2, 3, 7, 8, 12, 13]) s(x, 8, "k");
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
};
/** Plain carets (mono, like the art's glyphs) for "open this" and "slide up". */
const CARET_DOWN = ["................", "................", "................", "................", "................", "..xx........xx..", "..xxx......xxx..", "...xxx....xxx...", "....xxx..xxx....", ".....xxxxxx.....", "......xxxx......", ".......xx.......", "................", "................", "................", "................"];
const MONO_NEW: Record<string, string[]> = { caretDown: CARET_DOWN, caretUp: [...CARET_DOWN].reverse() };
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
  const W = 26, H = 14, cx = 12.5, cy = 13.6, r = 8.7;
  const g: (string | null)[][] = Array.from({ length: H }, () => Array(W).fill(null));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (y <= 13 && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) {
        const d = Math.hypot(x - cx, y - cy);
        g[y][x] = x > cx + 3 && d > r - 2.2 ? "#f5a524" : y > 10 ? "#ffc23d" : "#ffd25e";
      }
  for (const [x, y] of [[8, 6], [9, 5], [10, 5], [7, 7]]) g[y][x] = "#fff1d2";
  const out = g.map((row) => [...row]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (!g[y][x] && [g[y]?.[x - 1], g[y]?.[x + 1], g[y - 1]?.[x], g[y + 1]?.[x]].some(Boolean)) out[y][x] = INK;
  for (let x = 0; x < W; x++) if (out[13][x] === INK) out[13][x] = null;
  const eye = night
    ? [[8, 9], [9, 10], [10, 10], [11, 9], [14, 9], [15, 10], [16, 10], [17, 9]]
    : [[9, 9], [10, 9], [9, 10], [10, 10], [15, 9], [16, 9], [15, 10], [16, 10]];
  for (const [x, y] of eye) out[y][x] = INK;
  for (const [x, y] of [[6, 11], [7, 11], [18, 11], [19, 11]]) out[y][x] = "#f08a78";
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
function sunOnHorizon(left: number, hz: number, s: number) {
  const w = 26 * s, h = 14 * s;
  let refl = "";
  for (let i = 0; i < 5; i++) {
    const lw = w * (0.62 - i * 0.1);
    refl += `<span style="position:absolute;left:${left + (w - lw) / 2}px;top:${hz + 8 + i * 10}px;width:${lw}px;height:3px;border-radius:2px;background:#ffc23d;opacity:${0.34 - i * 0.06}"></span>`;
  }
  return `<div style="position:absolute;left:${left - w * 0.6}px;top:${hz - h * 1.6}px;width:${w * 2.2}px;height:${h * 2.6}px;border-radius:50%;background:radial-gradient(closest-side,rgb(255 194 61 / .28),transparent)"></div>
  <div style="position:absolute;left:${left}px;top:${hz - h + 1}px">${sunMark(s, true)}</div>${refl}`;
}

// ---------------------------------------------------------------- the sky
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function skyDeco(w: number, h: number, horizon: number, seed = 7, keepOut: [number, number, number, number][] = [], stars = 90, crosses = true) {
  const r = rng(seed);
  let s = "";
  // a star never sits on words: not in a kept-out box and never cut by the screen's edge
  const free = (x: number, y: number) => x > 14 && x < w - 14 && !keepOut.some(([a, b, c, d]) => x > a - 8 && x < c + 8 && y > b - 8 && y < d + 8);
  for (let i = 0; i < stars; i++) {
    const x = r() * w, y = r() * (horizon - 20);
    if (!free(x, y)) continue;
    const big = r() > 0.86;
    s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${big ? 3 : 2}" height="${big ? 3 : 2}" fill="#fff" opacity="${(0.3 + r() * 0.5).toFixed(2)}"/>`;
  }
  for (let i = 0; i < (crosses ? Math.round(stars / 10) : 0); i++) {
    const x = Math.round(r() * w), y = Math.round(r() * (horizon - 60));
    if (!free(x, y)) continue;
    s += `<g fill="#fff" opacity=".8"><rect x="${x - 4}" y="${y}" width="10" height="2"/><rect x="${x}" y="${y - 4}" width="2" height="10"/></g>`;
  }
  for (let i = 0; i < 40; i++) {
    const x = r() * w, y = horizon + 10 + r() * (h - horizon - 20), len = 14 + r() * 46;
    if (y > h) continue;
    s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${len.toFixed(0)}" height="2" fill="#fff" opacity=".08"/>`;
  }
  return `<svg class="deco" style="position:absolute;left:0;top:0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${s}</svg>`;
}
const sparkle = (x: number, y: number, size = 18) =>
  `<svg class="px" style="position:absolute;left:${x}px;top:${y}px" width="${size}" height="${size}" viewBox="0 0 9 9" shape-rendering="crispEdges"><g fill="#f7b955"><rect x="4" y="0" width="1" height="9"/><rect x="0" y="4" width="9" height="1"/><rect x="3" y="2" width="3" height="5"/><rect x="2" y="3" width="5" height="3"/></g><rect x="4" y="3" width="1" height="1" fill="#fff1d2"/></svg>`;

// ---------------------------------------------------------------- the pixel cloud (the app's cloud tile)
const CW = 48, CH = 21, CTOP = 9, CBOT = 5;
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
  { key: "qa", title: "Quality and Security Manager", name: "Grace Moreno", icon: "shield", hue: "#c9d6ec", team: ["Tara Nguyen", "Daniel Ross", "Hannah Wolfe"] },
  { key: "ai", title: "Chief AI Officer", name: "Kenji Mori", icon: "chip", hue: "#c3b8f3", team: ["Sofia Alvarez", "Ezra Lane", "Mina Patel"] },
  { key: "cmo", title: "CMO", name: "Chloe Dubois", icon: "megaphone", hue: "#f9b45c", team: ["Marcus Hill", "Zoe Adams", "Jade Morgan", "Liam Foster"] },
  { key: "fb", title: "Customer Feedback Manager", name: "Rosa Delgado", icon: "feedback", hue: "#f7c1b0", team: ["Noah Price"] },
  { key: "res", title: "Head of Research", name: "Aaron Blake", icon: "find", hue: "#a9cdf5" },
];
const P = (key: string) => [COO, ...HEADS].find((p) => p.key === key)!;
const me = (size: number, ring = "rgb(255 255 255 / .5)", w = 2) =>
  `<img src="${PEOPLE}/ceo-you-avatar.webp" width="${size}" height="${size}" alt="You" style="display:block;flex:none;border-radius:50%;object-fit:cover;box-shadow:0 0 0 ${w}px ${ring},0 8px 20px -10px #000a">`;
const initialsOf = (name: string) => name.split(" ").map((w) => w[0]).join("");
const initials = (name: string, size: number, hue: string, ring = "rgb(255 255 255 / .28)") =>
  `<span class="ini" style="width:${size}px;height:${size}px;background:${hue};font-size:${Math.round(size * 0.36)}px;box-shadow:0 0 0 2px ${ring}">${initialsOf(name)}</span>`;
/** A title's round badge: its pixel department icon on glass. */
const badge = (p: Person, size = 40, iconPx = 32) => `<span class="badge" style="width:${size}px;height:${size}px">${icon(p.icon, iconPx)}</span>`;

// ---------------------------------------------------------------- styles
const CSS = `
@font-face{font-family:Fraunces;src:url(${FONTS}/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}/geist-latin.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--ac:#7db3f2;--acs:#233f68;--sun:#f7b955;--page:#152643;
 --glass:rgb(42 62 98 / .66);--edge:rgb(255 255 255 / .14);--ring:rgb(255 255 255 / .09);--mine:#d9e8fc;--mine-tx:#0f1d38}
html,body{height:100%}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);-webkit-font-smoothing:antialiased;letter-spacing:.01em;background:var(--page);position:relative;overflow:hidden}
.px{display:block;flex:none;image-rendering:pixelated}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}
.glass{background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring),0 18px 40px -20px #000a;backdrop-filter:blur(18px)}
.ini{border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;color:${INK};font-weight:700;letter-spacing:.03em}
.badge{border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:#24385d;box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(255 255 255 / .12)}
.sample{font-size:12px;color:var(--mu);opacity:.75;border:1px dashed currentColor;border-radius:8px;padding:2px 8px;white-space:nowrap}
.round{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--tx)}

/* voice: play button and waveform */
.play{width:44px;height:44px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:#eef3ff;color:#13213d}
.wave{display:flex;align-items:center;gap:2px;height:28px}.wave i{display:block;width:3px;border-radius:2px;background:rgb(255 255 255 / .38)}
.wave i.on{background:#fff}

/* the cloud: the decision */
.cloud{position:relative;filter:drop-shadow(0 5px 0 rgb(8 18 40 / .28))}
.cloud .body{display:block;border-style:solid;border-image-source:${CLOUD};border-image-slice:${CTOP} ${SHAPE.right} ${CBOT} ${SHAPE.left} fill;border-image-repeat:stretch;image-rendering:pixelated}
.cloud .in{color:${CT.text}}
.cloud .who{font-size:14px;font-weight:600;color:${CT.muted}}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:48px;padding:0 18px;border-radius:999px;font:600 17px Geist;letter-spacing:.01em;
 border:2px solid ${CT.buttonOutline};color:${CT.text};background:transparent;white-space:nowrap}
.btn.go{background:${CT.buttonBg};border-color:${CT.buttonBg};color:${CT.buttonText}}
.say-it{display:flex;align-items:center;gap:7px;font-size:15px;color:${CT.muted};font-weight:500}

/* the yellow talk button, the app's */
.yellow{color:#262320;background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:inset 0 1px 0 #fffb,0 10px 26px -8px rgb(247 181 69 / .75)}

/* the phone dock, the app's */
.dock{position:absolute;left:12px;right:12px;bottom:12px;height:78px;border-radius:30px;display:grid;grid-template-columns:repeat(5,1fr);align-items:center;padding:0 6px;
 background:rgb(15 26 46 / .94);box-shadow:inset 0 1px 0 rgb(255 255 255 / .08),0 0 0 1px rgb(255 255 255 / .08)}
.dock a{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 0;border-radius:22px;font-size:13px;font-weight:600;color:var(--mu)}
.dock a.on{color:var(--tx);background:#233f68}
.dot{position:absolute;top:3px;left:calc(50% + 8px);min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#f08a78;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #0f1a2e}

/* ------------- the group chat */
.chat{position:absolute;left:0;right:0;top:0;display:flex;flex-direction:column;justify-content:flex-end;gap:14px;padding:0 14px;overflow:hidden;-webkit-mask-image:linear-gradient(180deg,transparent 92px,#000 150px)}
.run{display:flex;align-items:flex-end;gap:8px}
.run .stack{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0;max-width:300px}
.run .who{font-size:13px;font-weight:650;margin:0 0 2px 14px;letter-spacing:.02em}
.b{position:relative;padding:10px 14px 11px;border-radius:22px;font-size:17px;line-height:1.36;background:rgb(46 68 108 / .86);color:var(--tx);
 box-shadow:inset 0 1px 0 rgb(255 255 255 / .1);backdrop-filter:blur(14px)}
.run .b{border-radius:8px 22px 22px 8px}
.run .b:first-of-type{border-top-left-radius:22px}
.run .b.last{border-bottom-left-radius:22px}
.run.me{justify-content:flex-end}.run.me .stack{align-items:flex-end}
.run.me .b{background:var(--mine);color:var(--mine-tx);box-shadow:none;border-radius:22px 8px 8px 22px}
.run.me .b:first-of-type{border-top-right-radius:22px}.run.me .b.last{border-bottom-right-radius:22px}
.q{display:block;margin:-2px -6px 8px;padding:6px 10px;border-radius:12px;font-size:14px;line-height:1.3;background:rgb(255 255 255 / .09);border-left:3px solid var(--ac)}
.q b{display:block;font-size:12.5px;font-weight:650;color:var(--ac)}
.q span{color:var(--tx2);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:230px}
.run.me .q{background:rgb(15 29 56 / .08);border-left-color:#2468c4}.run.me .q b{color:#2468c4}.run.me .q span{color:#34425c}
.voice{padding:9px 14px 10px 9px}
.voice .vrow{display:flex;align-items:center;gap:10px}
.voice .len{font-size:14px;color:var(--tx2);font-variant-numeric:tabular-nums;font-weight:500}
.voice .vt{font-size:15px;line-height:1.35;color:var(--tx2);margin:7px 0 0 4px}
.run.me .voice .play{background:#1b3a73;color:#fff}.run.me .voice .wave i{background:rgb(15 29 56 / .28)}.run.me .voice .wave i.on{background:#1b3a73}
.run.me .voice .len,.run.me .voice .vt{color:#34425c}
.react{position:absolute;right:10px;bottom:-14px;display:flex;align-items:center;gap:4px;height:26px;padding:0 4px 0 6px;border-radius:13px;background:#2c4672;box-shadow:0 0 0 2px var(--page)}
.stamp{align-self:center;font-size:13px;color:var(--mu);font-weight:550;letter-spacing:.03em}
.typing{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--mu);font-weight:500}
.typing .dots{display:flex;gap:4px;padding:12px 14px;border-radius:20px;background:rgb(46 68 108 / .86)}
.typing .dots i{width:7px;height:7px;border-radius:50%;background:#c8d3e4}
.chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{height:44px;padding:0 18px;border-radius:999px;display:flex;align-items:center;font-size:16px;font-weight:600;color:var(--tx);background:transparent;box-shadow:inset 0 0 0 2px #7db3f2}

/* chat header and composer */
.top{position:absolute;left:0;right:0;top:0;height:112px;padding:14px 14px 0;display:flex;align-items:flex-start;gap:12px;
 z-index:5}
.top h1{font-size:23px;line-height:1.15}
.top .sub{font-size:13.5px;color:var(--mu);font-weight:500;margin-top:3px;display:flex;align-items:center;gap:6px}
.stackicons{display:flex}.stackicons .badge{margin-left:-7px;box-shadow:0 0 0 2px #142451}.stackicons .badge:first-child{margin-left:0}
.compose{position:absolute;left:12px;right:12px;bottom:14px;display:flex;gap:10px;align-items:center;z-index:5}
.typebtn{height:64px;padding:0 20px 0 16px;border-radius:999px;display:flex;align-items:center;gap:8px;font-size:17px;font-weight:600;color:var(--tx2)}
.holdtalk{flex:1;height:64px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:10px;font:700 19px Geist}
`;
const page = (title: string, body: string, extra = "") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${CSS}${extra}</style></head><body>${body}</body></html>`;

// ---------------------------------------------------------------- pieces
const HS = [8, 14, 20, 12, 24, 18, 10, 16, 22, 26, 14, 9, 18, 24, 12, 20, 8, 15, 22, 11, 17, 6, 13, 19, 10, 7];
let waveSeed = 0;
const wave = (n: number, played = 0, scale = 1) =>
  `<span class="wave">${[...HS, ...HS].slice((waveSeed = (waveSeed + 7) % HS.length), waveSeed + n).map((h, i) => `<i class="${i < played ? "on" : ""}" style="height:${Math.round(h * scale)}px"></i>`).join("")}</span>`;

type Msg =
  | { t: string; q?: [string, string]; react?: string }
  | { v: string; len: string; played?: number; q?: [string, string]; react?: string }
  | { html: string };
function bubble(m: Msg, last: boolean) {
  if ("html" in m) return m.html;
  const quote = m.q ? `<span class="q"><b>${m.q[0]}</b><span>${m.q[1]}</span></span>` : "";
  const react = m.react ? `<span class="react">${m.react}</span>` : "";
  const cls = `b${last ? " last" : ""}`;
  if ("t" in m) return `<div class="${cls}"${m.react ? ' style="margin-bottom:12px"' : ""}>${quote}${m.t}${react}</div>`;
  return `<div class="${cls} voice"${m.react ? ' style="margin-bottom:12px"' : ""}>${quote}<div class="vrow"><span class="play">${icon("play", 16)}</span>${wave(22, m.played ?? 0)}<span class="len">${m.len}</span></div><div class="vt">${m.v}</div>${react}</div>`;
}
const run = (p: Person, msgs: Msg[]) =>
  `<div class="run">${badge(p, 38, 32)}<div class="stack"><div class="who" style="color:${p.hue}">${p.title}</div>${msgs.map((m, i) => bubble(m, i === msgs.length - 1)).join("")}</div></div>`;
const mine = (msgs: Msg[]) => `<div class="run me"><div class="stack">${msgs.map((m, i) => bubble(m, i === msgs.length - 1)).join("")}</div></div>`;
const myReact = (name: string) => `${icon(name, 16)}${me(18, "transparent", 0)}`;

/** The decision, in the chat: the CMO's question on the app's cloud. */
const thumbSmall = (w: number, h: number, sk: number) => `<div class="col" style="align-items:center;gap:3px;font-size:13px;font-weight:600;color:${CT.text}">
   <div style="position:relative;width:${w}px;height:${h}px;border-radius:12px;overflow:hidden;background:linear-gradient(180deg,#2f6fc4,#8fc0ee);box-shadow:0 0 0 2px ${CT.buttonOutline}">
    <div style="position:absolute;left:${(w - sk) / 2}px;top:1px">${skyling("ray", "celebrate", sk)}</div>
    <span class="play" style="position:absolute;right:3px;bottom:3px;width:24px;height:24px;background:#13213dcc;color:#fff">${icon("play", 16)}</span>
   </div>Watch</div>`;
const chatCloud = (q: string) => `<div class="cloud chatcloud"><div class="body"><div class="in">
  <div class="row" style="gap:12px;align-items:flex-start;margin-bottom:10px"><div style="flex:1;font-size:17px;font-weight:700;line-height:1.3">${q}</div>${thumbSmall(46, 50, 44)}</div>
  <div class="row" style="gap:8px"><span class="btn go">${icon("check", 16)}Yes</span><span class="btn">Send changes</span></div>
</div></div></div>`;
const videoCard = `<div class="b" style="padding:6px;width:180px">
  <div style="position:relative;height:200px;border-radius:16px;overflow:hidden;background:linear-gradient(180deg,#2f6fc4,#8fc0ee 70%,#eaf3ff)">
   <div style="position:absolute;left:42px;top:34px">${skyling("ray", "celebrate", 96)}</div>
   <div style="position:absolute;left:0;right:0;bottom:0;height:46px;background:linear-gradient(180deg,transparent,rgb(10 22 48 / .55))"></div>
   <span class="play" style="position:absolute;left:10px;bottom:10px;width:40px;height:40px">${icon("play", 16)}</span>
   <span style="position:absolute;right:12px;bottom:18px;font-size:14px;font-weight:600;color:#fff">0:32</span>
  </div>
  <div style="font-size:15px;font-weight:600;margin:8px 6px 2px">Study with me</div>
</div>`;

/** The chat's sky: stars over the room, the horizon low behind the composer. */
const chatSky = (hz = 752, seed = 13) => `<div style="position:absolute;inset:0;background:linear-gradient(180deg,#142451 0%,#1b3160 45%,#2a4677 ${hz}px,#22365e ${hz}px,#152643 100%)"></div>
 ${skyDeco(390, 844, hz, seed, [], 70)}
 <div style="position:absolute;left:0;right:0;top:${hz}px;height:2px;background:rgb(255 255 255 / .5);box-shadow:0 0 14px rgb(255 255 255 / .3)"></div>`;

const backBtn = `<span class="round glass" aria-label="Back">${icon("back", 16)}</span>`;
const roomHeader = (sub = "") => `<header class="top">
  ${backBtn}
  <div class="col" style="flex:1;min-width:0;padding-top:1px">
   <h1 class="serif">Meeting room</h1>
   <div class="sub">${sub || `<span class="stackicons">${[COO, P("cto"), P("ai"), P("cmo")].map((p) => badge(p, 22, 16)).join("")}</span>10 here`}</div>
  </div>
  <span class="row glass" style="height:44px;padding:0 14px 0 6px;border-radius:999px;gap:8px;font-size:15px;font-weight:600"><span class="play" style="width:32px;height:32px">${icon("play", 16)}</span>New 1:10</span>
</header>`;

const composer = `<div class="compose">
  <span class="typebtn glass">${icon("edit", 16)}Type</span>
  <span class="holdtalk yellow">${icon("voice", 32)}Hold to talk</span>
</div>`;

const CHATCLOUD = cloudCss(".chatcloud", 2, 16) + `.chatcloud .in{padding:0 0 4px}.chatcloud .btn{height:44px;padding:0 16px;font-size:16px}.chatcloud .btn.go{padding:0 20px 0 16px}`;
const files: Record<string, { html: string; w: number; h: number; dpr: number }> = {};

// ---------------------------------------------------------------- the room's messages tonight (VOICE.md)
const ROOM = [
  `<div class="stamp">Tonight</div>`,
  run(P("cto"), [{ t: "Heads up, the chat was down for some people earlier 😬" }, { t: "About 10 minutes. It's fixed." }]),
  mine([{ t: "Wait, who saw it?" }]),
  run(P("cto"), [{ t: "Maybe 6 people. Nobody wrote in.", q: ["You", "Wait, who saw it?"] }, { t: "Oh and the sync fix is done 👍 Sam's checking it now." }]),
  run(P("ai"), [{ v: "Training's going great. Should be done around 6 am.", len: "0:18", react: myReact("thumbup") }]),
  run(P("cmo"), [{ t: "Study with me is ready 🎬" }, { html: chatCloud("Can I post it Monday at 7:30?") }]),
  run(COO, [{ v: "That's it. Nothing else tonight.", len: "0:09" }]),
  mine([{ t: "Thanks all 🙏" }]),
];

// ---------------------------------------------------------------- phone: meeting room
files["phone-meeting-room"] = {
  w: 390,
  h: 844,
  dpr: 3,
  html: page(
    "HQ Meeting room",
    `${chatSky()}
${roomHeader()}
<div class="chat" style="bottom:96px">
 ${ROOM.join("\n ")}
 <div class="typing">${badge(P("cfo"), 30, 16)}<span class="dots"><i></i><i style="opacity:.7"></i><i style="opacity:.4"></i></span>CFO is typing…</div>
</div>
<span class="sample" style="position:absolute;right:16px;top:66px;z-index:6">Sample data</span>
${composer}`,
    CHATCLOUD,
  ),
};

// ---------------------------------------------------------------- phone: recording (holding Talk, replying to the CMO)
files["phone-recording"] = {
  w: 390,
  h: 844,
  dpr: 3,
  html: page(
    "HQ Recording",
    `${chatSky()}
${roomHeader(`<span style="width:8px;height:8px;border-radius:50%;background:#f08a78"></span>You're recording…`)}
<div class="chat" style="bottom:96px;filter:blur(2px);opacity:.3">
 ${ROOM.join("\n ")}
</div>
<div style="position:absolute;inset:0;background:linear-gradient(180deg,transparent 0,rgb(10 22 48 / .35) 24%,rgb(10 22 48 / .9) 56%)"></div>
<section class="rec">
 <div class="row" style="gap:10px;justify-content:center">
  <span class="row" style="gap:8px;font-size:17px;font-weight:650;font-variant-numeric:tabular-nums"><span class="live"></span>0:07</span>
</div>
 <div class="row glass" style="margin-top:16px;padding:8px 14px 8px 8px;border-radius:18px;gap:10px;border-left:3px solid #f9b45c">${badge(P("cmo"), 32, 16)}<div class="col" style="gap:1px;min-width:0"><b style="font-size:13px;color:#f9b45c">Replying to CMO</b><span style="font-size:15px;color:var(--tx2)">Can I post it Monday at 7:30?</span></div></div>
 <p class="words">Yes, post it Monday. But cut the first two seconds, <span>it starts kind of slow</span></p>
 <div class="livewave">${Array.from({ length: 34 }, (_, i) => `<i style="height:${[10, 18, 30, 22, 40, 26, 14, 34, 46, 30, 18, 24, 38, 50, 28, 16, 36, 44, 22, 12, 30, 40, 26, 18, 10, 22, 34, 16, 8, 12, 6, 8, 5, 4][i]}px;opacity:${i > 27 ? 0.35 : 1}"></i>`).join("")}</div>
 <div class="hold">
  <span class="ring r2"></span><span class="ring r1"></span>
  <span class="bigtalk yellow">${icon("voice", 48)}</span>
 </div>
 <div style="text-align:center;font-size:22px;font-weight:700;margin-top:6px">Release to send</div>
 <div class="row" style="justify-content:center;gap:6px;font-size:15px;font-weight:550;color:var(--mu);margin-top:8px">${icon("back", 16)}Slide left to cancel</div>
</section>`,
    `.rec{position:absolute;left:0;right:0;bottom:0;padding:0 22px 28px;z-index:6}
.live{width:12px;height:12px;border-radius:50%;background:#f08a78;box-shadow:0 0 0 5px rgb(240 138 120 / .25)}
.words{font-size:27px;line-height:1.3;font-weight:600;margin:18px 0 14px;text-wrap:pretty;color:#fff}
.words span{color:rgb(238 243 251 / .55)}
.words span:after{content:"";display:inline-block;width:3px;height:28px;margin-left:3px;vertical-align:-4px;border-radius:2px;background:var(--sun)}
.livewave{display:flex;align-items:center;justify-content:center;gap:4px;height:56px}
.livewave i{display:block;width:5px;border-radius:3px;background:var(--sun)}
.hold{position:relative;height:214px;margin-top:4px;display:flex;align-items:center;justify-content:center}
.bigtalk{position:relative;width:132px;height:132px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 2px 0 #fffb,0 14px 40px -6px rgb(247 181 69 / .9);z-index:2}
.ring{position:absolute;left:50%;top:50%;border-radius:50%;transform:translate(-50%,-50%);background:rgb(247 185 85 / .14);box-shadow:inset 0 0 0 2px rgb(247 185 85 / .3)}
.ring.r1{width:170px;height:170px}.ring.r2{width:210px;height:210px;background:rgb(247 185 85 / .07);box-shadow:inset 0 0 0 1.5px rgb(247 185 85 / .16)}
.cancel{position:absolute;left:0;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:6px;font-size:15px;font-weight:550;color:var(--mu);z-index:3}` + CHATCLOUD,
  ),
};

// ---------------------------------------------------------------- phone: a private chat with the CTO
{
  const cto = P("cto");
  const myVoice: Msg = { v: "Ok. Can we make sure that can't happen again?", len: "0:06", played: 22 };
  files["phone-dm"] = {
    w: 390,
    h: 844,
    dpr: 3,
    html: page(
      "HQ CTO",
      `${chatSky(752, 29)}
<header class="top">
  ${backBtn}
  ${badge(cto, 44, 32)}
  <div class="col" style="flex:1;min-width:0;padding-top:1px">
   <h1 class="serif">CTO</h1>
   <div class="sub">${icon("lock", 16)}Just you two</div>
  </div>
</header>
<div class="chat" style="bottom:96px">
 <div class="stamp">Tonight</div>
 ${mine([{ t: "Hey, what actually broke earlier?" }])}
 ${run(cto, [{ t: "Honestly, my fault." }, { t: "My change made the chat give up too fast when it got busy." }, { t: "Undid it in 10 minutes, then fixed it properly." }])}
 ${mine([myVoice])}
 ${run(cto, [{ t: "Yep. There's a test for it now. It fails before anything goes out.", q: ["You", "Can we make sure that can't happen again?"], react: myReact("thumbup") }, { t: "Want me to tell you every time something breaks, even small stuff?" }])}
 <div class="chips" style="padding-left:46px">
  <span class="chip">Yes, always</span><span class="chip">Only big stuff</span>
 </div>
</div>
<span class="sample" style="position:absolute;right:14px;top:22px;z-index:6">Sample data</span>
${composer}`,
      `.run .who{display:none}`,
    ),
  };
}

// ---------------------------------------------------------------- the dock
const PLACES: [string, string, string?][] = [["home", "Home"], ["chat", "Room", "3"], ["team", "Team"], ["shift", "Work"], ["more", "More"]];
const dock = (on: string) =>
  `<nav class="dock">${PLACES.map(([ic, n, dot]) => `<a class="${n === on ? "on" : ""}">${icon(ic, 32)}${n}${dot ? `<span class="dot">${dot}</span>` : ""}</a>`).join("")}</nav>`;

// ---------------------------------------------------------------- phone: home
{
  const HZ = 366;
  files["phone-home"] = {
    w: 390,
    h: 844,
    dpr: 3,
    html: page(
      "HQ Home",
      `<main style="position:absolute;inset:0;overflow:hidden;background:linear-gradient(180deg,#142451 0%,#233c6e ${HZ - 80}px,#3a5a8f ${HZ}px,#22365e ${HZ}px,#152643 ${HZ + 110}px,#13213f 100%)">
 ${skyDeco(390, 844, HZ, 5, [[10, 66, 380, 316], [10, 8, 140, 56]])}
 ${sparkle(40, 326, 16)}${sparkle(190, 334, 12)}
 <div style="position:absolute;left:0;right:0;top:${HZ}px;height:2px;background:rgb(255 255 255 / .55);box-shadow:0 0 14px rgb(255 255 255 / .35)"></div>
 ${sunOnHorizon(268, HZ, 4)}
 <div class="row" style="position:absolute;left:20px;right:16px;top:16px;justify-content:space-between">
  <span class="sample">Sample data</span>${me(44)}
 </div>
 <div style="position:absolute;left:20px;right:16px;top:78px">
  <div class="row" style="gap:10px">${icon("bell", 32)}<h1 class="serif" style="font-size:36px;line-height:1.1">1 thing needs you</h1></div>
  <div style="font-size:18px;color:var(--tx2);margin:8px 0 0 2px">The rest can wait till morning.</div>
 </div>
 <div class="glass catch" style="position:absolute;left:14px;right:14px;top:170px">
  <div class="row" style="gap:12px">
   <span class="play" style="width:54px;height:54px">${icon("play", 16)}</span>
   <div class="col" style="flex:1;gap:2px">
    <b style="font-size:19px;font-weight:650">Hear the catch-up</b>
    <span class="row" style="gap:6px;font-size:14px;color:var(--mu);font-weight:500">${icon("flag", 16)}COO · 0:40</span>
   </div>
   ${wave(12, 0, 0.9)}
  </div>
  <div style="font-size:15px;line-height:1.35;color:var(--tx2);margin:10px 2px 0">Sync's fixed, training's on track, chat had a short blip.</div>
 </div>
 <div style="position:absolute;left:12px;right:12px;top:${HZ + 18}px">
  <div class="cloud homecloud"><div class="body"><div class="in">
   <div class="row" style="gap:8px">${icon("megaphone", 16)}<span class="who">CMO</span></div>
   <div class="row" style="gap:12px;align-items:flex-start;margin-top:4px">
    <div style="flex:1;font-size:21px;font-weight:700;line-height:1.28">“Study with me” is ready. Post it Monday?</div>
    <div class="col" style="align-items:center;gap:4px;font-size:13px;font-weight:600">
     <div style="position:relative;width:64px;height:78px;border-radius:14px;overflow:hidden;background:linear-gradient(180deg,#2f6fc4,#8fc0ee);box-shadow:0 0 0 2px ${CT.buttonOutline}">
      <div style="position:absolute;left:4px;top:2px">${skyling("ray", "celebrate", 56)}</div>
      <span class="play" style="position:absolute;right:4px;bottom:4px;width:28px;height:28px;background:#13213dcc;color:#fff">${icon("play", 16)}</span>
     </div>Watch
    </div>
   </div>
   <div class="row" style="gap:8px;margin-top:12px"><span class="btn go" style="flex:1">${icon("check", 16)}Yes, post it</span><span class="btn" style="flex:1">Send changes</span></div>
   <div class="say-it" style="margin-top:10px">${icon("voice", 16)}Or just say it</div>
  </div></div></div>
 </div>
 <div style="position:absolute;left:12px;right:12px;bottom:104px">
  <div class="glass row" style="height:66px;border-radius:999px;padding:0 10px 0 22px;justify-content:space-between">
   <span class="row" style="gap:8px;font-size:17px;font-weight:600;color:var(--tx2)">${icon("edit", 16)}Type</span>
   <span class="row" style="gap:8px;height:46px;padding:0 16px 0 10px;border-radius:999px;font-size:16px;font-weight:600;background:#233f68;box-shadow:0 0 0 1px rgb(125 179 242 / .35)">${icon("chat", 24)}Room</span>
  </div>
  <span class="yellow" style="position:absolute;left:50%;top:-26px;transform:translateX(-50%);width:112px;height:112px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:700 18px Geist;box-shadow:inset 0 2px 0 #fffb,0 0 0 6px #152643,0 12px 30px -6px rgb(247 181 69 / .8)">${icon("voice", 32)}Talk</span>
 </div>
 ${dock("Home")}
</main>`,
      cloudCss(".homecloud", 2.5, 16) + `.catch{padding:12px 16px 14px 12px;border-radius:28px}`,
    ),
  };
}

// ---------------------------------------------------------------- phone: team (the family tree; names only here)
// You at the top, the COO under you, the heads hanging off her line. A tap opens a head's team (the CTO's is open).
{
  const open = "cto";
  const mini = (team: string[], hue: string) => {
    const show = team.slice(0, 2);
    return `<span class="mini">${show.map((n) => initials(n, 26, hue, "rgb(255 255 255 / .2)")).join("")}${team.length > 2 ? `<span class="more">+${team.length - 2}</span>` : ""}</span>`;
  };
  const head = (p: Person) => {
    const top = `<div class="hrow">
      <span style="position:relative">${initials(p.name, 44, p.hue)}<span style="position:absolute;right:-7px;bottom:-6px">${badge(p, 24, 16)}</span></span>
      <div class="col" style="flex:1;min-width:0;gap:1px"><b>${p.name}</b><span class="t">${p.title}</span></div>
      ${p.team && p.key !== open ? mini(p.team, p.hue) : ""}
    </div>`;
    if (p.key !== open) return `<div class="branch">${top}</div>`;
    return `<div class="branch"><div class="opened">${top}
      <div class="members">${p.team!.map((n) => `<span class="col" style="align-items:center;gap:4px;width:58px">${initials(n, 34, p.hue)}<span style="font-size:13px;font-weight:600;color:var(--tx2)">${n.split(" ")[0]}</span></span>`).join("")}</div>
      <div class="row" style="gap:8px;margin-top:12px">
       <span class="yellow row" style="flex:1;justify-content:center;gap:8px;height:46px;border-radius:999px;font:700 16px Geist">${icon("voice", 16)}Talk to Priya</span>
       <span class="row" style="justify-content:center;gap:8px;height:46px;padding:0 16px 0 12px;border-radius:999px;font-size:16px;font-weight:600;background:#233f68;box-shadow:0 0 0 1px rgb(125 179 242 / .35)">${icon("chat", 24)}Message</span>
      </div></div></div>`;
  };
  files["phone-team"] = {
    w: 390,
    h: 844,
    dpr: 3,
    html: page(
      "HQ Team",
      `<div style="position:absolute;inset:0;background:linear-gradient(180deg,#142451 0%,#1b3160 50%,#22365e 100%)"></div>
${skyDeco(390, 844, 844, 41, [[0, 60, 390, 760], [140, 10, 260, 64]], 40)}
<div class="row" style="position:absolute;left:18px;top:22px;gap:10px">${icon("team", 32)}<h1 class="serif" style="font-size:32px">Team</h1><span class="sample" style="margin-left:4px">Sample data</span></div>
<div class="lead" style="position:absolute;right:12px;top:12px">${me(44, "#f7b955", 3)}<div class="col"><b>You</b><span>CEO</span></div></div>
<svg style="position:absolute;left:0;top:0" width="390" height="844" aria-hidden="true">
 <path d="M341 68 V104 H216" fill="none" stroke="rgb(200 220 255 / .4)" stroke-width="2"/>
 <path d="M44 132 V150" fill="none" stroke="rgb(200 220 255 / .4)" stroke-width="2"/>
</svg>
<div class="lead" style="position:absolute;left:12px;top:76px">${initials(COO.name, 50, COO.hue, "rgb(255 255 255 / .45)")}<div class="col"><b>${COO.name}</b><span>COO</span></div>${badge(COO, 30, 16)}</div>
<div class="col" style="position:absolute;left:12px;right:12px;top:146px;gap:4px">${HEADS.map(head).join("")}</div>
${dock("Team")}`,
      `.lead{display:flex;align-items:center;gap:12px;padding:6px 18px 6px 6px;border-radius:999px;background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring)}
.lead b{font-size:17px;font-weight:650;line-height:1.2}.lead span{font-size:14px;color:var(--tx2)}
.branch{position:relative;padding-left:52px}
.branch:before{content:"";position:absolute;left:32px;top:27px;width:20px;height:2px;background:rgb(200 220 255 / .4)}
.branch:after{content:"";position:absolute;left:31px;top:-4px;bottom:0;width:2px;background:rgb(200 220 255 / .4)}
.branch:last-child:after{bottom:auto;height:33px}
.hrow{display:flex;align-items:center;gap:14px;min-height:54px;padding:5px 12px 5px 5px;border-radius:999px;background:var(--glass);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px var(--ring)}
.hrow b{font-size:16px;font-weight:650;line-height:1.2}.hrow .t{font-size:13.5px;color:var(--tx2);line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mini{display:flex;align-items:center}.mini .ini{margin-left:3px}.mini .ini:first-child{margin-left:0}
.mini .more{margin-left:4px;font-size:13px;font-weight:650;color:var(--tx2)}
.opened{padding:0 0 14px;border-radius:28px;background:rgb(52 76 118 / .82);box-shadow:inset 0 1px 0 var(--edge),0 0 0 2px #f7b955}
.opened .hrow{background:transparent;box-shadow:none}
.opened .members{display:flex;gap:10px;padding:8px 14px 0 18px}
.opened>.row{padding:0 14px}`,
    ),
  };
}

// ---------------------------------------------------------------- laptop: home
{
  const W = 1104, H = 816, HZ = 668;
  files["laptop-home"] = {
    w: 1440,
    h: 900,
    dpr: 2,
    html: page(
      "HQ Home",
      `<div style="position:absolute;inset:0;background:linear-gradient(180deg,#14234a 0%,#152643 60%)"></div>
<nav class="rail">${PLACES.map(([ic, n, dot]) => `<a class="${n === "Home" ? "on" : ""}">${icon(ic, 32)}${n}${dot ? `<span class="dot" style="left:56px;top:0">${dot}</span>` : ""}</a>`).join("")}</nav>
<div class="row" style="position:absolute;top:18px;right:110px;gap:14px">${me(52)}</div>
<main class="scene" style="background:linear-gradient(180deg,#142451 0%,#233c6e 55%,#3a5a8f ${HZ}px,#22365e ${HZ}px,#152643 100%)">
 ${skyDeco(W, H, HZ, 11, [[440, 20, 1090, 660], [80, 480, 400, 700]])}
 ${sparkle(300, 210)}${sparkle(170, 360, 16)}${sparkle(360, 430, 14)}
 <div style="position:absolute;left:0;right:0;top:${HZ}px;height:2px;background:rgb(255 255 255 / .55);box-shadow:0 0 14px rgb(255 255 255 / .35)"></div>
 ${sunOnHorizon(152, HZ, 8)}
 <span class="sample" style="position:absolute;left:28px;top:24px">Sample data</span>
 <section class="col" style="position:absolute;left:470px;right:44px;top:44px">
  <div class="row" style="gap:16px">${icon("bell", 48)}<h1 class="serif" style="font-size:56px;line-height:1.05">1 thing needs you</h1></div>
  <div style="font-size:21px;margin:12px 0 22px 4px;color:var(--tx2)">The rest can wait till morning.</div>
  <div class="glass" style="border-radius:30px;padding:12px 22px 14px 12px;max-width:520px">
   <div class="row" style="gap:14px">
    <span class="play" style="width:54px;height:54px">${icon("play", 16)}</span>
    <div class="col" style="flex:1;gap:2px"><b style="font-size:20px;font-weight:650">Hear the catch-up</b><span class="row" style="gap:6px;font-size:15px;color:var(--mu);font-weight:500">${icon("flag", 16)}COO · 0:40</span></div>
    ${wave(16)}
   </div>
   <div style="font-size:16px;color:var(--tx2);margin:10px 4px 0">Sync's fixed, training's on track, chat had a short blip.</div>
  </div>
  <div class="cloud lapcloud" style="margin-top:28px"><div class="body"><div class="in">
   <div class="col" style="flex:1;min-width:0">
    <div class="row" style="gap:8px">${icon("megaphone", 16)}<span class="who" style="font-size:15px">CMO</span></div>
    <div style="font-size:23px;font-weight:700;line-height:1.3;margin:6px 0 14px">“Study with me” is ready. Post it Monday?</div>
    <div class="row" style="gap:10px"><span class="btn go" style="height:52px;padding:0 24px;font-size:18px">${icon("check", 16)}Yes, post it</span><span class="btn" style="height:52px;padding:0 24px;font-size:18px">Send changes</span></div>
    <div class="say-it" style="margin-top:12px">${icon("voice", 16)}Or just say it</div>
   </div>
   <div class="col" style="align-items:center;gap:6px;font-size:15px;font-weight:600">
    <div style="position:relative;width:92px;height:112px;border-radius:16px;overflow:hidden;background:linear-gradient(180deg,#2f6fc4,#8fc0ee);box-shadow:0 0 0 2px ${CT.buttonOutline}">
     <div style="position:absolute;left:10px;top:4px">${skyling("ray", "celebrate", 72)}</div>
     <span class="play" style="position:absolute;right:6px;bottom:6px;width:34px;height:34px;background:#13213dcc;color:#fff">${icon("play", 16)}</span>
    </div>Watch
   </div>
  </div></div></div>
  <div class="glass row" style="margin-top:24px;height:76px;border-radius:999px;padding:0 8px 0 12px;gap:14px">
   <span class="row" style="gap:8px;height:48px;padding:0 16px 0 10px;border-radius:999px;font-size:16px;font-weight:600;background:#233f68;box-shadow:0 0 0 1px rgb(125 179 242 / .35)">${icon("chat", 24)}Meeting room<span class="dot" style="position:static;margin-left:4px;box-shadow:none">3</span></span>
   <span style="flex:1;font-size:19px;color:var(--mu)">or type…</span>
   <span class="yellow row" style="height:60px;padding:0 30px 0 22px;border-radius:999px;gap:10px;font:700 20px Geist">${icon("voice", 32)}Hold to talk</span>
  </div>
 </section>
</main>`,
      `.rail{position:absolute;left:0;top:0;bottom:0;width:104px;display:flex;flex-direction:column;align-items:center;gap:18px;padding-top:34px}
.rail a{position:relative;display:flex;flex-direction:column;align-items:center;gap:7px;width:96px;padding:8px 0;font-size:14px;font-weight:500;color:var(--tx2)}
.rail a.on{color:var(--tx);font-weight:600}.rail a.on:before{content:"";position:absolute;left:-4px;top:2px;bottom:2px;width:3px;border-radius:3px;background:var(--ac)}
.scene{position:absolute;left:212px;right:124px;top:84px;bottom:0;border-radius:34px 34px 0 0;overflow:hidden}
.lapcloud .in{display:flex;gap:18px;align-items:center;padding:2px 0 6px}` + cloudCss(".lapcloud", 3, 22),
    ),
  };
}

// ---------------------------------------------------------------- render
const words: Record<string, number> = {};
const browser = await chromium.launch({ args: ["--no-sandbox"] });
for (const [name, f] of Object.entries(files)) {
  const file = resolve(OUT, name + ".html");
  writeFileSync(file, f.html);
  const ctx = await browser.newContext({ viewport: { width: f.w, height: f.h }, deviceScaleFactor: f.dpr });
  const p = await ctx.newPage();
  await p.goto("file://" + file);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForLoadState("networkidle");
  words[name] = await p.evaluate(() => document.body.innerText.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length);
  // headless Chromium now and then fails a capture of a blurred page; one retry is enough
  await p.screenshot({ path: resolve(OUT, name + ".png") }).catch(() => p.waitForTimeout(500).then(() => p.screenshot({ path: resolve(OUT, name + ".png") })));
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(words));
