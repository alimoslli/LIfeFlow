// HQ v6, Team as a constellation (owner, 2026-11-29: "have me in the middle, connected to the COO ... the 8 agents
// connected to us ... the other subagents connected to each agent ... see the info by clicking ... all fit on the phone").
// Run from the repo root: npx tsx docs/design/2026-11-29-headquarters-platform/v6/team/build.mts
// Same sky, fonts, pixel icons and dock as ../build.mts. All data is made up (Sample data).
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COLOR, MONO, PIXEL_PALETTE, SOFT } from "../../../../../src/components/pixel/art";

const OUT = dirname(fileURLToPath(import.meta.url));
const FONTS = "../../fonts";
const PEOPLE = "../../v5/people";
const INK = "#262320";
const W = 390, H = 844, SAFE_TOP = 59, SAFE_BOTTOM = 34;

// ---------------------------------------------------------------- pixel icons (as in ../build.mts; no green, owner)
const NO_GREEN: Record<string, string> = { g: "v", G: "V", e: "V", E: "V", m: "b", M: "B" };
type Rows = readonly string[];
function rowsSvg(layers: { rows: Rows; mono?: boolean }[], px: number) {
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
  return `<svg class="px" width="${px}" height="${px}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}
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
function icon(name: string, px = 32) {
  if (name in NEW) return rowsSvg([{ rows: NEW[name] }], px);
  if (name in MONO) return rowsSvg([{ rows: (MONO as any)[name], mono: true }], px);
  const layers: { rows: Rows }[] = [{ rows: (COLOR as any)[name] }];
  if ((SOFT as any)[name]) layers.push({ rows: (SOFT as any)[name] });
  return rowsSvg(layers, px);
}
// the Chief Design Officer's own icon: a painter's palette (the app's "pencil" reads as a clipboard at this size)
NEW.palette = drawIcon([
  (s) => {
    for (let y = 2; y <= 13; y++)
      for (let x = 1; x <= 14; x++) {
        const dx = (x - 7.5) / 6.9,
          dy = (y - 7.5) / 5.9;
        if (dx * dx + dy * dy > 1) continue;
        if ((x - 10.5) ** 2 + (y - 10.6) ** 2 < 3.2) continue; // the thumb hole
        s(x, y, x >= 12 || y >= 12 ? "D" : "d");
      }
    s(4, 3, "c");
    s(5, 3, "c");
    s(3, 4, "c");
    for (const [x, y, c] of [
      [4, 6, "r"],
      [7, 4, "y"],
      [10, 5, "b"],
      [5, 9, "v"],
    ] as [number, number, string][]) {
      s(x, y, c);
      s(x + 1, y, c);
      s(x, y + 1, c);
      s(x + 1, y + 1, c);
    }
  },
]);

// ---------------------------------------------------------------- the night sky's faint stars (never on a node)
function rng(seed: number) {
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
}
// dots and Home's small white crosses; never on a node, a team star or a line (so nothing reads as a stray team star)
type Seg = [number, number, number, number];
const segDist = (x: number, y: number, [a, b, c, d]: Seg) => {
  const vx = c - a, vy = d - b, l2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((x - a) * vx + (y - b) * vy) / l2));
  return Math.hypot(x - (a + t * vx), y - (b + t * vy));
};
function skyStars(keepOut: [number, number, number, number][], segs: Seg[], seed = 31, n = 150) {
  const r = rng(seed);
  let s = "";
  const free = (x: number, y: number, m: number) =>
    x > 14 && x < W - 14 && y > 96 && y < 724 && !keepOut.some(([a, b, c, d]) => x > a - m && x < c + m && y > b - m && y < d + m) && segs.every((g) => segDist(x, y, g) > 6 + m);
  for (let i = 0; i < n; i++) {
    const x = r() * W,
      y = 96 + r() * 640;
    const big = r() > 0.9,
      o = 0.16 + r() * 0.36;
    if (!free(x, y, 0)) continue;
    s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${big ? 2.5 : 1.5}" height="${big ? 2.5 : 1.5}" fill="#fff" opacity="${o.toFixed(2)}"/>`;
  }
  // Home's small white crosses: a few, well clear of everything
  const put: P[] = [];
  for (let i = 0; i < 600 && put.length < 6; i++) {
    const x = Math.round(r() * W),
      y = Math.round(100 + r() * 620);
    if (!free(x, y, 16) || put.some((q) => Math.hypot(q.x - x, q.y - y) < 110)) continue;
    put.push({ x, y });
    s += `<g class="cross" fill="#fff" opacity=".7"><rect x="${x - 4}" y="${y}" width="10" height="2"/><rect x="${x}" y="${y - 4}" width="2" height="10"/></g>`;
  }
  return s;
}

