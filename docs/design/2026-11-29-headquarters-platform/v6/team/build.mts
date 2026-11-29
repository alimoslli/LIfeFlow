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

// ---------------------------------------------------------------- the night sky's faint stars (never on a word or a node)
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function skyStars(keepOut: [number, number, number, number][], seed = 23, n = 110) {
  const r = rng(seed);
  let s = "";
  const free = (x: number, y: number) => x > 10 && x < W - 10 && !keepOut.some(([a, b, c, d]) => x > a - 6 && x < c + 6 && y > b - 6 && y < d + 6);
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = 60 + r() * (H - 160);
    if (!free(x, y)) continue;
    const big = r() > 0.9;
    s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${big ? 2.5 : 1.6}" height="${big ? 2.5 : 1.6}" fill="#fff" opacity="${(0.18 + r() * 0.4).toFixed(2)}"/>`;
  }
  return s;
}

// ---------------------------------------------------------------- people (sample data)
type Member = { name: string; job: string };
type Head = { key: string; title: string; label: string; name: string; icon: string; hue: string; job: string; team: Member[]; working?: boolean };
const COO: Head = { key: "coo", title: "COO", label: "COO", name: "Maya Lin", icon: "flag", hue: "#f7a08f", job: "Runs the team day to day and tells you what needs you.", team: [], working: true };
const HEADS: Head[] = [
  { key: "cto", title: "CTO", label: "CTO", name: "Priya Shah", icon: "code", hue: "#8fb9ee", job: "Builds the app and keeps it working.", working: true,
    team: [{ name: "Sam Ortiz", job: "Checks every code change" }, { name: "Leo Chen", job: "Keeps the app up and fast" }, { name: "Ava Kim", job: "Keeps the data correct" }, { name: "Ben Carter", job: "Puts updates live" }] },
  { key: "ai", title: "Chief AI Officer", label: "Chief AI Officer", name: "Kenji Mori", icon: "chip", hue: "#c3b8f3", job: "Trains our own AI and checks its answers.", working: true,
    team: [{ name: "Sofia Alvarez", job: "Writes real-life tests for the skyling" }, { name: "Ezra Lane", job: "Checks the skyling's answers" }, { name: "Mina Patel", job: "Scores the answers" }] },
  { key: "qa", title: "Quality & Security", label: "Quality & Security", name: "Grace Moreno", icon: "shield", hue: "#c9d6ec", job: "Tests everything and keeps data safe.",
    team: [{ name: "Tara Nguyen", job: "Tests every screen" }, { name: "Daniel Ross", job: "Keeps accounts and data safe" }, { name: "Hannah Wolfe", job: "Tracks the legal rules" }] },
  { key: "fb", title: "Customer Feedback", label: "Customer Feedback", name: "Rosa Delgado", icon: "feedback", hue: "#f7c1b0", job: "Turns what users say into fixes.",
    team: [{ name: "Noah Price", job: "Answers people's reports" }] },
  { key: "res", title: "Head of Research", label: "Head of Research", name: "Aaron Blake", icon: "find", hue: "#a9cdf5", job: "Finds out what students need next.", team: [] },
  { key: "cmo", title: "CMO", label: "CMO", name: "Chloe Dubois", icon: "megaphone", hue: "#f9b45c", job: "Makes the videos and gets people to find us.", working: true,
    team: [{ name: "Marcus Hill", job: "Makes the videos" }, { name: "Zoe Adams", job: "Talks with our followers" }, { name: "Jade Morgan", job: "Works with schools" }, { name: "Liam Foster", job: "Sees what brings people in" }] },
  { key: "cfo", title: "CFO", label: "CFO", name: "Victor Hale", icon: "money", hue: "#ffd66b", job: "Watches the money and the spend limits.",
    team: [{ name: "Ruth Kim", job: "Checks prices and spending" }] },
  { key: "design", title: "Chief Design Officer", label: "Chief Design Officer", name: "Owen Park", icon: "pencil", hue: "#ffe9b8", job: "Decides what the app does and how it looks.",
    team: [{ name: "Nina Brooks", job: "Draws the screens" }, { name: "Ethan Ross", job: "Watches how students use the app" }] },
];
const initialsOf = (name: string) => name.split(" ").map((w) => w[0]).join("");

