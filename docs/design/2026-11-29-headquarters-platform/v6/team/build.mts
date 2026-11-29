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
function skyStars(keepOut: [number, number, number, number][], seed = 31, n = 150) {
  const r = rng(seed);
  let s = "";
  const free = (x: number, y: number) => x > 12 && x < W - 12 && !keepOut.some(([a, b, c, d]) => x > a && x < c && y > b && y < d);
  for (let i = 0; i < n; i++) {
    const x = r() * W,
      y = 96 + r() * (H - 230);
    const big = r() > 0.9,
      o = 0.14 + r() * 0.36;
    if (!free(x, y)) continue;
    s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${big ? 2.5 : 1.5}" height="${big ? 2.5 : 1.5}" fill="#fff" opacity="${o.toFixed(2)}"/>`;
  }
  return s;
}
// the app's little sun-coloured sparkle (as on Home)
const sparkle = (x: number, y: number, size = 18, op = 1) =>
  `<svg class="px" style="position:absolute;left:${x}px;top:${y}px;opacity:${op}" width="${size}" height="${size}" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true"><g fill="#f7b955"><rect x="4" y="0" width="1" height="9"/><rect x="0" y="4" width="9" height="1"/><rect x="3" y="2" width="3" height="5"/><rect x="2" y="3" width="5" height="3"/></g><rect x="4" y="3" width="1" height="1" fill="#fff1d2"/></svg>`;

// ---------------------------------------------------------------- people (sample data)
type Member = { name: string; job: string };
type Head = { key: string; title: string; name: string; icon: string; fill: string; job: string; team: Member[]; working?: boolean; deg?: number; pron?: string };
const COO: Head = { key: "coo", title: "COO", name: "Maya Lin", icon: "flag", fill: "#fff1d2", job: "Runs the team day to day and tells you what needs you.", team: [], working: true };
// clockwise from the top right; deg is where the head sits round the two of you (0 = straight up)
const HEADS: Head[] = [
  {
    key: "cto", deg: 22.5, title: "CTO", name: "Priya Shah", pron: "Her", icon: "code", fill: "#ffc98a", job: "Builds the app and keeps it working.", working: true,
    team: [
      { name: "Sam Ortiz", job: "Checks every code change" },
      { name: "Leo Chen", job: "Keeps the app up and fast" },
      { name: "Ava Kim", job: "Keeps the data correct" },
      { name: "Ben Carter", job: "Puts updates live" },
    ],
  },
  {
    key: "ai", deg: 67.5, title: "Chief AI Officer", name: "Kenji Mori", pron: "His", icon: "chip", fill: "#a9c8f2", job: "Trains our own AI and checks its answers.", working: true,
    team: [
      { name: "Sofia Alvarez", job: "Writes real-life tests for the skyling" },
      { name: "Ezra Lane", job: "Checks the skyling's answers" },
      { name: "Mina Patel", job: "Scores the answers" },
    ],
  },
  {
    key: "qa", deg: 112.5, title: "Quality & Security", name: "Grace Moreno", pron: "Her", icon: "shield", fill: "#f7c1b0", job: "Tests everything and keeps data safe.",
    team: [
      { name: "Tara Nguyen", job: "Tests every screen" },
      { name: "Daniel Ross", job: "Keeps accounts and data safe" },
      { name: "Hannah Wolfe", job: "Tracks the legal rules" },
    ],
  },
  { key: "fb", deg: 157.5, title: "Customer Feedback", name: "Rosa Delgado", pron: "Her", icon: "feedback", fill: "#c9d6ec", job: "Turns what users say into fixes.", team: [{ name: "Noah Price", job: "Answers people's reports" }] },
  { key: "res", deg: 202.5, title: "Head of Research", name: "Aaron Blake", pron: "His", icon: "find", fill: "#ffe9b8", job: "Finds out what students need next.", team: [] },
  {
    key: "cmo", deg: 247.5, title: "CMO", name: "Chloe Dubois", pron: "Her", icon: "megaphone", fill: "#cfc6f5", job: "Makes the videos and gets people to find us.", working: true,
    team: [
      { name: "Marcus Hill", job: "Makes the videos" },
      { name: "Zoe Adams", job: "Talks with our followers" },
      { name: "Jade Morgan", job: "Works with schools" },
      { name: "Liam Foster", job: "Sees what brings people in" },
    ],
  },
  { key: "cfo", deg: 292.5, title: "CFO", name: "Victor Hale", pron: "His", icon: "money", fill: "#f7a08f", job: "Watches the money and the spend limits.", team: [{ name: "Ruth Kim", job: "Checks prices and spending" }] },
  {
    key: "design", deg: 337.5, title: "Chief Design Officer", name: "Owen Park", pron: "His", icon: "palette", fill: "#ffd66b", job: "Decides what the app does and how it looks.",
    team: [
      { name: "Nina Brooks", job: "Draws the screens" },
      { name: "Ethan Ross", job: "Watches how students use the app" },
    ],
  },
];
const initialsOf = (name: string) =>
  name
    .split(" ")
    .map((w) => w[0])
    .join("");