// ---------------------------------------------------------------- people (sample data)
type Member = { name: string; job: string; working?: boolean };
type Head = { key: string; title: string; name: string; icon: string; fill: string; job: string; team: Member[]; working?: boolean; pron?: string };
const COO: Head = { key: "coo", title: "COO", name: "Maya Lin", icon: "flag", fill: "#fff1d2", job: "Runs the team day to day and tells you what needs you.", team: [], working: true };
// four above you, left to right, then four below, right to left. Eight clearly different hues (no green),
// each well over 3:1 on the night sky.
const HEADS: Head[] = [
  { key: "cfo", title: "CFO", name: "Victor Hale", pron: "His", icon: "money", fill: "#f5968a", job: "Watches the money and the spend limits.", team: [{ name: "Ruth Kim", job: "Checks prices and spending" }] },
  {
    key: "design", title: "Chief Design Officer", name: "Owen Park", pron: "His", icon: "palette", fill: "#ffdb6a", job: "Decides what the app does and how it looks.",
    team: [
      { name: "Nina Brooks", job: "Draws the screens" },
      { name: "Ethan Ross", job: "Watches how students use the app" },
    ],
  },
  {
    key: "cto", title: "CTO", name: "Priya Shah", pron: "Her", icon: "code", fill: "#bba6f6", job: "Builds the app and keeps it working.", working: true,
    team: [
      { name: "Sam Ortiz", job: "Checks every code change", working: true },
      { name: "Leo Chen", job: "Keeps the app up and fast", working: true },
      { name: "Ava Kim", job: "Keeps the data correct" },
      { name: "Ben Carter", job: "Puts updates live" },
    ],
  },
  {
    key: "qa", title: "Quality & Security", name: "Grace Moreno", pron: "Her", icon: "shield", fill: "#ffc58e", job: "Tests everything and keeps data safe.",
    team: [
      { name: "Tara Nguyen", job: "Tests every screen" },
      { name: "Daniel Ross", job: "Keeps accounts and data safe" },
      { name: "Hannah Wolfe", job: "Tracks the legal rules" },
    ],
  },
  {
    key: "ai", title: "Chief AI Officer", name: "Kenji Mori", pron: "His", icon: "chip", fill: "#82a4f4", job: "Trains our own AI and checks its answers.", working: true,
    team: [
      { name: "Sofia Alvarez", job: "Writes real-life tests for the skyling" },
      { name: "Ezra Lane", job: "Checks the skyling's answers", working: true },
      { name: "Mina Patel", job: "Scores the answers" },
    ],
  },
  { key: "fb", title: "Customer Feedback", name: "Rosa Delgado", pron: "Her", icon: "feedback", fill: "#ffb0c6", job: "Turns what users say into fixes.", team: [{ name: "Noah Price", job: "Answers people's reports" }] },
  {
    key: "cmo", title: "CMO", name: "Chloe Dubois", pron: "Her", icon: "megaphone", fill: "#e284d9", job: "Makes the videos and gets people to find us.", working: true,
    team: [
      { name: "Marcus Hill", job: "Makes the videos", working: true },
      { name: "Zoe Adams", job: "Talks with our followers" },
      { name: "Jade Morgan", job: "Works with schools" },
      { name: "Liam Foster", job: "Sees what brings people in" },
    ],
  },
  { key: "res", title: "Head of Research", name: "Aaron Blake", pron: "His", icon: "find", fill: "#74d6fb", job: "Finds out what students need next.", team: [] },
];
const initialsOf = (name: string) =>
  name
    .split(" ")
    .map((w) => w[0])
    .join("");