// ---------------------------------------------------------------- the map's geometry
// You and the COO sit together in the middle; the eight heads ring around the two of you like a constellation.
const CORE = { x: 195, y: 432 };
const YOU = { x: 152, y: 432, d: 92 };
const COOP = { x: 254, y: 432, d: 62 };
const ORBIT = { rx: 128, ry: 76 }; // the soft ring around the two of you, where the heads' lines land
const NODE = 54;
// head centres (clockwise from the top right) and where their team's stars sit: [angle in degrees, 0 = up, distance]
const SPOT: Record<string, { x: number; y: number; stars: [number, number][] }> = {
  cto: { x: 272, y: 206, stars: [[-34, 52], [0, 54], [34, 52], [68, 54]] },
  ai: { x: 330, y: 326, stars: [[-24, 50], [12, 50], [48, 48]] },
  qa: { x: 330, y: 556, stars: [[48, 50], [84, 44], [126, 46]] },
  fb: { x: 262, y: 664, stars: [[96, 50]] },
  res: { x: 128, y: 664, stars: [] },
  cmo: { x: 60, y: 556, stars: [[-48, 50], [-86, 0], [-128, 0], [-12, 50]] },
  cfo: { x: 60, y: 326, stars: [[-30, 50]] },
  design: { x: 118, y: 206, stars: [[-24, 52], [-60, 52]] },
};
// the CMO sits close to the left edge: two of its four stars go up and in instead
SPOT.cmo.stars = [[-20, 50], [16, 52], [52, 50], [-56, 0]].slice(0, 4) as [number, number][];
SPOT.cmo.stars[3] = [88, 50];
const at = (x: number, y: number, deg: number, dist: number) => ({ x: x + Math.sin((deg * Math.PI) / 180) * dist, y: y - Math.cos((deg * Math.PI) / 180) * dist });

function lines(dim: string | null) {
  let s = "";
  // the heads' lines land on the soft ring around you two
  for (const h of HEADS) {
    const p = SPOT[h.key];
    const dx = p.x - CORE.x, dy = p.y - CORE.y, len = Math.hypot(dx, dy);
    const t = 1 / Math.sqrt((dx / ORBIT.rx) ** 2 + (dy / ORBIT.ry) ** 2);
    const a = { x: CORE.x + dx * t, y: CORE.y + dy * t };
    const b = { x: p.x - (dx / len) * (NODE / 2 + 5), y: p.y - (dy / len) * (NODE / 2 + 5) };
    const on = dim === h.key;
    s += `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${on ? "#ffe49a" : "rgb(205 222 255 / .42)"}" stroke-width="${on ? 2.2 : 1.4}" stroke-linecap="round"/>`;
    s += `<circle cx="${a.x.toFixed(1)}" cy="${a.y.toFixed(1)}" r="2.4" fill="${on ? "#ffe49a" : "rgb(225 236 255 / .7)"}"/>`;
    // each head's team: tiny stars on hair-thin lines
    for (const [deg, dist] of p.stars) {
      const q = at(p.x, p.y, deg, dist);
      const e = at(p.x, p.y, deg, NODE / 2 + 3);
      s += `<line x1="${e.x.toFixed(1)}" y1="${e.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}" stroke="rgb(205 222 255 / ${on ? 0.6 : 0.3})" stroke-width="1"/>`;
      s += `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="9" fill="url(#glow-${h.key})"/>`;
      s += `<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="3.4" fill="${h.hue}"/><circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="1.4" fill="#fff"/>`;
    }
  }
  const defs = HEADS.map((h) => `<radialGradient id="glow-${h.key}"><stop offset="0" stop-color="${h.hue}" stop-opacity=".55"/><stop offset="1" stop-color="${h.hue}" stop-opacity="0"/></radialGradient>`).join("");
  // the ring around you two, and the bright line between you and the COO
  const ring = `<ellipse cx="${CORE.x}" cy="${CORE.y}" rx="${ORBIT.rx}" ry="${ORBIT.ry}" fill="url(#core)" stroke="rgb(255 214 120 / .34)" stroke-width="1.4" stroke-dasharray="1 6" stroke-linecap="round"/>`;
  const bond = `<line x1="${YOU.x + YOU.d / 2}" y1="${YOU.y}" x2="${COOP.x - COOP.d / 2}" y2="${COOP.y}" stroke="#ffd25e" stroke-width="8" opacity=".25" stroke-linecap="round"/>
   <line x1="${YOU.x + YOU.d / 2}" y1="${YOU.y}" x2="${COOP.x - COOP.d / 2}" y2="${COOP.y}" stroke="#ffe49a" stroke-width="3" stroke-linecap="round"/>`;
  return `<svg class="lines" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>${defs}
   <radialGradient id="core"><stop offset="0" stop-color="#ffd25e" stop-opacity=".16"/><stop offset=".7" stop-color="#ffd25e" stop-opacity=".05"/><stop offset="1" stop-color="#ffd25e" stop-opacity="0"/></radialGradient></defs>
   ${ring}${s}${bond}</svg>`;
}

