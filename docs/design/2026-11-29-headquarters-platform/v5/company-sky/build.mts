// HQ v5, direction "Company sky": Home is Today for the company.
// Run from the repo root: `npx tsx docs/design/2026-11-29-headquarters-platform/v5/company-sky/build.mts`
// Pixel icons, cloud tiles and sky colours come from the app's own code, so it is one family.
// No pixel people: the LifeFlow sun mark stands at "now", the team are titles with department icons,
// and only the Team page shows names and the real portraits. All data is made up (marked "Sample data").
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COLOR, MONO, PIXEL_PALETTE, SOFT } from "../../../../../src/components/pixel/art";
import { weatherCloudStyle } from "../../../../../src/components/skylings/cloud-tile";
import { skyAt, css } from "../../../../../src/lib/sky";

const OUT = dirname(fileURLToPath(import.meta.url));
const PEOPLE = "../people"; // relative to this folder, so the HTML files travel with the repo
const face = (file: string) => `${PEOPLE}/${file}-avatar.webp`;

// ---------------------------------------------------------------- palette: the app's, with no green (owner's rule 4)
const PAL: Record<string, string> = { ...PIXEL_PALETTE, g: "#b3a6ee", G: "#7566c0", e: "#8fb9ee", E: "#4f77b8", m: "#8fb9ee", M: "#4f77b8" };

// ---------------------------------------------------------------- new pixel icons (same 16 x 16 grid, palette and ink outline)
const pad = (rows: string[]) => {
  const r = rows.map((s) => s.padEnd(16, "."));
  while (r.length < 16) r.push("................");
  return r;
};
const NEW_COLOR: Record<string, string[]> = {
  // the Chief AI Officer and the training run: a chip with a spark
  chip: pad([
    "................",
    ".....k..k..k....",
    ".....k..k..k....",
    "...kkkkkkkkkkk..",
    "...kvvvvvvvvVk..",
    ".kkkvwvvvvvvVkkk",
    "...kvvvvyvvvVk..",
    "...kvvvyyyvvVk..",
    ".kkkvvvvyvvvVkkk",
    "...kvvvvvvvvVk..",
    "...kVVVVVVVVVk..",
    "...kkkkkkkkkkk..",
    ".....k..k..k....",
    ".....k..k..k....",
  ]),
  // the CMO and the videos: a clapperboard
  clapper: pad([
    "................",
    "................",
    "..kkkkkkkkkkkk..",
    "..kwwkkwwkkwwk..",
    "..kkwwkkwwkkwk..",
    "..kkkkkkkkkkkk..",
    "..kbbbbbbbbbbk..",
    "..kbwwwwwwbbBk..",
    "..kbbbbbbbbbBk..",
    "..kbwwwwbbbbBk..",
    "..kbbbbbbbbbBk..",
    "..kBBBBBBBBBBk..",
    "..kkkkkkkkkkkk..",
  ]),
  // Team: a family tree (boxes, never people)
  tree: pad([
    "................",
    "................",
    ".....kkkkkk.....",
    ".....kywyyk.....",
    ".....kyyYYk.....",
    ".....kkkkkk.....",
    ".......kk.......",
    "..kkkkkkkkkkkk..",
    "..kk........kk..",
    "kkkkkk....kkkkkk",
    "kbwbbk....krwrrk",
    "kbbbbk....krrrrk",
    "kbbBBk....krrRRk",
    "kkkkkk....kkkkkk",
  ]),
  // a stop that is done: the arc's blue tick
  tick: pad([
    "................",
    "................",
    "............kk..",
    "...........kbbk.",
    "..........kbbBk.",
    ".kk......kbbBk..",
    "kbbk....kbbBk...",
    "kBbbk..kbbBk....",
    ".kBbbkkbbBk.....",
    "..kBbbbbBk......",
    "...kBbbBk.......",
    "....kBBk........",
    ".....kk.........",
  ]),
};
const NEW_MONO: Record<string, string[]> = {
  listen: pad([
    "................",
    "................",
    "......x.........",
    ".....xx....x....",
    "....xxx.....x...",
    ".xxxxxx..x...x..",
    ".xxxxxx...x..x..",
    ".xxxxxx...x..x..",
    ".xxxxxx...x..x..",
    ".xxxxxx..x...x..",
    "....xxx.....x...",
    ".....xx....x....",
    "......x.........",
  ]),
  keys: pad([
    "................",
    "................",
    "................",
    ".xxxxxxxxxxxxxx.",
    ".x............x.",
    ".x.x.x.x.x.x..x.",
    ".x............x.",
    ".x..x.x.x.x.x.x.",
    ".x............x.",
    ".x...xxxxxx...x.",
    ".x............x.",
    ".xxxxxxxxxxxxxx.",
  ]),
  stop: pad([
    "................",
    "................",
    "................",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
    "...xxxxxxxxxx...",
  ]),
};