// ---------------------------------------------------------------- the map's geometry
// You in the middle, the COO right beside you, inside one soft sun-lit ring ("us") that hugs the two of you.
// The eight heads sit the same step out from that ring, four in an arc above and four below, evenly spaced, so every
// spoke is the same length. (A phone is too narrow for heads at your sides: their spokes would be stubs.)
const TOP_FREE = 100, BOTTOM_FREE = 738 - 20; // under Sample data, above the dock
const CX = 195;
// the pair, side by side, with a clear gap so the bright line between you and the COO reads at a glance
const YOU_D = 102, COO_D = 74, GAP = 40;
// the pair is centred as a whole (you are bigger, so your centre sits left of the middle)
const PAIR_HALF = (YOU_D + GAP + COO_D) / 2;
const C1 = CX - PAIR_HALF + YOU_D / 2, C2 = CX + PAIR_HALF - COO_D / 2;
// "us": one soft halo round the two of you, clear of both by at least 12 pt, where every head's line lands
const US = { rx: PAIR_HALF + 18, ry: YOU_D / 2 + 22 };
let STEP = 150; // halo edge to head centre, the same for every head (solved below to fill the screen)
const STEP_MAX = 162; // longer spokes would flatten the arcs into two rows
const SIDE = 140; // the outer heads' centres stay this close to the middle (stars fan up or down there)
const NODE = 60;
const STAR_AT = 44, FAN = 34; // a team star's distance from its head's centre; degrees between stars
const EDGE = 18; // every star stays this far inside the screen
type P = { x: number; y: number };
const f1 = (n: number) => n.toFixed(1);
const rad = (d: number) => (d * Math.PI) / 180;
const at = (p: P, deg: number, dist: number): P => ({ x: p.x + Math.sin(rad(deg)) * dist, y: p.y - Math.cos(rad(deg)) * dist });

// the top half of the halo's edge, left to right, relative to (CX, CY): t in [0, 1]; each head sits out along the normal
function headCurve(t: number) {
  const a = -Math.PI / 2 + t * Math.PI;
  const hx = US.rx * Math.sin(a), hy = -US.ry * Math.cos(a);
  let nx = Math.sin(a) / US.rx, ny = -Math.cos(a) / US.ry;
  const l = Math.hypot(nx, ny);
  nx /= l;
  ny /= l;
  return { ring: { x: hx, y: hy }, head: { x: hx + nx * STEP, y: hy + ny * STEP }, n: { x: nx, y: ny } };
}
// the top arc, from the left limit to the right limit, split into four even lengths; the bottom arc mirrors it
const SAMPLES = 4000;
let arc = Array.from({ length: SAMPLES + 1 }, (_, i) => headCurve(i / SAMPLES)).filter((c) => Math.abs(c.head.x) <= SIDE);
const flip = (c: ReturnType<typeof headCurve>) => ({ ring: { x: -c.ring.x, y: -c.ring.y }, head: { x: -c.head.x, y: -c.head.y }, n: { x: -c.n.x, y: -c.n.y } });
let placed: ReturnType<typeof headCurve>[] = [];
function place() {
  arc = Array.from({ length: SAMPLES + 1 }, (_, i) => headCurve(i / SAMPLES)).filter((c) => Math.abs(c.head.x) <= SIDE);
  const cum: number[] = [0];
  for (let i = 1; i < arc.length; i++) cum.push(cum[i - 1] + Math.hypot(arc[i].head.x - arc[i - 1].head.x, arc[i].head.y - arc[i - 1].head.y));
  const topArc = [0, 1, 2, 3].map((i) => arc[cum.findIndex((c) => c >= (i / 3) * cum[cum.length - 1] - 1e-6)]);
  placed = [...topArc, ...topArc.map(flip)]; // the bottom four run right to left
}

// the whole constellation, centred between Sample data and the dock
let CY = 0;
const geo = new Map<string, { p: P; ring: P; n: P; stars: P[] }>();
function layout(cy: number) {
  place();
  geo.clear();
  HEADS.forEach((h, i) => {
    const c = placed[i];
    const p = { x: CX + c.head.x, y: cy + c.head.y };
    const ring = { x: CX + c.ring.x, y: cy + c.ring.y };
    const out = (Math.atan2(c.n.x, -c.n.y) * 180) / Math.PI;
    // fan the team outward; turn the fan toward up or down (away from the middle) until every star is on screen
    const away = p.y < cy ? -1 : 1;
    let stars: P[] = [];
    for (let k = 0; k <= 30; k++) {
      const target = away < 0 ? 0 : out > 0 ? 180 : -180;
      const centre = out + k * 3 * Math.sign(target - out);
      stars = h.team.map((_, m) => at(p, centre + (m - (h.team.length - 1) / 2) * FAN, STAR_AT));
      if (stars.every((q) => q.x > EDGE + 4 && q.x < W - EDGE - 4)) break;
    }
    geo.set(h.key, { p, ring, n: c.n, stars });
  });
}
function extent() {
  let top = Infinity, bottom = -Infinity;
  for (const g of geo.values()) {
    top = Math.min(top, g.p.y - NODE / 2 - 8, ...g.stars.map((q) => q.y - 6));
    bottom = Math.max(bottom, g.p.y + NODE / 2 + 8, ...g.stars.map((q) => q.y + 6));
  }
  return { top, bottom };
}
// the longest even spoke that still fits between Sample data and the dock, so the map fills the screen calmly
for (let s = STEP_MAX; s >= 110; s -= 2) {
  STEP = s;
  layout(0);
  const { top, bottom } = extent();
  if (bottom - top <= BOTTOM_FREE - TOP_FREE) break;
}
{
  const { top, bottom } = extent();
  CY = Math.round((TOP_FREE + BOTTOM_FREE) / 2 - (top + bottom) / 2);
  layout(CY);
}
const YOU = { x: C1, y: CY, d: YOU_D };
const COOP = { x: C2, y: CY, d: COO_D };
const spot = (h: Head) => geo.get(h.key)!.p;