const node = (h: Head, d = NODE, picked = false) => `<button class="node${h.working ? " live" : ""}${picked ? " picked" : ""}" style="left:${SPOT[h.key].x}px;top:${SPOT[h.key].y}px" aria-label="${h.title}, ${h.name}">
  <span class="ini" style="width:${d}px;height:${d}px;background:${h.hue};font-size:${Math.round(d * 0.34)}px">${initialsOf(h.name)}</span>
  <span class="badge">${icon(h.icon, 16)}</span>
  <span class="lbl">${h.label}</span>
</button>`;

const map = (picked: string | null) => `
<div class="sky"></div>
<svg class="stars" width="${W}" height="${H}" aria-hidden="true">${skyStars(keepOut())}</svg>
${lines(picked)}
<div class="core-glow" style="left:${YOU.x}px;top:${YOU.y}px"></div>
<button class="you" style="left:${YOU.x}px;top:${YOU.y}px" aria-label="You">
  <img src="${PEOPLE}/ceo-you-avatar.webp" width="${YOU.d}" height="${YOU.d}" alt="">
  <span class="lbl">You</span>
</button>
<button class="node coo live" style="left:${COOP.x}px;top:${COOP.y}px" aria-label="COO, Maya Lin">
  <span class="ini" style="width:${COOP.d}px;height:${COOP.d}px;background:${COO.hue};font-size:21px">ML</span>
  <span class="badge">${icon("flag", 16)}</span>
  <span class="lbl">COO</span>
</button>
${HEADS.map((h) => node(h, NODE, picked === h.key)).join("")}
<header class="head">
  <div class="row" style="gap:10px">${icon("team", 32)}<h1 class="serif">Team</h1><span style="flex:1"></span><span class="sample">Sample data</span></div>
  <div class="row hint"><span>Tap anyone to see what they do</span><span style="flex:1"></span><span class="row" style="gap:7px"><i class="livedot"></i>Working now</span></div>
</header>`;

function keepOut(): [number, number, number, number][] {
  const k: [number, number, number, number][] = [[0, 0, W, 128], [0, H - 112, W, H]];
  for (const h of HEADS) {
    const p = SPOT[h.key];
    k.push([p.x - 54, p.y - 40, p.x + 54, p.y + 70]);
  }
  k.push([YOU.x - 60, YOU.y - 60, COOP.x + 50, YOU.y + 80]);
  return k;
}

// ---------------------------------------------------------------- the dock (the app's)
const PLACES: [string, string, string?][] = [["home", "Home"], ["chat", "Room", "3"], ["team", "Team"], ["shift", "Work"], ["more", "More"]];
const dock = (on: string) =>
  `<nav class="dock">${PLACES.map(([ic, n, dot]) => `<a class="${n === on ? "on" : ""}">${icon(ic, 32)}${n}${dot ? `<span class="dot">${dot}</span>` : ""}</a>`).join("")}</nav>`;

// ---------------------------------------------------------------- the sheet a tap brings up (the CTO, tapped)
function sheet(h: Head) {
  return `<div class="scrim"></div>
<section class="sheet" aria-label="${h.title}">
  <i class="grab"></i>
  <div class="row" style="gap:14px;align-items:center">
    <span style="position:relative;flex:none">
      <span class="ini" style="width:60px;height:60px;background:${h.hue};font-size:21px;box-shadow:0 0 0 3px rgb(255 228 154 / .9),0 0 22px rgb(255 210 94 / .45)">${initialsOf(h.name)}</span>
      <span class="badge" style="right:-6px;bottom:-4px;width:28px;height:28px">${icon(h.icon, 16)}</span>
    </span>
    <div class="col" style="flex:1;min-width:0;gap:2px">
      <h2 class="serif">${h.name}</h2>
      <span class="row" style="gap:8px;font-size:15px;color:var(--tx2);font-weight:600">${h.title}${h.working ? `<span class="row" style="gap:6px;font-weight:500;color:var(--mu)"><i class="livedot"></i>Working now</span>` : ""}</span>
    </div>
    <span class="round x" aria-label="Close">${icon("close", 16)}</span>
  </div>
  <p class="job">${h.job}</p>
  <div class="row" style="gap:10px;margin-top:14px">
    <span class="act yellow">${icon("voice", 32)}Talk</span>
    <span class="act msg">${icon("chat", 24)}Message</span>
  </div>
  <div class="teamhead">Her team <span>${h.team.length}</span></div>
  <div class="col members">
    ${h.team
      .map(
        (m) => `<div class="mem">
      <span class="star" style="--h:${h.hue}"></span>
      <div class="col" style="min-width:0;gap:1px"><b>${m.name}</b><span>${m.job}</span></div>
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
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--ac:#7db3f2;--sun:#f7b955;--page:#152643;
 --glass:rgb(42 62 98 / .66);--edge:rgb(255 255 255 / .14);--ring:rgb(255 255 255 / .09);
 --safe-top:max(env(safe-area-inset-top),${SAFE_TOP}px);--safe-bottom:max(env(safe-area-inset-bottom),${SAFE_BOTTOM}px)}