// ---------------------------------------------------------------- the map's geometry
// You in the middle, the COO beside you; the eight heads ring round the two of you like a constellation.
const CORE = { x: 196, y: 414 };
const YOU = { x: 150, y: CORE.y, d: 104 };
const COOP = { x: 266, y: CORE.y, d: 68 };
const US = { rx: 128, ry: 80 }; // the soft ring round the two of you: "us", where the heads' lines land
const RING = { rx: 140, ry: 248 }; // where the heads sit
const NODE = 56;
const STAR_AT = 44; // a team star's distance from its head's centre
const at = (x: number, y: number, deg: number, dist: number) => ({ x: x + Math.sin((deg * Math.PI) / 180) * dist, y: y - Math.cos((deg * Math.PI) / 180) * dist });
const spot = (h: Head) => ({ x: CORE.x + Math.sin(((h.deg ?? 0) * Math.PI) / 180) * RING.rx, y: CORE.y - Math.cos(((h.deg ?? 0) * Math.PI) / 180) * RING.ry });
// a head's team fans out on its outer side, 36 degrees apart
const fan = (h: Head) => h.team.map((_, i) => (h.deg ?? 0) + (i - (h.team.length - 1) / 2) * 36);
const f1 = (n: number) => n.toFixed(1);

// only: draw just that head's line and team, to lift them above the dimmed map when it's tapped
function lines(picked: string | null, only = false) {
  let s = "";
  for (const h of HEADS) {
    if (only && h.key !== picked) continue;
    const p = spot(h);
    const dx = p.x - CORE.x,
      dy = p.y - CORE.y,
      len = Math.hypot(dx, dy);
    const t = 1 / Math.sqrt((dx / US.rx) ** 2 + (dy / US.ry) ** 2);
    const a = { x: CORE.x + dx * t, y: CORE.y + dy * t };
    const b = { x: p.x - (dx / len) * (NODE / 2 + 6), y: p.y - (dy / len) * (NODE / 2 + 6) };
    const on = picked === h.key;
    s += `<line x1="${f1(a.x)}" y1="${f1(a.y)}" x2="${f1(b.x)}" y2="${f1(b.y)}" stroke="${on ? "#ffe49a" : "rgb(214 228 255 / .38)"}" stroke-width="${on ? 2 : 1.3}" stroke-linecap="round"/>`;
    s += `<circle cx="${f1(a.x)}" cy="${f1(a.y)}" r="2.2" fill="${on ? "#ffe49a" : "rgb(226 236 255 / .62)"}"/>`;
    // the head's team: tiny stars on hair-thin lines, no words
    for (const deg of fan(h)) {
      const q = at(p.x, p.y, deg, STAR_AT);
      const e = at(p.x, p.y, deg, NODE / 2 + 4);
      const e2 = at(p.x, p.y, deg, STAR_AT - 6);
      s += `<line x1="${f1(e.x)}" y1="${f1(e.y)}" x2="${f1(e2.x)}" y2="${f1(e2.y)}" stroke="rgb(214 228 255 / ${on ? 0.7 : 0.34})" stroke-width=".9"/>`;
      s += `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="10" fill="url(#glow-${h.key})"/>`;
      s += `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="3.6" fill="${h.fill}"/><circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="1.5" fill="#fff"/>`;
    }
  }
  const defs = HEADS.map(
    (h) => `<radialGradient id="glow-${h.key}"><stop offset="0" stop-color="${h.fill}" stop-opacity=".5"/><stop offset="1" stop-color="${h.fill}" stop-opacity="0"/></radialGradient>`,
  ).join("");
  const ring = `<ellipse cx="${CORE.x}" cy="${CORE.y}" rx="${US.rx}" ry="${US.ry}" fill="url(#core)" stroke="rgb(255 214 120 / .36)" stroke-width="1.5" stroke-dasharray="0.1 7" stroke-linecap="round"/>`;
  const x1 = YOU.x + YOU.d / 2 + 3,
    x2 = COOP.x - COOP.d / 2 - 3;
  const bond = `<line x1="${x1}" y1="${YOU.y}" x2="${x2}" y2="${COOP.y}" stroke="#ffd25e" stroke-width="10" opacity=".22" stroke-linecap="round"/>
   <line x1="${x1}" y1="${YOU.y}" x2="${x2}" y2="${COOP.y}" stroke="#ffe49a" stroke-width="3" stroke-linecap="round"/>`;
  return `<svg class="lines" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>${defs}
   <radialGradient id="core"><stop offset="0" stop-color="#ffd25e" stop-opacity=".14"/><stop offset=".75" stop-color="#ffd25e" stop-opacity=".05"/><stop offset="1" stop-color="#ffd25e" stop-opacity="0"/></radialGradient></defs>
   ${only ? s : ring + s + bond}</svg>`;
}