// only: draw just that head's spoke and team, to lift them above the dimmed map when it's tapped
function lines(picked: string | null, only = false) {
  let s = "";
  for (const h of HEADS) {
    if (only && h.key !== picked) continue;
    const g = geo.get(h.key)!;
    const on = picked === h.key;
    // the spoke: from the ring straight out to the head
    const b = { x: g.p.x - g.n.x * (NODE / 2 + 5), y: g.p.y - g.n.y * (NODE / 2 + 5) };
    s += `<g data-k="${h.key}">`;
    if (on) s += `<line x1="${f1(g.ring.x)}" y1="${f1(g.ring.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="#ffd25e" stroke-width="8" opacity=".22" stroke-linecap="round"/>`;
    s += `<line x1="${f1(g.ring.x)}" y1="${f1(g.ring.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="${on ? "#ffe49a" : "rgb(255 226 160 / .5)"}" stroke-width="${on ? 2.4 : 1.4}" stroke-linecap="round"/>`;
    // the head's team: tiny stars on hair-thin lines, no words; a soft glow only for who's working now
    h.team.forEach((m, i) => {
      const q = g.stars[i];
      const dx = q.x - g.p.x, dy = q.y - g.p.y, l = Math.hypot(dx, dy);
      const e = { x: g.p.x + (dx / l) * (NODE / 2 + 4), y: g.p.y + (dy / l) * (NODE / 2 + 4) };
      const e2 = { x: q.x - (dx / l) * 6, y: q.y - (dy / l) * 6 };
      s += `<line x1="${f1(e.x)}" y1="${f1(e.y)}" x2="${f1(e2.x)}" y2="${f1(e2.y)}" stroke="rgb(214 228 255 / ${on ? 0.7 : 0.34})" stroke-width=".9"/>`;
      if (m.working) s += `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="11" fill="url(#glow-${h.key})"/>`;
      s += `<circle class="tstar" cx="${f1(q.x)}" cy="${f1(q.y)}" r="${m.working ? 3.8 : 3.2}" fill="${h.fill}" opacity="${m.working ? 1 : 0.85}"/>`;
      if (m.working) s += `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="1.5" fill="#fff"/>`;
    });
    s += `</g>`;
  }
  const defs = HEADS.map(
    (h) => `<radialGradient id="glow-${h.key}"><stop offset="0" stop-color="${h.fill}" stop-opacity=".6"/><stop offset="1" stop-color="${h.fill}" stop-opacity="0"/></radialGradient>`,
  ).join("");
  // "us": one soft halo round the two of you (you and the COO share it), where every head's line lands
  const halo = (extra: string) => `<ellipse cx="${CX}" cy="${CY}" rx="${US.rx}" ry="${US.ry}" ${extra}/>`;
  const ring = `${halo(`fill="url(#core)"`)}
   ${halo(`fill="none" stroke="rgb(255 214 120 / .13)" stroke-width="8"`)}
   ${halo(`fill="none" stroke="rgb(255 228 164 / .72)" stroke-width="1.6"`)}`;
  const x1 = YOU.x + YOU.d / 2 + 3,
    x2 = COOP.x - COOP.d / 2 - 3;
  const bond = `<line x1="${x1}" y1="${YOU.y}" x2="${x2}" y2="${COOP.y}" stroke="#ffd25e" stroke-width="12" opacity=".2" stroke-linecap="round"/>
   <line x1="${x1}" y1="${YOU.y}" x2="${x2}" y2="${COOP.y}" stroke="#ffe8a8" stroke-width="4" stroke-linecap="round"/>`;
  return `<svg class="lines" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>${defs}
   <radialGradient id="core"><stop offset="0" stop-color="#ffd25e" stop-opacity=".2"/><stop offset=".75" stop-color="#ffd25e" stop-opacity=".1"/><stop offset="1" stop-color="#ffd25e" stop-opacity=".06"/></radialGradient></defs>
   ${only ? s : ring + s + bond}</svg>`;
}