html,body{height:100%}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);-webkit-font-smoothing:antialiased;letter-spacing:.01em;background:var(--page);position:relative;overflow:hidden}
button{all:unset}
.px{display:block;flex:none;image-rendering:pixelated}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}
.sample{font-size:12px;color:var(--mu);border:1px dashed rgb(161 174 194 / .7);border-radius:8px;padding:2px 8px;white-space:nowrap;font-weight:500}
.round{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--tx)}
.yellow{color:#262320;background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:inset 0 1px 0 #fffb,0 10px 26px -8px rgb(247 181 69 / .75)}
.status{position:absolute;left:0;right:0;top:0;height:54px;padding:18px 34px 0 46px;display:flex;justify-content:space-between;align-items:flex-start;font:600 17px Geist;color:#eef3fb;z-index:20;pointer-events:none}

/* the night sky: a little lighter round the middle, where you are */
.sky{position:absolute;inset:0;background:
  radial-gradient(ellipse 260px 300px at ${CORE.x}px ${CORE.y}px,#2b4a80 0%,rgb(43 74 128 / 0) 100%),
  linear-gradient(180deg,#152643 0%,#1b3160 45%,#1d3462 70%,#172a4d 100%)}
.stars,.lines{position:absolute;left:0;top:0}

/* header */
.head{position:absolute;left:16px;right:16px;top:var(--safe-top);z-index:3}
.head h1{font-size:30px;line-height:44px}
.hint{margin-top:2px;font-size:14px;color:var(--tx2);font-weight:500}
.livedot{display:block;width:10px;height:10px;border-radius:50%;background:#ffd25e;box-shadow:0 0 0 3px rgb(255 210 94 / .22),0 0 10px 2px rgb(255 210 94 / .55)}

/* you, in the middle, with a soft sun glow */
.core-glow{position:absolute;width:200px;height:200px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(closest-side,rgb(255 200 90 / .34),rgb(255 200 90 / .1) 60%,transparent)}
.you{position:absolute;transform:translate(-50%,-50%);display:block;cursor:pointer}
.you img{display:block;border-radius:50%;object-fit:cover;box-shadow:0 0 0 3px #f7b955,0 0 0 7px rgb(247 185 85 / .2),0 14px 30px -10px #000c}
.you .lbl{position:absolute;left:50%;top:calc(100% + 10px);transform:translateX(-50%);font:700 17px Geist;color:#fff;white-space:nowrap}

/* a person on the map: initials, the department's pixel icon, the title under it */
.node{position:absolute;transform:translate(-50%,-50%);display:block;cursor:pointer}
.node .ini{border-radius:50%;display:flex;align-items:center;justify-content:center;color:#152643;font-weight:700;letter-spacing:.03em;
  box-shadow:0 0 0 2px rgb(255 255 255 / .3),0 10px 22px -10px #000c}
.node .badge{position:absolute;right:-6px;top:calc(50% + 4px);width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#24385d;
  box-shadow:inset 0 1px 0 var(--edge),0 0 0 2px #1b3160}
.node .lbl{position:absolute;left:50%;top:calc(100% + 8px);transform:translateX(-50%);width:104px;text-align:center;font-size:13.5px;line-height:1.2;font-weight:600;color:var(--tx2);text-wrap:balance}
.node.coo .lbl{font-size:15px;font-weight:700;color:#fff}
.node.coo .badge{top:calc(50% + 8px)}
/* working now: a soft sun glow round the node (no words on the map) */
.node.live .ini{box-shadow:0 0 0 2px rgb(255 228 154 / .95),0 0 0 6px rgb(255 210 94 / .18),0 0 22px 4px rgb(255 210 94 / .38)}
.node.picked .ini{box-shadow:0 0 0 3px #fff,0 0 0 8px rgb(255 228 154 / .45),0 0 30px 8px rgb(255 210 94 / .5)}

/* the dock (the app's) */
.dock{position:absolute;left:12px;right:12px;bottom:var(--safe-bottom);height:72px;border-radius:28px;display:grid;grid-template-columns:repeat(5,1fr);align-items:center;padding:0 6px;
 background:rgb(15 26 46 / .96);box-shadow:inset 0 1px 0 rgb(255 255 255 / .08),0 0 0 1px rgb(255 255 255 / .08);z-index:6}
.dock a{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0 7px;border-radius:20px;font-size:13px;font-weight:600;color:var(--mu)}
.dock a.on{color:var(--tx);background:#233f68}
.dot{position:absolute;top:2px;left:calc(50% + 8px);min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#f08a78;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #0f1a2e}

/* the tapped state: the map dims a little and a sheet comes up from below */
.scrim{position:absolute;inset:0;background:rgb(9 17 34 / .5);z-index:7}
.picked-copy{z-index:8}
.sheet{position:absolute;left:0;right:0;bottom:0;z-index:9;padding:10px 18px calc(var(--safe-bottom) + 8px);border-radius:30px 30px 0 0;
  background:linear-gradient(180deg,#24406e 0%,#1d3359 100%);box-shadow:inset 0 1px 0 rgb(255 255 255 / .16),0 -20px 50px -10px #000a}
.grab{display:block;width:40px;height:5px;border-radius:3px;background:rgb(255 255 255 / .3);margin:0 auto 14px}
.sheet h2{font-size:25px;line-height:1.15}
.sheet .badge{position:absolute;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#24385d;box-shadow:inset 0 1px 0 var(--edge),0 0 0 2px #24406e}
.sheet .x{background:rgb(255 255 255 / .08);color:var(--tx2);align-self:flex-start;margin-top:-2px}
.job{font-size:18px;line-height:1.38;color:var(--tx);margin-top:14px}
.act{flex:1;height:56px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:10px;font:700 18px Geist}
.act.msg{color:var(--tx);background:rgb(255 255 255 / .09);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(255 255 255 / .14)}
.teamhead{margin:22px 2px 6px;font-size:14px;font-weight:650;letter-spacing:.04em;color:var(--mu)}
.teamhead span{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;margin-left:6px;border-radius:11px;background:rgb(255 255 255 / .1);color:var(--tx2);font-size:12.5px}
.members{gap:4px}
.mem{display:flex;align-items:center;gap:14px;min-height:54px;padding:6px 12px 6px 16px;border-radius:18px;background:rgb(255 255 255 / .05)}
.mem b{font-size:16.5px;font-weight:650;line-height:1.25}
.mem span{font-size:15px;color:var(--tx2);line-height:1.3}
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
  // the tapped head stays bright above the dimmed map
  "team-tapped": page("HQ Team, CTO", `${map("cto")}${dock("Team")}${sheet(cto)}
<div class="picked-copy" style="position:absolute;inset:0;pointer-events:none">${node(cto, NODE, true).replace('class="node', 'class="node live')}</div>`),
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
    // labels and nodes must never touch each other or leave the screen
    const boxes = [...document.querySelectorAll(".node .lbl,.node .ini,.you img,.you .lbl,.head")]
      .filter((e) => !e.closest(".picked-copy"))
      .map((e) => ({ t: (e as HTMLElement).innerText || e.className || "img", r: e.getBoundingClientRect() }));
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i].r;
      if (a.left < 8 || a.right > innerWidth - 8) out.push(`near edge: ${boxes[i].t} ${Math.round(a.left)}..${Math.round(a.right)}`);
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j].r;
        if (a.left < b.right + 4 && b.left < a.right + 4 && a.top < b.bottom + 4 && b.top < a.bottom + 4) out.push(`touch: ${boxes[i].t} / ${boxes[j].t}`);
      }
    }
    const dock = document.querySelector(".dock")!.getBoundingClientRect();
    for (const e of document.querySelectorAll(".node .lbl,.you .lbl")) if (e.getBoundingClientRect().bottom > dock.top - 6) out.push(`over dock: ${(e as HTMLElement).innerText}`);
    const sheet = document.querySelector(".sheet")?.getBoundingClientRect();
    if (sheet) out.push(`sheet top ${Math.round(sheet.top)}`);
    for (const e of document.querySelectorAll(".act,.round,.dock a")) {
      const r = e.getBoundingClientRect();
      if (r.height < 44) out.push(`small target ${Math.round(r.height)}`);
    }
    return out;
  });
  console.log(name, JSON.stringify(report, null, 1));
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  await ctx.close();
}
await browser.close();