function icon(name: string, px = 16, cls = "") {
  const mono = name in MONO || name in NEW_MONO;
  const rows: string[] = (NEW_MONO[name] ?? NEW_COLOR[name] ?? (mono ? (MONO as any)[name] : (COLOR as any)[name]) ?? []) as string[];
  let d = "";
  const paint = (rs: string[], m: boolean) =>
    rs.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        if (ch === ".") {
          x++;
          continue;
        }
        let e = x;
        while (e < row.length && row[e] === ch) e++;
        d += `<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${m ? "currentColor" : (PAL[ch] ?? "currentColor")}"/>`;
        x = e;
      }
    });
  paint(rows, mono);
  paint(((SOFT as any)[name] ?? []) as string[], false);
  return `<svg class="pi ${cls}" width="${px}" height="${px}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}

// ---------------------------------------------------------------- the LifeFlow sun mark (the logo's pixel sun on its glass horizon), drawn in code
function sunMark(size = 96) {
  const W = 24;
  const H = 16;
  const G: (string | null)[][] = Array.from({ length: H }, () => Array(W).fill(null));
  const cx = 12;
  const cy = 13;
  const inside = (x: number, y: number) => y <= 12 && ((x + 0.5 - cx) / 8.8) ** 2 + ((y + 0.5 - cy) / 8.3) ** 2 <= 1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (inside(x, y)) {
        const edgeR = !inside(x + 1, y);
        const lower = y >= 11 ? 2 : y >= 9 ? 1 : 0;
        const base = ["#ffdc6e", "#fcc24f", "#f9a63a"][lower];
        const sh = ["#e8b640", "#dca03a", "#c97a33"][lower];
        G[y][x] = edgeR ? sh : base;
      }
  // highlight, face, blush (the logo's)
  for (const [x, y] of [
    [9, 6],
    [10, 6],
    [8, 7],
  ])
    G[y][x] = "#fff1d2";
  for (const x of [9, 14]) {
    G[9][x] = "#262320";
    G[10][x] = "#262320";
  }
  G[9][10] = "#262320";
  G[10][10] = "#262320";
  G[9][15] = "#262320";
  G[10][15] = "#262320";
  G[9][10] = "#ffffff";
  G[9][15] = "#ffffff";
  for (const [x, y] of [
    [6, 11],
    [7, 11],
    [17, 11],
    [18, 11],
  ])
    G[y][x] = "#f7a3a0";
  let d = "";
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (G[y][x]) d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${G[y][x]}"/>`;
      else if (y <= 12 && [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].some(([a, b]) => a >= 0 && b >= 0 && a < W && b < H && G[b][a]))
        d += `<rect x="${x}" y="${y}" width="1" height="1" fill="#262320"/>`;
    }
  // rays: little squares, gold over orange, like the mark
  const ray = (x: number, y: number, c = "#ffdc6e") => (d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`);
  ray(11, 0);
  ray(12, 0);
  ray(11, 1, "#f9a63a");
  ray(12, 1, "#f9a63a");
  ray(4, 2);
  ray(5, 2);
  ray(5, 3, "#f9a63a");
  ray(19, 2);
  ray(18, 2);
  ray(18, 3, "#f9a63a");
  ray(1, 7, "#f9a63a");
  ray(2, 7);
  ray(22, 7, "#f9a63a");
  ray(21, 7);
  // the glass horizon the sun rises out of
  const bar = `<rect x="1.5" y="12.6" width="21" height="1.6" rx=".8" fill="#9fd2ff"/><rect x="2.4" y="12.75" width="19.2" height=".45" rx=".22" fill="#ffffff" fill-opacity=".9"/>`;
  return `<svg width="${size}" height="${(size * H) / W}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" aria-hidden="true" style="display:block;overflow:visible;filter:drop-shadow(0 0 10px rgb(255 205 110 / .55))">${d}<g shape-rendering="geometricPrecision" style="filter:drop-shadow(0 0 1.2px #7fc4ff)">${bar}</g></svg>`;
}

// ---------------------------------------------------------------- the company (sample data)
type Dept = { key: string; title: string; short: string; icon: string };
const DEPTS: Dept[] = [
  { key: "coo", title: "COO", short: "COO", icon: "flag" },
  { key: "cfo", title: "CFO", short: "CFO", icon: "money" },
  { key: "cpo", title: "Chief Product Officer", short: "Product", icon: "idea" },
  { key: "cto", title: "CTO", short: "CTO", icon: "cog" },
  { key: "qa", title: "Quality and Security Manager", short: "Quality", icon: "shield" },
  { key: "ai", title: "Chief AI Officer", short: "AI", icon: "chip" },
  { key: "cmo", title: "CMO", short: "CMO", icon: "clapper" },
  { key: "cx", title: "Customer Feedback Manager", short: "Feedback", icon: "chat" },
  { key: "res", title: "Head of Research", short: "Research", icon: "find" },
];
const D = Object.fromEntries(DEPTS.map((d) => [d.key, d]));
const HEADS: { d: string; name: string; file: string; on?: boolean }[] = [
  { d: "cfo", name: "Victor Hale", file: "cfo-victor-hale" },
  { d: "cpo", name: "Owen Park", file: "cpo-owen-park" },
  { d: "cto", name: "Priya Shah", file: "cto-priya-shah", on: true },
  { d: "qa", name: "Grace Moreno", file: "quality-grace-moreno" },
  { d: "ai", name: "Kenji Mori", file: "caio-kenji-mori", on: true },
  { d: "cmo", name: "Chloe Dubois", file: "cmo-chloe-dubois", on: true },
  { d: "cx", name: "Rosa Delgado", file: "feedback-rosa-delgado" },
  { d: "res", name: "Aaron Blake", file: "research-aaron-blake" },
];
const TEAMS: Record<string, { name: string; role: string; on?: boolean }[]> = {
  cfo: [{ name: "Ruth Kim", role: "Pricing" }],
  cpo: [
    { name: "Nina Brooks", role: "Design" },
    { name: "Ethan Ross", role: "UX research" },
  ],
  cto: [
    { name: "Sam Ortiz", role: "Code review", on: true },
    { name: "Leo Chen", role: "Uptime" },
    { name: "Ava Kim", role: "Data" },
    { name: "Ben Carter", role: "Releases" },
  ],
  qa: [
    { name: "Tara Nguyen", role: "Testing" },
    { name: "Daniel Ross", role: "Security" },
    { name: "Hannah Wolfe", role: "Compliance" },
  ],
  ai: [
    { name: "Sofia Alvarez", role: "Situations" },
    { name: "Ezra Lane", role: "Skyling quality", on: true },
    { name: "Mina Patel", role: "Grading" },
  ],
  cmo: [
    { name: "Marcus Hill", role: "Video", on: true },
    { name: "Zoe Adams", role: "Community" },
    { name: "Jade Morgan", role: "Campus" },
    { name: "Liam Foster", role: "Growth" },
  ],
  cx: [{ name: "Noah Price", role: "Support" }],
  res: [],
};

// ---------------------------------------------------------------- the look (tokens from globals.css, sky from lib/sky.ts)
const RISE = 7 * 60 + 5;
const SET = 16 * 60 + 45;
const NIGHT_SKY = skyAt(23 * 60, RISE, SET).map((c) => css(c));
const DAY_SKY = skyAt(10 * 60 + 20, RISE, SET).map((c) => css(c));

const CSS = `
@font-face{font-family:Fraunces;src:url(../../fonts/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(../../fonts/geist-latin.woff2);font-weight:100 900}
body.night{--bg:#152643;--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--ac:#7db3f2;--acs:#233f68;
 --glass:rgb(42 62 98 / .62);--glass-edge:rgb(255 255 255 / .14);--ring:rgb(255 255 255 / .08);--pill:rgb(255 255 255 / .07);--pillb:rgb(255 255 255 / .12);
 --page:linear-gradient(180deg,#1a2c56 0%,#16264a 40%,#152643 100%);
 --sky:linear-gradient(180deg,${NIGHT_SKY[0]} 0%,${NIGHT_SKY[1]} 62%,${NIGHT_SKY[2]} 100%);
 --water:linear-gradient(180deg,#2c467c 0%,#203862 40%,#152643 100%);--hz:rgb(220 232 255 / .75);--onsky:#eef3fb;--onsky2:#c8d3e4;--bar:rgb(15 26 46 / .78);--mine:#233f68}
body.day{--bg:#f6f8fb;--tx:#0f1a2a;--tx2:#36435a;--mu:#5f6b7d;--ac:#2468c4;--acs:#e3eefb;
 --glass:rgb(255 255 255 / .74);--glass-edge:rgb(255 255 255 / .9);--ring:rgb(255 255 255 / .6);--pill:rgb(255 255 255 / .78);--pillb:rgb(255 255 255 / .9);--pilltx:#13213d;
 --page:linear-gradient(180deg,#a9c6ea 0%,#d4e3f4 34%,#f6f8fb 70%);
 --sky:linear-gradient(180deg,${DAY_SKY[0]} 0%,${DAY_SKY[1]} 60%,${DAY_SKY[2]} 100%);
 --water:linear-gradient(180deg,#b9c9db 0%,#dde6f0 45%,#f6f8fb 100%);--hz:rgb(255 255 255 / .95);--onsky:#ffffff;--onsky2:#eef5ff;--bar:rgb(255 255 255 / .93);--mine:#e3eefb}
*{box-sizing:border-box;margin:0;padding:0}
button{border:0;font:inherit;color:inherit;background:none;cursor:pointer}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);background:var(--page);background-color:var(--bg);-webkit-font-smoothing:antialiased;overflow:hidden;position:relative;letter-spacing:.015em;line-height:1.5}
.pi{display:block;flex:none;image-rendering:pixelated}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}
/* rail, gear, you */
.rail{position:absolute;left:0;top:0;bottom:0;width:132px;display:flex;flex-direction:column;align-items:center;padding-top:34px;gap:18px}
.rail a{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;width:112px;padding:8px 0;color:var(--mu);font-size:14px;font-weight:500;text-align:center;line-height:1.15}
.rail a.on{color:var(--tx);font-weight:600}
.rail a.on:before{content:"";position:absolute;left:-10px;top:4px;bottom:4px;width:3px;border-radius:3px;background:var(--ac)}
.top{position:absolute;top:20px;right:124px;display:flex;gap:12px;align-items:center}
.gear{width:48px;height:48px;border-radius:50%;background:var(--glass);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--ring),0 10px 24px -12px #0008;display:flex;align-items:center;justify-content:center}
.me{border-radius:50%;object-fit:cover;flex:none;box-shadow:0 0 0 2px rgb(255 255 255 / .85),0 8px 20px -8px #000a}
/* the sky panel */
.panel{position:absolute;left:212px;right:124px;top:84px;border-radius:34px 34px 0 0;background:var(--sky);overflow:hidden}
.water{position:absolute;left:0;right:0;background:var(--water);-webkit-mask-image:linear-gradient(180deg,#000 55%,transparent);mask-image:linear-gradient(180deg,#000 55%,transparent)}
.water:before{content:"";position:absolute;left:0;right:0;top:0;height:2px;background:var(--hz);box-shadow:0 0 14px 2px rgb(190 215 255 / .35)}
.water i{position:absolute;height:1.5px;border-radius:2px;background:rgb(255 255 255 / .12)}
body.day .water i{background:rgb(255 255 255 / .55)}
.title{position:absolute;color:var(--onsky);font-size:36px;display:flex;align-items:center;gap:12px;line-height:1.1}
.chev{width:13px;height:13px;border-right:2.5px solid currentColor;border-bottom:2.5px solid currentColor;transform:rotate(45deg) translate(-3px,-3px);opacity:.9;margin-left:2px}
.glass{background:var(--glass);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--ring),0 18px 40px -16px rgb(0 0 0 / .55);backdrop-filter:blur(20px)}
body.day .glass{box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--ring),0 16px 36px -14px rgb(15 26 42 / .25)}
.pill{display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 16px;border-radius:999px;background:var(--pill);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--pillb);color:var(--onsky);font-size:16px;font-weight:600}
.mini{width:58px;height:8px;border-radius:5px;background:rgb(255 255 255 / .16);overflow:hidden}
body.day .mini{background:rgb(15 26 42 / .14)}
.mini>i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#f5a524,#ffd27a)}
.sunbtn{color:#13213d;background:linear-gradient(180deg,#fff4cf 0%,#ffdc84 40%,#fbb24a 100%);box-shadow:inset 0 1px 0 rgb(255 255 255 / .85),0 0 0 1px rgb(150 85 15 / .22),0 10px 22px -10px rgb(255 176 70 / .9)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;height:56px;padding:0 26px;border-radius:999px;font:600 18px Geist;letter-spacing:.015em;white-space:nowrap}
.btn.ghost{background:var(--pill);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--pillb);color:var(--pilltx,var(--onsky))}
.round{width:56px;padding:0}
.note{border-radius:28px;padding:14px 14px 14px 14px;display:flex;align-items:center;gap:14px}
.tile{width:48px;height:48px;border-radius:15px;display:flex;align-items:center;justify-content:center;background:rgb(255 255 255 / .08);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--ring);flex:none}
body.day .tile{background:rgb(255 255 255 / .7)}
.who{font-size:15px;font-weight:600;color:var(--mu);letter-spacing:.03em;line-height:1.3}
.say{font-size:20px;line-height:1.5;color:var(--tx)}
.chatbar{display:flex;align-items:center;gap:12px;border-radius:32px;padding:8px 8px 8px 24px;background:var(--bar);box-shadow:inset 0 1px 0 var(--glass-edge),0 0 0 1px var(--ring),0 18px 40px -16px rgb(0 0 0 / .5);backdrop-filter:blur(30px)}
.chatbar .ph{flex:1;font-size:18px;color:var(--mu)}
.talk{height:60px;padding:0 22px 0 18px;border-radius:22px;display:flex;align-items:center;gap:10px;font:700 18px Geist}
.chip{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 14px 0 10px;border-radius:999px;background:#13213dd9;color:#ffd27a;font-weight:600;font-size:15px;box-shadow:0 0 0 1px rgb(255 255 255 / .12)}
.bang{position:absolute;width:18px;height:18px;border-radius:50%;background:#e5484d;color:#fff;font:800 12px/18px Geist;text-align:center;box-shadow:0 0 0 2px rgb(0 0 0 / .15)}
.lbl{position:absolute;color:var(--onsky);font-weight:700;font-size:17px;white-space:nowrap;text-shadow:0 1px 2px rgb(0 0 0 / .45),0 0 8px rgb(0 0 0 / .25)}
body.day .lbl{color:#13213d;text-shadow:0 0 6px rgb(255 255 255 / .9),0 0 2px #fff}
.sample{position:absolute;font-size:12px;color:var(--mu);opacity:.7}
.cloud{position:absolute;border-style:solid;border-image-source:var(--cloud-day);border-image-slice:var(--cloud-slice);image-rendering:pixelated}
body.night .cloud{border-image-source:var(--cloud-night)}
.on-dot{width:9px;height:9px;border-radius:50%;background:#f7b955;box-shadow:0 0 7px #f7b955;display:inline-block;flex:none}
`;
const page = (title: string, cls: string, body: string, extra = "") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${CSS}${extra}</style></head><body class="${cls}">${body}</body></html>`;

// ---------------------------------------------------------------- shared pieces
const PLACES: [string, string][] = [
  ["home", "Home"],
  ["chat", "Meeting room"],
  ["tree", "Team"],
  ["shift", "Work"],
  ["more", "More"],
];
const rail = (on: string) =>
  `<nav class="rail">${PLACES.map(([ic, n]) => `<a class="${n === on ? "on" : ""}">${icon(ic, 32)}${n}</a>`).join("")}</nav>
<div class="top"><div class="gear" aria-label="Settings">${icon("cog", 32)}</div><img class="me" src="${face("ceo-you")}" width="48" height="48" alt="You"></div>`;

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function stars(w: number, h: number, n: number, seed: number, skip: [number, number, number, number][] = []) {
  const r = rng(seed);
  let out = "";
  for (let i = 0; i < n; i++) {
    const x = Math.round(r() * w);
    const y = Math.round(r() * h);
    const o = (0.35 + r() * 0.6).toFixed(2);
    if (skip.some(([a, b, c, d]) => x > a && x < a + c && y > b && y < b + d)) continue;
    if (r() < 0.32) out += `<path d="M${x} ${y - 3}v6M${x - 3} ${y}h6" stroke="#fff" stroke-opacity="${o}" stroke-width="1.6"/>`;
    else out += `<rect x="${x}" y="${y}" width="2" height="2" fill="#fff" fill-opacity="${o}"/>`;
  }
  return out;
}
const sparkle = (x: number, y: number, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-8L2-2L8 0L2 2L0 8L-2 2L-8 0L-2-2Z" fill="#f7b955"/>`;
function waterLines(w: number, h: number, seed: number) {
  const r = rng(seed);
  let out = "";
  for (let i = 0; i < 26; i++) out += `<i style="left:${Math.round(r() * w)}px;top:${Math.round(10 + r() * (h - 20))}px;width:${Math.round(18 + r() * 46)}px"></i>`;
  return out;
}

// the company's arc (the same shape as Today's wheel)
type Arc = { cx: number; base: number; rx: number; ry: number };
const at = (a: Arc, t: number): [number, number] => [a.cx - a.rx * Math.cos(t * Math.PI), a.base - a.ry * Math.sin(t * Math.PI)];
function arcPath(a: Arc, t0: number, t1: number) {
  const n = 48;
  let d = "";
  for (let i = 0; i <= n; i++) {
    const [x, y] = at(a, t0 + ((t1 - t0) * i) / n);
    d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}
function arcSvg(a: Arc, w: number, h: number, night: boolean, now: number, cur: [number, number], seed = 7, skip: [number, number, number, number][] = [], nStars = 70) {
  const past = night
    ? `<linearGradient id="pg" x1="${a.cx - a.rx}" x2="${a.cx}" y1="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f5c36b"/><stop offset=".35" stop-color="#ffffff"/><stop offset="1" stop-color="#7db3f2"/></linearGradient>`
    : `<linearGradient id="pg" x1="${a.cx - a.rx}" x2="${a.cx}" y1="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffc25a"/><stop offset="1" stop-color="#f5a524"/></linearGradient>`;
  const [hx, hy] = at(a, now);
  return `<svg width="${w}" height="${h}" style="position:absolute;left:0;top:0" aria-hidden="true"><defs>${past}
  <radialGradient id="halo"><stop offset="0" stop-color="${night ? "#ffd98a" : "#fff3c4"}" stop-opacity="${night ? 0.22 : 0.8}"/><stop offset="1" stop-color="${night ? "#9cc6f6" : "#fff3c4"}" stop-opacity="0"/></radialGradient></defs>
  ${night ? stars(w, a.base - 10, nStars, seed, skip) : ""}
  <circle cx="${hx}" cy="${hy - 30}" r="${a.ry * 0.62}" fill="url(#halo)"/>
  <path d="${arcPath(a, 0, now)}" fill="none" stroke="url(#pg)" stroke-width="7" stroke-linecap="round" ${night ? "" : 'style="filter:drop-shadow(0 0 6px #ffc25a88)"'}/>
  <path d="${arcPath(a, now, 1)}" fill="none" stroke="#fff" stroke-opacity="${night ? 0.8 : 0.95}" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="0 10"/>
  <path d="${arcPath(a, cur[0], cur[1])}" fill="none" stroke="${night ? "#45c4ea" : "#2f8be8"}" stroke-width="10" stroke-linecap="round" style="filter:drop-shadow(0 0 8px ${night ? "#45c4ea99" : "#2f8be888"})"/>
  </svg>`;
}
// a stop on the arc: a pixel icon in place, with "!" when it waits for him
const stop = (x: number, y: number, ic: string, size = 32, bang = false) =>
  `<div style="position:absolute;left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;filter:drop-shadow(0 2px 3px rgb(0 0 0 / .35))">${icon(ic, size)}${
    bang ? `<span class="bang" style="right:-10px;top:-10px">!</span>` : ""
  }</div>`;
// the sun mark standing at "now"
const sunAt = (x: number, y: number, size: number) => `<div style="position:absolute;left:${x - size / 2}px;top:${y - (size * 13.4) / 24}px">${sunMark(size)}</div>`;

// the video the CMO made: a still from it, with a play button (no person in it)
const thumb = (w: number, h: number) =>
  `<div style="width:${w}px;height:${h}px;border-radius:${Math.min(w, h) * 0.26}px;background:linear-gradient(180deg,#2f6fc0 0%,#7fb0e6 70%,#2a4f86 70%,#1d3a66 100%);position:relative;overflow:hidden;flex:none;box-shadow:inset 0 1px 0 rgb(255 255 255 / .3),0 0 0 1px rgb(255 255 255 / .16)">
  <div style="position:absolute;left:50%;top:${h * 0.7}px;transform:translate(-50%,-${(Math.min(w, h) * 0.5 * 13.4) / 24}px)">${sunMark(Math.min(w, h) * 0.5).replace("filter:drop-shadow(0 0 10px rgb(255 205 110 / .55))", "")}</div>
  <span style="position:absolute;right:6px;bottom:6px;width:26px;height:26px;border-radius:50%;background:#0c1830d9;color:#fff;display:flex;align-items:center;justify-content:center">${icon("play", 16)}</span></div>`;

const talkBtn = (big = false) =>
  `<button class="talk sunbtn" aria-label="Talk" style="${big ? "height:64px;padding:0 26px 0 20px;font-size:19px" : ""}">${icon("voice", big ? 32 : 16)}Talk</button>`;
const chatbar = (ph: string, big = false) => `<div class="chatbar"><span class="ph">${ph}</span>${talkBtn(big)}</div>`;
const listenBtn = (s = 48) => `<button class="btn ghost round" aria-label="Listen" style="height:${s}px;width:${s}px;flex:none">${icon("listen", 16)}</button>`;

// ---------------------------------------------------------------- 1. Home (laptop), night and day
function homeLaptop(night: boolean) {
  const W = 1104;
  const H = 700;
  const arc: Arc = { cx: 300, base: 612, rx: 248, ry: 226 };
  const now = 0.52;
  const [nx, ny] = at(arc, now);
  const [ax, ay] = at(arc, 0.72); // the training run ends
  const [vx, vy] = at(arc, 0.33); // the video waits
  const [cx2, cy2] = at(arc, 0.19); // the sync fix, in review
  const [fx, fy] = at(arc, 0.07); // done
  const [bx, by] = at(arc, 0.9); // tomorrow's brief
  const cloudA = weatherCloudStyle(0, "tip");
  const cloudB = weatherCloudStyle(2, "tip");
  const cloud = (s: any, x: number, y: number, w: number, o = 1) =>
    `<div class="cloud" style="left:${x}px;top:${y}px;width:${w}px;height:${(9 + 5) * 2 + 6}px;--cloud-day:${s["--cloud-day"].replace(/"/g, "&quot;")};--cloud-night:${s["--cloud-night"].replace(/"/g, "&quot;")};--cloud-slice:${s["--cloud-slice"]};border-width:${s.borderWidth};opacity:${o}"></div>`;
  return page(
    "HQ Home",
    night ? "night" : "day",
    `<div style="width:1440px;height:900px;position:relative">
${rail("Home")}
<div class="panel" style="height:${H}px;background:var(--sky) top/100% ${arc.base}px no-repeat">
 ${night ? "" : cloud(cloudA, 360, 150, 150, 0.95) + cloud(cloudB, 120, 96, 110, 0.85)}
 ${arcSvg(arc, W, H, night, now, [now, 0.72], night ? 11 : 3, [[590, 120, 520, 500], [0, 0, 240, 80]])}
 <div class="title serif" style="left:28px;top:22px">Today<span class="chev"></span></div>
 ${stop(fx, fy, "tick", 32)}
 ${stop(cx2, cy2, "cog", 32)}
 <div class="lbl" style="left:${cx2 + 26}px;top:${cy2 - 2}px">Sync fix</div>
 ${stop(vx, vy, "clapper", 40, true)}
 ${stop(ax, ay, "chip", 32)}
 <div style="position:absolute;left:${ax + 22}px;top:${ay - 4}px" class="mini"><i style="width:42%"></i></div>
 ${stop(bx, by, "note", 32)}
 <div class="lbl" style="left:${bx - 62}px;top:${by - 12}px;opacity:.92">8 AM</div>
 <svg width="${W}" height="${H}" style="position:absolute;left:0;top:0">${sparkle(230, 540, 1)}${sparkle(330, 500, 0.8)}${sparkle(160, 580, 0.75)}</svg>
 ${sunAt(nx, ny, 120)}
 <div class="water" style="top:${arc.base}px;height:${H - arc.base}px">${waterLines(W, H - arc.base, 5)}</div>
 <!-- the one thing that needs you -->
 <div class="col" style="position:absolute;left:588px;top:168px;width:492px;gap:22px">
  <div class="row" style="gap:14px">${icon("clapper", 48)}<h1 class="serif" style="font-size:40px;line-height:1.12;color:var(--onsky);white-space:nowrap">Post “Study with me”?</h1></div>
  <div class="row" style="gap:12px">
   <button class="btn sunbtn">${icon("check", 16)}Yes, post it</button>
   <button class="btn ghost">Send changes</button>
   <button class="btn ghost round" aria-label="Watch it">${icon("play", 16)}</button>
  </div>
  <div class="row" style="gap:10px;font-size:19px;color:var(--onsky2)">Then ${icon("chip", 16)} Training ends · 2 AM</div>
 </div>
 <div class="col" style="position:absolute;left:588px;top:420px;width:492px;gap:14px">
  <div class="glass note">
   <div class="tile">${icon("flag", 32)}</div>
   <div class="col" style="flex:1;gap:0"><span class="who">COO</span><span class="say">Nothing ships today.</span></div>
   ${listenBtn(52)}
  </div>
  <div class="row" style="margin-top:6px"><span class="chip">${icon("chat", 16)}Meeting room</span></div>
  ${chatbar("Message the meeting room…")}
 </div>
 <div class="sample" style="left:28px;bottom:20px">Sample data</div>
</div>
</div>`,
  );
}

// ---------------------------------------------------------------- 2. Meeting room (laptop, night): the group chat, full height on the sky
function meetingRoom() {
  const W = 1104;
  const H = 816;
  const colL = 150;
  const colW = 800;
  const msg = (dept: string, text: string, extra = "", listen = false) => `
<div class="row" style="gap:16px;align-items:flex-start">
 <div class="tile">${icon(D[dept].icon, 32)}</div>
 <div class="col" style="gap:0;flex:1"><span class="who">${D[dept].title}</span>
  <div class="row" style="gap:14px"><span class="say">${text}</span>${listen ? listenBtn(40) : ""}</div>${extra}</div>
</div>`;
  const ask = `
<div class="glass" style="border-radius:26px;padding:12px 22px 12px 12px;margin-top:10px;display:flex;gap:18px;align-items:center;align-self:flex-start">
 ${thumb(120, 84)}
 <div class="col" style="gap:10px">
  <div class="row" style="gap:10px"><button class="btn sunbtn" style="height:52px">${icon("check", 16)}Yes, post it</button><button class="btn ghost" style="height:52px">Send changes</button></div>
  <div class="row" style="gap:9px;color:var(--tx2);font-size:16px">${icon("voice", 16)}Or say “yes, post it”</div>
 </div>
</div>`;
  const spend = `
<div class="row" style="gap:12px;margin-top:10px">
 <div class="mini" style="width:220px;height:14px;border-radius:8px"><i style="width:30%"></i></div>
 <button class="btn ghost" style="height:46px;padding:0 18px;font-size:16px">${icon("pause", 16)}Pause</button>
 <button class="btn ghost" style="height:46px;padding:0 18px;font-size:16px">${icon("stop", 16)}Stop</button>
</div>`;
  const people = DEPTS.map(
    (d) =>
      `<span class="pill" aria-label="Talk to the ${d.title} alone" style="width:44px;padding:0;justify-content:center;position:relative">${icon(d.icon, 16)}${
        ["coo", "cto", "ai", "cmo"].includes(d.key) ? '<i class="on-dot" style="position:absolute;right:-1px;top:-1px;width:10px;height:10px"></i>' : ""
      }</span>`,
  ).join("");
  return page(
    "HQ Meeting room",
    "night",
    `<div style="width:1440px;height:900px;position:relative">
${rail("Meeting room")}
<div class="panel" style="height:${H}px">
 <svg width="${W}" height="${H}" style="position:absolute;left:0;top:0">${stars(W, H - 40, 110, 21, [[colL - 10, 130, colW + 80, 600], [0, 0, 460, 76], [0, 76, W, 56]])}</svg>
 <div class="title serif" style="left:28px;top:22px">${icon("chat", 32)}Meeting room</div>
 <button class="btn sunbtn" style="position:absolute;right:28px;top:20px;height:50px;font-size:17px">${icon("listen", 16)}Catch me up</button>
 <!-- who's here: everyone, or tap one to talk alone -->
 <div class="row" style="position:absolute;left:28px;top:84px;gap:8px">
  <span class="pill" style="background:var(--acs);box-shadow:inset 0 1px 0 rgb(255 255 255 / .16),0 0 0 1px rgb(125 179 242 / .45)">${icon("chat", 16)}Everyone</span>
  <span style="width:1px;height:26px;background:rgb(255 255 255 / .14);margin:0 6px"></span>
  ${people}
 </div>
 <div class="col" style="position:absolute;left:${colL}px;top:166px;width:${colW}px;gap:20px">
  ${msg("coo", "Nothing ships today. One video waits for you.", "", true)}
  ${msg("cmo", "“Study with me” is ready. Post it?", ask)}
  ${msg("cto", "Sync fix is in review.")}
  ${msg("cfo", "Training spend: 18 of 60 credits.", spend)}
  <div class="row" style="gap:14px;justify-content:flex-end;align-items:flex-end">
   <div style="background:var(--mine);border-radius:24px 24px 6px 24px;padding:11px 22px;box-shadow:inset 0 1px 0 rgb(255 255 255 / .14),0 0 0 1px rgb(125 179 242 / .35)"><span class="say">Good. Let it run overnight.</span></div>
   <img class="me" src="${face("ceo-you")}" width="48" height="48" alt="You">
  </div>
  <div class="row" style="gap:10px;align-self:center;color:var(--tx2);font-size:16px">${icon("check", 16)}Training runs overnight<button class="btn ghost" style="height:40px;padding:0 16px;font-size:15px;margin-left:6px">${icon("undo", 16)}Undo</button></div>
 </div>
 <div class="water" style="top:${H - 40}px;height:40px">${waterLines(W, 40, 9)}</div>
 <div style="position:absolute;left:${colL}px;width:${colW}px;top:${H - 124}px">${chatbar("Message the meeting room…", true)}</div>
 <div class="sample" style="right:28px;bottom:12px">Sample data</div>
</div>
</div>`,
  );
}

// ---------------------------------------------------------------- 3. Team (laptop, night): the family tree, the one place with names and pictures
function team() {
  const W = 1104;
  const H = 816;
  const colW = 132;
  const gap = 2;
  const left = (W - (8 * colW + 7 * gap)) / 2;
  const colX = (i: number) => left + i * (colW + gap);
  const centerX = W / 2;
  const P = 76; // every portrait the same size
  const portrait = (file: string, alt: string) =>
    `<img src="${face(file)}" width="${P}" height="${P}" alt="${alt}" style="width:${P}px;height:${P}px;border-radius:50%;object-fit:cover;flex:none;box-shadow:0 0 0 2px rgb(255 255 255 / .22),0 12px 26px -12px #000c">`;
  const initials = (name: string) =>
    `<div style="width:40px;height:40px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,#2e4c7c,#203a62);box-shadow:inset 0 1px 0 rgb(255 255 255 / .16),0 0 0 1.5px rgb(125 179 242 / .5);color:#dfeafa;font:600 14px Geist;letter-spacing:.04em">${name
      .split(" ")
      .map((s) => s[0])
      .join("")}</div>`;
  const yYou = 14;
  const yCoo = 150;
  const yHead = 296;
  const yTeam = 470;
  const rowH = 62;
  let lines = "";
  const L = (d: string) => (lines += `<path d="${d}" fill="none" stroke="#7db3f2" stroke-opacity=".5" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`);
  L(`M${centerX} ${yYou + P + 40}V${yCoo - 8}`);
  L(`M${centerX} ${yCoo + P + 40}V${yHead - 20}`);
  L(`M${colX(0) + colW / 2} ${yHead - 8}V${yHead - 20}H${colX(7) + colW / 2}V${yHead - 8}`);
  for (let i = 1; i < 7; i++) L(`M${colX(i) + colW / 2} ${yHead - 20}V${yHead - 8}`);
  HEADS.forEach((h, i) => {
    const n = TEAMS[h.d].length;
    if (!n) return;
    const x = colX(i) + 12;
    const yLast = yTeam + (n - 1) * rowH + 20;
    L(`M${colX(i) + colW / 2} ${yHead + P + 66}V${yTeam - 14}H${x}V${yLast}`);
    for (let k = 0; k < n; k++) L(`M${x} ${yTeam + k * rowH + 20}h7`);
  });
  const big = (file: string, name: string, title: string, y: number, ic: string, on = false) => `
<div class="col" style="position:absolute;left:${centerX - 120}px;top:${y}px;width:240px;align-items:center;gap:6px">${portrait(file, name)}
 <div class="row" style="gap:12px;font-size:18px;font-weight:700;line-height:1.3">${name}${on ? '<i class="on-dot"></i>' : ""}<span class="row" style="gap:6px;color:var(--mu);font-size:15px;font-weight:600">${icon(ic, 16)}${title}</span></div></div>`;
  return page(
    "HQ Team",
    "night",
    `<div style="width:1440px;height:900px;position:relative">
${rail("Team")}
<div class="panel" style="height:${H}px">
 <svg width="${W}" height="${H}" style="position:absolute;left:0;top:0">${stars(W, 760, 110, 33, [[0, 282, W, 470], [W / 2 - 150, 0, 300, 290], [0, 0, 260, 80]])}${lines}</svg>
 <div class="title serif" style="left:28px;top:22px">${icon("tree", 32)}Team</div>
 <button class="btn ghost" style="position:absolute;right:28px;top:20px;height:50px;font-size:17px">${icon("pause", 16)}Pause everyone</button>
 ${big("ceo-you", "You", "CEO", yYou, "home")}
 ${big("coo-maya-lin", "Maya Lin", "COO", yCoo, "flag", true)}
 ${HEADS.map(
   (h, i) => `<div class="col" style="position:absolute;left:${colX(i)}px;top:${yHead}px;width:${colW}px;align-items:center;gap:4px">${portrait(h.file, h.name)}
   <div class="row" style="gap:6px;font-size:16px;font-weight:700;margin-top:4px;line-height:1.3;white-space:nowrap">${h.name}${h.on ? '<i class="on-dot"></i>' : ""}</div><div class="row" style="gap:6px;color:var(--mu);font-size:14px;font-weight:600;line-height:1.3">${icon(D[h.d].icon, 16)}${D[h.d].short}</div></div>`,
 ).join("")}
 ${HEADS.map((h, i) =>
   TEAMS[h.d]
     .map(
       (m, k) => `<div class="row" style="position:absolute;left:${colX(i) + 22}px;top:${yTeam + k * rowH}px;width:${colW - 20}px;gap:8px">${initials(m.name)}
   <div class="col" style="gap:0;min-width:0;line-height:1.3"><div class="row" style="gap:5px;font-size:14px;font-weight:700;white-space:nowrap">${m.name.split(" ")[0]}${m.on ? '<i class="on-dot" style="width:7px;height:7px"></i>' : ""}</div><span style="color:var(--mu);font-size:13px;font-weight:500;white-space:nowrap">${m.role}</span></div></div>`,
     )
     .join(""),
 ).join("")}
 <div class="water" style="top:${H - 46}px;height:46px">${waterLines(W, 46, 4)}</div>
 <div class="sample" style="right:28px;bottom:16px">Sample data</div>
</div>
</div>`,
  );
}

// ---------------------------------------------------------------- 4. Home (phone, night): talk first
function homePhone() {
  const W = 390;
  const base = 312;
  const arc: Arc = { cx: 195, base, rx: 150, ry: 150 };
  const now = 0.52;
  const [nx, ny] = at(arc, now);
  const [ax, ay] = at(arc, 0.72);
  const [vx, vy] = at(arc, 0.32);
  const [cx2, cy2] = at(arc, 0.17);
  const [fx, fy] = at(arc, 0.06);
  const [bx, by] = at(arc, 0.92);
  const dock = `<nav class="glass" style="position:absolute;left:12px;right:12px;bottom:14px;height:70px;border-radius:30px;display:flex;align-items:center;justify-content:space-around;padding:0 6px;background:rgb(15 26 46 / .84)">
${PLACES.map(
  ([ic, n]) =>
    `<a style="display:flex;flex-direction:column;align-items:center;gap:3px;width:${n === "Meeting room" ? 84 : 62}px;padding:6px 0;border-radius:20px;font-size:12px;font-weight:600;line-height:1.2;color:${n === "Home" ? "var(--tx)" : "var(--mu)"};${n === "Home" ? "background:#233f68" : ""};white-space:nowrap">${icon(ic, 32).replace('width="32" height="32"', 'width="28" height="28"')}${n}</a>`,
).join("")}</nav>`;
  return page(
    "HQ Home",
    "night",
    `<div style="width:390px;height:844px;position:relative;overflow:hidden;background:var(--bg)">
 <div style="position:absolute;inset:0 0 auto 0;height:${base}px;background:var(--sky)"></div>
 ${arcSvg(arc, W, base + 4, true, now, [now, 0.72], 17, [[0, 20, 190, 70], [270, 10, 120, 60]], 60)}
 <div class="title serif" style="left:20px;top:30px;font-size:34px">Today<span class="chev"></span></div>
 <div class="row" style="position:absolute;right:16px;top:24px;gap:10px"><div class="gear" style="width:44px;height:44px">${icon("cog", 32)}</div><img class="me" src="${face("ceo-you")}" width="44" height="44" alt="You"></div>
 ${stop(fx, fy, "tick", 32)}
 ${stop(cx2, cy2, "cog", 32)}
 ${stop(vx, vy, "clapper", 36, true)}
 ${stop(ax, ay, "chip", 32)}
 <div class="mini" style="position:absolute;left:${ax - 66}px;top:${ay - 4}px;width:44px;height:7px"><i style="width:42%"></i></div>
 ${stop(bx, by, "note", 32)}
 ${sunAt(nx, ny, 100)}
 <div class="water" style="top:${base}px;height:100px">${waterLines(W, 90, 12)}</div>
 <div class="col" style="position:absolute;left:20px;right:20px;top:${base + 34}px;gap:16px">
  <div class="row" style="gap:12px">${thumb(56, 56)}<h1 class="serif" style="font-size:27px;line-height:1.15;color:var(--onsky)">Post “Study with me”?</h1></div>
  <div class="row" style="gap:10px">
   <button class="btn sunbtn" style="height:58px;padding:0;flex:1">${icon("check", 16)}Yes, post it</button>
   <button class="btn ghost" style="height:58px;padding:0;flex:1">Send changes</button>
  </div>
  <div class="glass note" style="border-radius:24px;padding:10px 10px 10px 10px">
   <div class="tile" style="width:44px;height:44px;border-radius:14px">${icon("flag", 32)}</div>
   <div class="col" style="flex:1;gap:0"><span class="who" style="font-size:14px">COO</span><span class="say" style="font-size:18px">Nothing ships today.</span></div>
   ${listenBtn(48)}
  </div>
 </div>
 <!-- talk first: the big sun button in the middle, typing beside it -->
 <div style="position:absolute;left:12px;right:12px;bottom:100px;height:70px">
  <div class="glass" style="position:absolute;inset:0;border-radius:32px;background:rgb(15 26 46 / .84)"></div>
  <button class="btn ghost round" aria-label="Type" style="position:absolute;left:12px;top:11px;height:48px;width:48px;color:var(--tx2)">${icon("keys", 16)}</button>
  <span style="position:absolute;left:70px;top:23px;font-size:15px;color:var(--mu)">Meeting room</span>
  <button class="sunbtn" aria-label="Talk to the meeting room" style="position:absolute;left:50%;top:-38px;transform:translateX(-50%);width:100px;height:100px;border-radius:36px;display:flex;flex-direction:column;gap:2px;align-items:center;justify-content:center;font:700 16px Geist;color:#13213d">${icon("voice", 32)}Talk</button>
  <button class="btn ghost round" aria-label="Catch me up" style="position:absolute;right:12px;top:11px;height:48px;width:48px">${icon("listen", 16)}</button>
 </div>
 ${dock}
 <div class="sample" style="right:20px;top:${base + 8}px;font-size:11px">Sample data</div>
</div>`,
  );
}

// ---------------------------------------------------------------- render
const screens: Record<string, { html: string; w: number; h: number }> = {
  "home-night-laptop": { html: homeLaptop(true), w: 1440, h: 900 },
  "home-day-laptop": { html: homeLaptop(false), w: 1440, h: 900 },
  "meeting-room-night-laptop": { html: meetingRoom(), w: 1440, h: 900 },
  "team-night-laptop": { html: team(), w: 1440, h: 900 },
  "home-night-phone": { html: homePhone(), w: 390, h: 844 },
};
const only = process.argv[2];
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const counts: Record<string, number> = {};
for (const [name, s] of Object.entries(screens)) {
  if (only && !name.includes(only)) continue;
  const file = resolve(OUT, name + ".html");
  writeFileSync(file, s.html);
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.goto("file://" + file);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(250);
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  counts[name] = await p.evaluate(() => document.body.innerText.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length);
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(counts));