// a head on the map: a round node in its colour with only its pixel department icon (no words: owner, 2026-11-29)
const node = (h: Head, picked = false) => {
  const p = spot(h);
  return `<button class="node${h.working ? " live" : ""}${picked ? " picked" : ""}" data-k="${h.key}" style="left:${f1(p.x)}px;top:${f1(p.y)}px;--f:${h.fill}" aria-label="${h.title}, ${h.name}">
  <span class="disc" style="width:${NODE}px;height:${NODE}px">${icon(h.icon, 32)}</span></button>`;
};

function keepOut(): [number, number, number, number][] {
  const k: [number, number, number, number][] = [[0, 0, 200, 104]];
  for (const g of geo.values()) {
    k.push([g.p.x - 40, g.p.y - 40, g.p.x + 40, g.p.y + 40]);
    for (const q of g.stars) k.push([q.x - 12, q.y - 12, q.x + 12, q.y + 12]);
  }
  k.push([CX - US.rx - 10, CY - US.ry - 10, CX + US.rx + 10, CY + US.ry + 10]);
  return k;
}
function segs(): Seg[] {
  const out: Seg[] = [];
  for (const h of HEADS) {
    const g = geo.get(h.key)!;
    out.push([g.ring.x, g.ring.y, g.p.x, g.p.y]);
    for (const q of g.stars) out.push([g.p.x, g.p.y, q.x, q.y]);
  }
  return out;
}

const map = (picked: string | null) => `
<div class="sky"></div>
<div class="field${picked ? " up" : ""}">
<svg class="stars" width="${W}" height="${H}" aria-hidden="true">${skyStars(keepOut(), segs())}</svg>
${lines(picked)}
<div class="core-glow" style="left:${YOU.x}px;top:${YOU.y}px"></div>
<button class="you" style="left:${YOU.x}px;top:${YOU.y}px" aria-label="You">
  <img src="${PEOPLE}/ceo-you-avatar.webp" width="${YOU.d}" height="${YOU.d}" alt="">
</button>
<button class="node coo live" style="left:${COOP.x}px;top:${COOP.y}px;--f:${COO.fill}" aria-label="COO, Maya Lin">
  <span class="disc" style="width:${COOP.d}px;height:${COOP.d}px">${icon("flag", 32)}</span>
</button>
${HEADS.map((h) => node(h, picked === h.key)).join("")}
</div>
<span class="sample" style="position:absolute;left:20px;top:calc(var(--safe-top) + 14px);z-index:3">Sample data</span>`;

// ---------------------------------------------------------------- the dock (the app's)
const PLACES: [string, string, string?][] = [
  ["home", "Home"],
  ["chat", "Room", "4"], // the same sample count as Home
  ["team", "Team"],
  ["shift", "Work"],
  ["more", "More"],
];
const dock = (on: string) =>
  `<nav class="dock">${PLACES.map(([ic, n, dot]) => `<a class="${n === on ? "on" : ""}">${icon(ic, 32)}${n}${dot ? `<span class="dot">${dot}</span>` : ""}</a>`).join("")}</nav>`;