// a head on the map: a round node in its colour with only its pixel department icon (no words: owner, 2026-11-29)
const node = (h: Head, picked = false) => {
  const p = spot(h);
  return `<button class="node${h.working ? " live" : ""}${picked ? " picked" : ""}" style="left:${f1(p.x)}px;top:${f1(p.y)}px;--f:${h.fill}" aria-label="${h.title}, ${h.name}">
  <span class="disc" style="width:${NODE}px;height:${NODE}px">${icon(h.icon, 32)}</span></button>`;
};

function keepOut(): [number, number, number, number][] {
  const k: [number, number, number, number][] = [[0, 0, 200, 104]];
  for (const h of HEADS) {
    const p = spot(h);
    k.push([p.x - 40, p.y - 40, p.x + 40, p.y + 40]);
    for (const deg of fan(h)) {
      const q = at(p.x, p.y, deg, STAR_AT);
      k.push([q.x - 12, q.y - 12, q.x + 12, q.y + 12]);
    }
  }
  k.push([CORE.x - US.rx - 6, CORE.y - US.ry - 6, CORE.x + US.rx + 6, CORE.y + US.ry + 6]);
  return k;
}

const map = (picked: string | null) => `
<div class="sky"></div>
<svg class="stars" width="${W}" height="${H}" aria-hidden="true">${skyStars(keepOut())}</svg>
${sparkle(326, 116, 18, 0.9)}${sparkle(30, 196, 14, 0.7)}${sparkle(344, 676, 14, 0.6)}
${lines(picked)}
<div class="core-glow" style="left:${YOU.x}px;top:${YOU.y}px"></div>
<button class="you" style="left:${YOU.x}px;top:${YOU.y}px" aria-label="You">
  <img src="${PEOPLE}/ceo-you-avatar.webp" width="${YOU.d}" height="${YOU.d}" alt="">
</button>
<button class="node coo live" style="left:${COOP.x}px;top:${COOP.y}px;--f:${COO.fill}" aria-label="COO, Maya Lin">
  <span class="disc" style="width:${COOP.d}px;height:${COOP.d}px">${icon("flag", 32)}</span>
</button>
${HEADS.map((h) => node(h, picked === h.key)).join("")}
<span class="sample" style="position:absolute;left:20px;top:calc(var(--safe-top) + 12px);z-index:3">Sample data</span>`;