// ---------------------------------------------------------------- the sheet a tap brings up (the CTO, tapped)
function sheet(h: Head) {
  return `<div class="scrim"></div>
<section class="sheet" aria-label="${h.title}, ${h.name}">
  <i class="grab"></i>
  <div class="row" style="gap:16px;align-items:center">
    <span class="avatar">
      <span class="ini" style="background:${h.fill}">${initialsOf(h.name)}</span>
      <span class="badge">${icon(h.icon, 16)}</span>
    </span>
    <div class="col" style="flex:1;min-width:0;gap:3px">
      <h2 class="serif">${h.name}</h2>
      <span class="row" style="gap:10px;font-size:16px;color:var(--tx2);font-weight:600">${h.title}${h.working ? `<span class="row" style="gap:7px;font-weight:500;font-size:15px;color:var(--mu)"><i class="livedot"></i>Working now</span>` : ""}</span>
    </div>
    <span class="round x" aria-label="Close">${icon("close", 32)}</span>
  </div>
  <p class="job">${h.job}</p>
  <div class="row" style="gap:10px;margin-top:16px">
    <span class="act yellow">${icon("voice", 32)}Talk</span>
    <span class="act msg">${icon("chat", 32)}Message</span>
  </div>
  <div class="teamhead">${h.pron ?? "Their"} team</div>
  <div class="col members">
    ${h.team
      .map(
        (m) => `<div class="mem">
      <span class="star${m.working ? " on" : ""}" style="--h:${h.fill}"></span>
      <div class="col" style="min-width:0;gap:2px"><span class="row" style="gap:12px"><b>${m.name}</b>${m.working ? `<span class="row now"><i class="livedot sm"></i>Working now</span>` : ""}</span><span>${m.job}</span></div>
    </div>`,
      )
      .join("")}
  </div>
  <i class="homebar"></i>
</section>`;
}

// ---------------------------------------------------------------- styles
const CSS = `
@font-face{font-family:Fraunces;src:url(${FONTS}/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}/geist-latin.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--sun:#f7b955;--page:#152643;--edge:rgb(255 255 255 / .14);
 --safe-top:max(env(safe-area-inset-top),${SAFE_TOP}px);--safe-bottom:max(env(safe-area-inset-bottom),${SAFE_BOTTOM}px)}
html,body{height:100%}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);-webkit-font-smoothing:antialiased;letter-spacing:.01em;background:var(--page);position:relative;overflow:hidden}
button{all:unset}
.px{display:block;flex:none;image-rendering:pixelated}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}
/* sample data: said once, quietly, in a corner (as on Home) */
.sample{font-size:12px;color:var(--tx);opacity:.55;font-weight:500;white-space:nowrap;letter-spacing:.02em}
.round{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--tx)}
.yellow{color:#262320;background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:inset 0 1px 0 #fffb,0 10px 26px -8px rgb(247 181 69 / .75)}
.status{position:absolute;left:0;right:0;top:0;height:54px;padding:18px 34px 0 46px;display:flex;justify-content:space-between;align-items:flex-start;font:600 17px Geist;color:#eef3fb;z-index:20;pointer-events:none}

/* the night sky, a little lighter round the middle where you are */
.sky{position:absolute;inset:0;background:
  radial-gradient(ellipse 250px 330px at ${CX}px ${CY}px,rgb(46 78 134 / .9) 0%,rgb(46 78 134 / 0) 100%),
  linear-gradient(180deg,#152643 0%,#1a3060 42%,#1c3361 68%,#16294b 100%)}
.field{position:absolute;inset:0}
.stars,.lines{position:absolute;left:0;top:0}

/* you, in the middle, with a soft sun glow */
.core-glow{position:absolute;width:190px;height:190px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(closest-side,rgb(255 200 90 / .34),rgb(255 200 90 / .1) 60%,transparent)}
.you{position:absolute;transform:translate(-50%,-50%);display:block}
.you img{display:block;border-radius:50%;object-fit:cover;box-shadow:0 0 0 3px #f7b955,0 0 0 6px rgb(247 185 85 / .2),0 0 26px 4px rgb(255 200 90 / .35),0 14px 30px -10px #000c}

/* a head on the map: a disc in its colour, its pixel icon, nothing else */
.node{position:absolute;transform:translate(-50%,-50%);display:block}
.node .disc{border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 34% 28%,color-mix(in srgb,var(--f) 55%,#fff) 0%,var(--f) 62%,color-mix(in srgb,var(--f) 82%,#5a6b90) 100%);
  box-shadow:0 0 0 2px rgb(255 255 255 / .22),0 0 18px 2px color-mix(in srgb,var(--f) 22%,transparent),0 10px 22px -10px #000c}
/* working now: a soft sun glow round the node */
.node.live .disc{box-shadow:0 0 0 2px rgb(255 232 166 / .95),0 0 0 7px rgb(255 210 94 / .16),0 0 26px 7px rgb(255 210 94 / .36),0 10px 22px -10px #000c}
/* the COO: bigger, warm cream, the same gold ring as you, inside the halo you share */
.node.coo .disc{box-shadow:0 0 0 3px #f7b955,0 0 0 6px rgb(247 185 85 / .2),0 0 24px 4px rgb(255 210 94 / .38),0 10px 22px -10px #000c}
.node.picked .disc{box-shadow:0 0 0 3px #fff,0 0 0 9px rgb(255 228 154 / .42),0 0 34px 10px rgb(255 210 94 / .5)}

/* the dock (the app's) */
.dock{position:absolute;left:12px;right:12px;bottom:var(--safe-bottom);height:72px;border-radius:28px;display:grid;grid-template-columns:repeat(5,1fr);align-items:center;padding:0 6px;
 background:rgb(15 26 46 / .96);box-shadow:inset 0 1px 0 rgb(255 255 255 / .08),0 0 0 1px rgb(255 255 255 / .08);z-index:6}
.dock a{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0 7px;border-radius:20px;font-size:13px;font-weight:600;color:var(--mu)}
.dock a.on{color:var(--tx);background:#233f68}
.dot{position:absolute;top:2px;left:calc(50% + 8px);min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#f08a78;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #0f1a2e}

/* the tapped state: the map dims a little, the head stays bright, a sheet comes up from below */
.scrim{position:absolute;inset:0;background:rgb(16 30 60 / .26);z-index:7}
.under{opacity:0}
.picked-copy{position:absolute;inset:0;z-index:8;pointer-events:none}
/* when the sheet comes up, the map slides up a little so the tapped head, its line and the ring sit clear of it */
.field.up,.picked-copy{transform:translateY(-14px)}
.sheet{position:absolute;left:0;right:0;bottom:0;z-index:9;padding:10px 18px calc(var(--safe-bottom) + 8px);border-radius:30px 30px 0 0;
  background:linear-gradient(180deg,#25416f 0%,#1d3359 100%);box-shadow:inset 0 1px 0 rgb(255 255 255 / .16),0 -14px 34px -12px #0007}
.grab{display:block;width:40px;height:5px;border-radius:3px;background:rgb(255 255 255 / .3);margin:0 auto 14px}
.sheet h2{font-size:26px;line-height:1.15}
.avatar{position:relative;flex:none;margin-left:3px}
.ini{width:64px;height:64px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#152643;font-weight:700;font-size:21px;letter-spacing:.03em;
  box-shadow:0 0 0 3px rgb(255 228 154 / .9),0 0 22px rgb(255 210 94 / .45)}
.badge{position:absolute;right:-14px;bottom:-10px;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#24385d;box-shadow:inset 0 1px 0 var(--edge),0 0 0 2px #25416f}
.sheet .x{width:48px;height:48px;background:rgb(255 255 255 / .08);box-shadow:inset 0 1px 0 var(--edge);color:rgb(200 211 228 / .8);align-self:flex-start;margin-top:-4px}
.livedot{display:block;width:10px;height:10px;border-radius:50%;background:#ffd25e;box-shadow:0 0 0 3px rgb(255 210 94 / .22),0 0 10px 2px rgb(255 210 94 / .55)}
.job{font-size:18px;line-height:1.4;color:var(--tx);margin-top:14px}
.act{flex:1;height:56px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:10px;font:700 18px Geist}
.act.msg{color:var(--tx);background:rgb(255 255 255 / .09);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(255 255 255 / .14)}
.teamhead{margin:22px 4px 8px;font-size:15px;font-weight:600;color:var(--mu)}
.members{gap:14px;padding:0 4px}
.mem{display:flex;align-items:center;gap:16px;min-height:44px}
.mem b{font-size:17px;font-weight:650;line-height:1.25}
.mem div span{font-size:15.5px;color:var(--tx2);line-height:1.3}
.mem .star{flex:none;width:10px;height:10px;margin:0 4px;border-radius:50%;background:var(--h)}
.mem .now{gap:7px;font-size:14px;font-weight:500;color:var(--mu)}
.livedot.sm{width:8px;height:8px;box-shadow:0 0 0 2px rgb(255 210 94 / .22),0 0 8px 2px rgb(255 210 94 / .5)}
.homebar{display:block;position:absolute;left:50%;bottom:8px;width:134px;height:5px;margin-left:-67px;border-radius:3px;background:rgb(238 243 251 / .85)}
`;
const statusBar = `<div class="status" aria-hidden="true"><span>9:41</span><span class="row" style="gap:6px">
 <svg width="18" height="12" viewBox="0 0 18 12"><g fill="#eef3fb"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2.5" width="3" height="9.5" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></g></svg>
 <svg width="26" height="13" viewBox="0 0 26 13"><rect x=".5" y=".5" width="22" height="12" rx="3.5" fill="none" stroke="#eef3fb" opacity=".5"/><rect x="2.5" y="2.5" width="15" height="8" rx="2" fill="#eef3fb"/><rect x="24" y="4.5" width="1.6" height="4" rx=".8" fill="#eef3fb" opacity=".5"/></svg></span></div>`;