// ---------------------------------------------------------------- the dock (the app's)
const PLACES: [string, string, string?][] = [
  ["home", "Home"],
  ["chat", "Room", "3"],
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
  <div class="row" style="gap:14px;align-items:center">
    <span style="position:relative;flex:none">
      <span class="ini" style="width:62px;height:62px;background:${h.fill}">${initialsOf(h.name)}</span>
      <span class="badge">${icon(h.icon, 16)}</span>
    </span>
    <div class="col" style="flex:1;min-width:0;gap:3px">
      <h2 class="serif">${h.name}</h2>
      <span class="row" style="gap:10px;font-size:16px;color:var(--tx2);font-weight:600">${h.title}${h.working ? `<span class="row" style="gap:7px;font-weight:500;font-size:15px;color:var(--mu)"><i class="livedot"></i>Working now</span>` : ""}</span>
    </div>
    <span class="round x" aria-label="Close">${icon("close", 16)}</span>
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
      <span class="star" style="--h:${h.fill}"></span>
      <div class="col" style="min-width:0;gap:2px"><b>${m.name}</b><span>${m.job}</span></div>
    </div>`,
      )
      .join("")}
  </div>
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
.sample{font-size:12px;color:var(--mu);border:1px dashed rgb(161 174 194 / .6);border-radius:8px;padding:2px 8px;white-space:nowrap;font-weight:500}
.round{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--tx)}
.yellow{color:#262320;background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:inset 0 1px 0 #fffb,0 10px 26px -8px rgb(247 181 69 / .75)}
.status{position:absolute;left:0;right:0;top:0;height:54px;padding:18px 34px 0 46px;display:flex;justify-content:space-between;align-items:flex-start;font:600 17px Geist;color:#eef3fb;z-index:20;pointer-events:none}

/* the night sky, a little lighter round the middle where you are */
.sky{position:absolute;inset:0;background:
  radial-gradient(ellipse 250px 330px at ${CORE.x}px ${CORE.y}px,rgb(46 78 134 / .9) 0%,rgb(46 78 134 / 0) 100%),
  linear-gradient(180deg,#152643 0%,#1a3060 42%,#1c3361 68%,#16294b 100%)}
.stars,.lines{position:absolute;left:0;top:0}

/* you, in the middle, with a soft sun glow */
.core-glow{position:absolute;width:230px;height:230px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(closest-side,rgb(255 200 90 / .38),rgb(255 200 90 / .12) 58%,transparent)}
.you{position:absolute;transform:translate(-50%,-50%);display:block}
.you img{display:block;border-radius:50%;object-fit:cover;box-shadow:0 0 0 3px #f7b955,0 0 0 8px rgb(247 185 85 / .2),0 0 34px 6px rgb(255 200 90 / .35),0 14px 30px -10px #000c}

/* a head on the map: a disc in its colour, its pixel icon, nothing else */
.node{position:absolute;transform:translate(-50%,-50%);display:block}
.node .disc{border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 34% 28%,color-mix(in srgb,var(--f) 55%,#fff) 0%,var(--f) 62%,color-mix(in srgb,var(--f) 82%,#5a6b90) 100%);
  box-shadow:0 0 0 2px rgb(255 255 255 / .22),0 0 18px 2px color-mix(in srgb,var(--f) 22%,transparent),0 10px 22px -10px #000c}
/* working now: a soft sun glow round the node */
.node.live .disc{box-shadow:0 0 0 2px rgb(255 232 166 / .95),0 0 0 7px rgb(255 210 94 / .16),0 0 26px 7px rgb(255 210 94 / .36),0 10px 22px -10px #000c}
.node.coo .disc{box-shadow:0 0 0 3px #ffe49a,0 0 0 8px rgb(255 210 94 / .18),0 0 30px 8px rgb(255 210 94 / .4),0 10px 22px -10px #000c}
.node.picked .disc{box-shadow:0 0 0 3px #fff,0 0 0 9px rgb(255 228 154 / .42),0 0 34px 10px rgb(255 210 94 / .5)}

/* the dock (the app's) */
.dock{position:absolute;left:12px;right:12px;bottom:var(--safe-bottom);height:72px;border-radius:28px;display:grid;grid-template-columns:repeat(5,1fr);align-items:center;padding:0 6px;
 background:rgb(15 26 46 / .96);box-shadow:inset 0 1px 0 rgb(255 255 255 / .08),0 0 0 1px rgb(255 255 255 / .08);z-index:6}
.dock a{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0 7px;border-radius:20px;font-size:13px;font-weight:600;color:var(--mu)}
.dock a.on{color:var(--tx);background:#233f68}
.dot{position:absolute;top:2px;left:calc(50% + 8px);min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#f08a78;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #0f1a2e}

/* the tapped state: the map dims a little, the head stays bright, a sheet comes up from below */
.scrim{position:absolute;inset:0;background:rgb(9 17 34 / .44);z-index:7}
.picked-copy{position:absolute;inset:0;z-index:8;pointer-events:none}
.sheet{position:absolute;left:0;right:0;bottom:0;z-index:9;padding:10px 18px calc(var(--safe-bottom) + 6px);border-radius:30px 30px 0 0;
  background:linear-gradient(180deg,#25416f 0%,#1d3359 100%);box-shadow:inset 0 1px 0 rgb(255 255 255 / .16),0 -20px 50px -10px #000a}
.grab{display:block;width:40px;height:5px;border-radius:3px;background:rgb(255 255 255 / .3);margin:0 auto 14px}
.sheet h2{font-size:26px;line-height:1.15}
.ini{border-radius:50%;display:flex;align-items:center;justify-content:center;color:#152643;font-weight:700;font-size:21px;letter-spacing:.03em;
  box-shadow:0 0 0 3px rgb(255 228 154 / .9),0 0 22px rgb(255 210 94 / .45)}
.badge{position:absolute;right:-6px;bottom:-4px;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#24385d;box-shadow:inset 0 1px 0 var(--edge),0 0 0 2px #25416f}
.sheet .x{background:rgb(255 255 255 / .08);color:var(--tx2);align-self:flex-start;margin-top:-2px}
.livedot{display:block;width:10px;height:10px;border-radius:50%;background:#ffd25e;box-shadow:0 0 0 3px rgb(255 210 94 / .22),0 0 10px 2px rgb(255 210 94 / .55)}
.job{font-size:18px;line-height:1.4;color:var(--tx);margin-top:14px}
.act{flex:1;height:56px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:10px;font:700 18px Geist}
.act.msg{color:var(--tx);background:rgb(255 255 255 / .09);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(255 255 255 / .14)}
.teamhead{margin:22px 4px 8px;font-size:15px;font-weight:600;color:var(--mu)}
.members{gap:6px}
.mem{display:flex;align-items:center;gap:14px;min-height:56px;padding:7px 14px 7px 18px;border-radius:18px;background:rgb(255 255 255 / .05)}
.mem b{font-size:17px;font-weight:650;line-height:1.25}
.mem span{font-size:15.5px;color:var(--tx2);line-height:1.3}
.mem .star{flex:none;width:10px;height:10px;border-radius:50%;background:var(--h);box-shadow:0 0 0 3px rgb(255 255 255 / .08),0 0 12px 3px color-mix(in srgb,var(--h) 55%,transparent)}
`;
const statusBar = `<div class="status" aria-hidden="true"><span>9:41</span><span class="row" style="gap:6px">
 <svg width="18" height="12" viewBox="0 0 18 12"><g fill="#eef3fb"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2.5" width="3" height="9.5" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></g></svg>
 <svg width="26" height="13" viewBox="0 0 26 13"><rect x=".5" y=".5" width="22" height="12" rx="3.5" fill="none" stroke="#eef3fb" opacity=".5"/><rect x="2.5" y="2.5" width="15" height="8" rx="2" fill="#eef3fb"/><rect x="24" y="4.5" width="1.6" height="4" rx=".8" fill="#eef3fb" opacity=".5"/></svg></span></div>`;
const page = (title: string, body: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${title}</title><style>${CSS}</style></head><body>${body}${statusBar}</body></html>`;

// ---------------------------------------------------------------- the two states
const cto = HEADS.find((h) => h.key === "cto")!;
const files: Record<string, string> = {
  "team-map": page("HQ Team", `${map(null)}${dock("Team")}`),
  "team-tapped": page("HQ Team, CTO", `${map("cto")}${dock("Team")}${sheet(cto)}<div class="picked-copy">${lines("cto", true)}${node(cto, true)}</div>`),
};

// ---------------------------------------------------------------- render + checks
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
    const boxes = [...document.querySelectorAll("body > .node .disc,.you img,.sample")].map((e) => ({ t: e.closest("[aria-label]")?.getAttribute("aria-label") ?? e.className, r: e.getBoundingClientRect() }));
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
    for (const c of document.querySelectorAll(".lines circle[r='3.6']")) {
      const r = c.getBoundingClientRect();
      if (r.left < 10 || r.right > innerWidth - 10 || r.bottom > dock.top - 8) out.push(`star near edge ${Math.round(r.left)},${Math.round(r.top)}`);
    }
    const sheet = document.querySelector(".sheet")?.getBoundingClientRect();
    if (sheet) out.push(`sheet top ${Math.round(sheet.top)}`);
    for (const e of document.querySelectorAll(".act,.round,.dock a,body > .node")) {
      const r = e.getBoundingClientRect();
      if (r.height < 44) out.push(`small target ${Math.round(r.height)}`);
    }
    return out;
  });
  console.log(name, JSON.stringify(report));
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  await ctx.close();
}
await browser.close();