const page = (title: string, body: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${title}</title><style>${CSS}</style></head><body>${body}${statusBar}</body></html>`;

// a head the sheet would cut in half fades out with its team, so nothing pokes out above the sheet's edge
const FADE = `<script>{const top=document.querySelector(".sheet").getBoundingClientRect().top;
for(const n of document.querySelectorAll(".field .node[data-k]")){const r=n.getBoundingClientRect();
if(r.bottom>top-14){n.classList.add("under");document.querySelector('.field g[data-k="'+n.dataset.k+'"]')?.classList.add("under")}}
/* the map fades out just above the sheet's edge, so no glow, star or line is cut in half by it */
for(const el of document.querySelectorAll(".field,.picked-copy")){const y=top-el.getBoundingClientRect().top;
const m="linear-gradient(180deg,#000 0,#000 "+(y-64)+"px,transparent "+(y-14)+"px)";el.style.maskImage=m;el.style.webkitMaskImage=m}}</script>`;
// ---------------------------------------------------------------- the two states
const cto = HEADS.find((h) => h.key === "cto")!;
const files: Record<string, string> = {
  "team-map": page("HQ Team", `${map(null)}${dock("Team")}`),
  "team-tapped": page("HQ Team, CTO", `${map("cto")}${dock("Team")}${sheet(cto)}<div class="picked-copy">${lines("cto", true)}${node(cto, true)}</div>${FADE}`),
};

// ---------------------------------------------------------------- render + checks
console.log("CY", CY, "you", YOU, "coo", COOP);
for (const h of HEADS) {
  const g = geo.get(h.key)!;
  console.log(h.key.padEnd(7), "head", f1(g.p.x), f1(g.p.y), "spoke", f1(Math.hypot(g.p.x - g.ring.x, g.p.y - g.ring.y) - NODE / 2 - 5), "stars", g.stars.map((q) => `${q.x.toFixed(0)},${q.y.toFixed(0)}`).join(" "));
}
const browser = await chromium.launch({ args: ["--no-sandbox"] });
for (const [name, html] of Object.entries(files)) {
  const file = resolve(OUT, name + ".html");
  writeFileSync(file, html);
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3 });
  const p = await ctx.newPage();
  await p.goto("file://" + file);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForLoadState("networkidle");
  const report = await p.evaluate(() => {
    const out: string[] = [];
    const boxes = [...document.querySelectorAll(".field .node:not(.under) .disc,.you img,.sample")].map((e) => ({ t: e.closest("[aria-label]")?.getAttribute("aria-label") ?? e.className, r: e.getBoundingClientRect() }));
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i].r;
      if (a.left < 8 || a.right > innerWidth - 8) out.push(`near edge: ${boxes[i].t}`);
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j].r;
        if (a.left < b.right + 10 && b.left < a.right + 10 && a.top < b.bottom + 10 && b.top < a.bottom + 10) out.push(`close: ${boxes[i].t} / ${boxes[j].t}`);
      }
    }
    const dock = document.querySelector(".dock")!.getBoundingClientRect();
    for (const b of boxes) if (b.r.bottom > dock.top - 12) out.push(`over dock: ${b.t}`);
    for (const c of document.querySelectorAll(".tstar")) {
      const r = c.getBoundingClientRect();
      if (r.left < 16 || r.right > innerWidth - 16 || r.bottom > dock.top - 12 || r.top < 104) out.push(`star near edge ${Math.round(r.left)},${Math.round(r.top)}`);
    }
    for (const n of document.querySelectorAll(".field .node.under")) out.push(`faded ${n.getAttribute("aria-label")}`);
    const sheet = document.querySelector(".sheet")?.getBoundingClientRect();
    if (sheet) out.push(`sheet top ${Math.round(sheet.top)}`);
    for (const e of document.querySelectorAll(".act,.round,.dock a,.field .node")) {
      const r = e.getBoundingClientRect();
      if (r.height < 44) out.push(`small target ${e.className} ${r.height}`);
    }
    return out;
  });
  console.log(name, JSON.stringify(report));
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  await ctx.close();
}
await browser.close();
