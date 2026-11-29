// HQ v11: the room from above, and inside it. Run from repo root:
//   npx tsx docs/design/2026-11-29-headquarters-platform/v11-people/build.mts
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { icon } from "../v7-team/lib.mts";

const OUT = dirname(fileURLToPath(import.meta.url));
const FONTS = "../fonts", V8 = "../v8-people", YOU = "../v5/people/ceo-you-avatar.webp";
const W = 390, H = 844;
type M = { n: string; on?: boolean };
type P = { k: string; t: string; img: string; x: number; y: number; w: number; now?: string; team: M[]; fill: string };
const COL = [14, 200], ROW0 = 308, PITCH = 106;
const cells: [string, string, string, string | undefined, M[], string][] = [
  ["cto", "CTO", "cto", "Testing the sign-in fix", [{ n: "SO", on: true }, { n: "LC", on: true }, { n: "AK" }, { n: "BC" }], "#bba6f6"],
  ["cmo", "CMO", "cmo", "Cutting Monday's video", [{ n: "MH", on: true }, { n: "ZA" }, { n: "JM" }, { n: "LF" }], "#e284d9"],
  ["ai", "Chief AI Officer", "ai", "Scoring its answers", [{ n: "SA" }, { n: "EL", on: true }, { n: "MP" }], "#82a4f4"],
  ["design", "Chief Design Officer", "design", undefined, [{ n: "NB" }, { n: "ER" }], "#ffdb6a"],
  ["cfo", "CFO", "cfo", undefined, [{ n: "RK" }], "#f5968a"],
  ["qa", "Quality & Security", "quality", undefined, [{ n: "TN" }, { n: "DR" }, { n: "HW" }], "#ffc58e"],
  ["fb", "Customer Feedback", "feedback", undefined, [{ n: "NP" }], "#ffb0c6"],
  ["res", "Head of Research", "research", undefined, [], "#74d6fb"],
];
const heads: P[] = cells.map(([k, t, img, now, team, fill], i) => ({ k, t, img, now, team, fill, x: COL[i % 2], y: ROW0 + Math.floor(i / 2) * PITCH, w: 176 }));

const moon = (s = 2) => {
  const g = ["..####..", ".###....", "###.....", "###.....", "###.....", ".###....", "..####..", "........"];
  let d = ""; g.forEach((r, y) => [...r].forEach((c, x) => { if (c === "#") d += `<rect x="${x}" y="${y}" width="1" height="1" fill="#cfd9ee"/>`; }));
  return `<svg class="px" width="${8 * s}" height="${8 * s}" viewBox="0 0 8 8" shape-rendering="crispEdges">${d}</svg>`;
};
// pixel sun over water (the room's art), 4px grid
function sunArt(w: number, h: number) {
  const g = 4, cx = Math.round(w / 2 / g), hz = Math.round((h * 0.62) / g); let d = "";
  for (let y = 0; y < hz; y++) for (let x = 0; x < Math.ceil(w / g); x++) {
    const r = Math.hypot(x - cx, y - hz); if (r < 7.5) d += `<rect x="${x * g}" y="${y * g}" width="${g}" height="${g}" fill="${r < 5.5 ? "#ffd25e" : "#f7a14a"}" opacity="${r < 5.5 ? 1 : 0.9}"/>`;
  }
  for (let y = hz; y < Math.ceil(h / g); y++) for (let x = 0; x < Math.ceil(w / g); x++) {
    const row = y - hz, dx = Math.abs(x - cx), band = row % 2 === 0;
    const sun = dx < 5 - row * 0.5 && row < 8 && band;
    d += `<rect x="${x * g}" y="${y * g}" width="${g}" height="${g}" fill="${sun ? "#f7c25a" : band ? "#27447a" : "#203a6a"}"/>`;
  }
  return `<svg class="px" style="position:absolute;inset:0" width="${w}" height="${h}" shape-rendering="crispEdges">${d}</svg>`;
}
function stars(w: number, h: number, seed: number) {
  let s = seed, o = ""; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 26; i++) { const x = Math.floor(r() * w / 4) * 4, y = Math.floor(r() * h * 0.5 / 4) * 4; o += `<rect x="${x}" y="${y}" width="${r() > 0.8 ? 4 : 2}" height="${r() > 0.8 ? 4 : 2}" fill="#fff" opacity="${(0.3 + r() * 0.5).toFixed(2)}"/>`; }
  return `<svg style="position:absolute;inset:0" width="${w}" height="${h}">${o}</svg>`;
}
const plant = (x: number, y: number) => `<svg class="plant" style="left:${x}px;top:${y}px" width="34" height="34" viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="#0f1c36" opacity=".5"/>${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="17" cy="9" rx="4.5" ry="9" fill="${a % 120 ? "#9aa6e8" : "#b7a6ee"}" transform="rotate(${a} 17 17)"/>`).join("")}<circle cx="17" cy="17" r="3.5" fill="#f2c9a0"/></svg>`;

const mini = (m: M) => `<span class="mini${m.on ? " on" : ""}">${m.n}</span>`;
function slab(o: { img: string; title: string; status: string; on: boolean; w: number; you?: boolean; fill?: string; big?: boolean }) {
  const d = o.big ? 52 : 44;
  return `<div class="slab${o.on ? " lit" : " dim"}${o.big ? " big" : ""}" style="width:${o.w}px">
    <i class="lamp"></i>
    <span class="face${o.on ? " live" : ""}" style="width:${d}px;height:${d}px"><img src="${o.img}" width="${d}" height="${d}" alt="">${o.on ? "" : `<b class="moon">${moon(2)}</b>`}</span>
    <span class="txt"><span class="tt">${o.title}</span><span class="st">${o.status}</span></span></div>`;
}
const status = `<div class="status"><span>9:41</span><span class="row" style="gap:6px"><svg width="18" height="12" viewBox="0 0 18 12"><g fill="#eef3fb"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2.5" width="3" height="9.5" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></g></svg><svg width="26" height="13" viewBox="0 0 26 13"><rect x=".5" y=".5" width="22" height="12" rx="3.5" fill="none" stroke="#eef3fb" opacity=".5"/><rect x="2.5" y="2.5" width="15" height="8" rx="2" fill="#eef3fb"/></svg></span></div>`;
const PLACES: [string, string][] = [["home", "Home"], ["chat", "Room"], ["team", "Team"], ["shift", "Work"], ["more", "More"]];
const dock = `<nav class="dock">${PLACES.map(([i, n]) => `<a class="${n === "Team" ? "on" : ""}">${icon(i, 32)}${n}</a>`).join("")}</nav>`;

const CSS = `
@font-face{font-family:Fraunces;src:url(${FONTS}/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}/geist-latin.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a9b6ca;--edge:rgb(255 255 255 / .14)}
html,body{height:100%}
body{width:${W}px;height:${H}px;font-family:Geist,system-ui,sans-serif;color:var(--tx);-webkit-font-smoothing:antialiased;background:#152643;position:relative;overflow:hidden}
.px{display:block;flex:none;image-rendering:pixelated}.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}
.status{position:absolute;left:0;right:0;top:0;height:54px;padding:18px 34px 0 46px;display:flex;justify-content:space-between;font:600 17px Geist;z-index:30}
.hd{position:absolute;left:22px;right:22px;top:58px;display:flex;align-items:baseline;justify-content:space-between;z-index:12}
.hd h1{font-size:26px}.hd .n{font-size:14px;font-weight:600;color:var(--tx2);display:flex;gap:8px;align-items:center}
.ld{display:inline-block;width:8px;height:8px;border-radius:50%;background:#ffd25e;box-shadow:0 0 0 2px rgb(255 210 94 / .25),0 0 8px 2px rgb(255 210 94 / .6);flex:none}
.dock{position:absolute;left:12px;right:12px;bottom:34px;height:72px;border-radius:28px;display:grid;grid-template-columns:repeat(5,1fr);align-items:center;padding:0 6px;background:rgb(15 26 46 / .96);box-shadow:inset 0 1px 0 rgb(255 255 255 / .08),0 0 0 1px rgb(255 255 255 / .08);z-index:20}
.dock a{display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0 7px;border-radius:20px;font-size:13px;font-weight:600;color:var(--mu)}.dock a.on{color:var(--tx);background:#233f68}
/* floor */
.floor{position:absolute;left:8px;right:8px;top:92px;bottom:0;border-radius:26px 26px 0 0;overflow:hidden;
 background:radial-gradient(ellipse 300px 220px at 50% 36%,rgb(60 96 158 / .55),transparent),linear-gradient(180deg,#1a2f58,#16294b);
 box-shadow:inset 0 0 0 1px rgb(255 255 255 / .12),inset 0 0 60px rgb(10 20 40 / .5)}
.boards{position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 45px,rgb(255 255 255 / .035) 45px 46px)}
.win{position:absolute;left:0;right:0;top:0;height:50px;background:linear-gradient(180deg,#0f2040,#203d73 70%,#2c4d86);overflow:hidden;border-bottom:3px solid rgb(255 255 255 / .22)}
.win .mull{position:absolute;top:0;bottom:0;width:3px;background:rgb(255 255 255 / .2)}
.winlight{position:absolute;left:0;right:0;top:50px;height:60px;background:linear-gradient(180deg,rgb(247 185 85 / .18),transparent)}
.pool{position:absolute;border-radius:50%;background:radial-gradient(circle,rgb(255 205 110 / .30),rgb(255 205 110 / .10) 55%,transparent 72%);pointer-events:none}
.plant{position:absolute}
svg.lines{position:absolute;left:0;top:0;pointer-events:none}
.slab{position:absolute;height:72px;border-radius:20px;background:linear-gradient(180deg,rgb(120 150 205 / .34),rgb(80 110 170 / .26));box-shadow:inset 0 1px 0 rgb(255 255 255 / .3),0 0 0 1px rgb(255 255 255 / .16),0 14px 24px -12px #0009;backdrop-filter:blur(6px)}
.slab.lit{background:linear-gradient(180deg,rgb(255 226 160 / .30),rgb(160 140 150 / .24));box-shadow:inset 0 1px 0 rgb(255 240 200 / .5),0 0 0 1px rgb(255 220 140 / .5),0 0 26px -2px rgb(255 205 100 / .35),0 14px 24px -12px #0009}
.slab.dim{background:linear-gradient(180deg,rgb(80 100 140 / .22),rgb(50 70 110 / .22));box-shadow:inset 0 1px 0 rgb(255 255 255 / .12),0 0 0 1px rgb(255 255 255 / .09),0 12px 20px -12px #0009}
.slab.big{height:64px}
.lamp{position:absolute;right:10px;top:9px;width:9px;height:9px;border-radius:50%;background:#59688a}
.lit .lamp{background:#ffe08a;box-shadow:0 0 0 3px rgb(255 224 138 / .25),0 0 14px 4px rgb(255 210 100 / .7)}
.scr{position:absolute;right:26px;top:11px;width:22px;height:5px;border-radius:3px;background:rgb(255 255 255 / .12)}
.lit .scr{background:#fff3c8;box-shadow:0 0 10px 2px rgb(255 230 160 / .6)}
.face{position:absolute;left:8px;top:8px;border-radius:50%;display:block;overflow:visible}
.face img{display:block;border-radius:50%;object-fit:cover;box-shadow:0 0 0 2px rgb(255 255 255 / .35)}
.dim .face img{filter:grayscale(.55) brightness(.6)}
.face.live img{box-shadow:0 0 0 2px #fff0c0,0 0 0 5px rgb(255 205 100 / .7),0 0 16px 6px rgb(255 205 100 / .5)}
.moon{position:absolute;right:-6px;bottom:-4px;width:20px;height:20px;border-radius:50%;background:#1d3359;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #2b4676}
.txt{position:absolute;left:60px;right:6px;top:8px;display:flex;flex-direction:column;gap:2px}
.tt{font-size:13px;line-height:15px;font-weight:700;color:var(--tx);padding-right:16px}
.st{font-size:13px;line-height:15px;color:var(--mu)}
.lit .st{color:#fff0c8;font-weight:550}
.big .face{top:6px}.big .txt{left:70px;top:10px;gap:3px}.big .tt{font-size:15px;line-height:18px}
.team{position:absolute;display:flex;gap:6px;padding:3px 7px;margin-left:10px;border-radius:0 0 14px 14px;background:rgb(120 150 205 / .14);box-shadow:inset 0 -1px 0 rgb(255 255 255 / .1),0 0 0 1px rgb(255 255 255 / .06)}
.mini{width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:8.5px;font-weight:700;color:#aebbd4;background:rgb(120 150 205 / .28);box-shadow:0 0 0 1px rgb(255 255 255 / .16)}
.mini.on{color:#3a2a08;background:#ffe08a;box-shadow:0 0 0 2px rgb(255 224 138 / .35),0 0 12px 3px rgb(255 205 100 / .6)}
.rug{position:absolute;border-radius:40px;border:2px dashed rgb(255 255 255 / .07)}
.tip{position:absolute;font-size:13px;color:var(--mu)}
.tag{position:absolute;font-size:13px;font-weight:600;color:var(--mu);letter-spacing:.02em}
`;
const doc = (body: string, extra = "") => `<!doctype html><meta charset="utf-8"><style>${CSS}${extra}</style><body>${body}</body>`;

// ============================================================ TOP VIEW
function top() {
  const FW = 374, you = { w: 230, x: (FW - 230) / 2, y: 62 }, coo = { w: 230, x: (FW - 230) / 2, y: 140 };
  let s = `<div class="floor"><div class="boards"></div>`;
  s += `<div class="win">${stars(FW, 50, 7)}${sunArt(FW, 50)}${[1, 2, 3].map((i) => `<i class="mull" style="left:${(FW / 4) * i}px"></i>`).join("")}</div><div class="winlight"></div>`;
  s += plant(8, 60) + plant(FW - 42, 60);
  // lamp pools for working desks
  const live = heads.filter((h) => h.now);
  s += `<div class="pool" style="left:${you.x - 30}px;top:${you.y - 22}px;width:290px;height:120px"></div>`;
  s += `<div class="pool" style="left:${coo.x - 30}px;top:${coo.y - 22}px;width:290px;height:120px"></div>`;
  for (const h of live) s += `<div class="pool" style="left:${h.x - 22 - 8}px;top:${h.y - 92 - 6 + 0}px;width:228px;height:130px"></div>`;
  // threads: him -> COO -> every head (soft glass paths)
  const cx = FW / 2;
  let ln = `<path d="M${cx} ${you.y + 64} V${coo.y}"/><path d="M${cx} ${coo.y + 64} V690"/>`;
  for (let r = 0; r < 4; r++) { const y = ROW0 - 92 + r * PITCH + 39; ln += `<path d="M${cx - 5} ${y} H${cx + 5}"/>`; }
  s += `<svg class="lines" width="${FW}" height="700" fill="none" stroke="rgb(255 226 160 / .42)" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 7">${ln}</svg>`;
  // desks
  s += `<div style="position:absolute;left:${you.x}px;top:${you.y}px">${slab({ img: YOU, title: "You", status: "Head of the room", on: true, w: you.w, big: true })}</div>`;
  s += `<div style="position:absolute;left:${coo.x}px;top:${coo.y}px">${slab({ img: `${V8}/coo.webp`, title: "COO", status: "Sorting tonight's updates", on: true, w: coo.w, big: true })}</div>`;
  for (const h of heads) {
    const x = h.x - 8, y = h.y - 92;
    s += `<div style="position:absolute;left:${x}px;top:${y}px">${slab({ img: `${V8}/${h.img}.webp`, title: h.t, status: h.now ?? "Back at 8 AM", on: !!h.now, w: h.w })}</div>`;
    s += `<div class="team" style="left:${x + 4}px;top:${y + 76}px">${h.team.map(mini).join("")}</div>`.replace(/^.*$/s, (m) => (h.team.length ? m : ""));
  }
  s += `</div>`;
  return doc(`${status}<header class="hd"><h1 class="serif">Your team</h1><span class="n"><i class="ld"></i>4 working now</span></header>${s}${dock}`);
}

// ============================================================ INSIDE (CMO)
function inside() {
  const css = `
  .wall{position:absolute;left:0;right:0;top:0;height:372px;background:linear-gradient(180deg,#0f2040,#1c3768 60%,#27447a);overflow:hidden}
  .wall .win2{position:absolute;left:-10px;right:-10px;top:60px;height:110px;filter:blur(1.5px);opacity:.95}
  .wall .glow{position:absolute;left:50%;top:150px;width:360px;height:300px;margin-left:-180px;border-radius:50%;background:radial-gradient(circle,rgb(255 205 110 / .30),transparent 70%)}
  .back{position:absolute;left:16px;top:62px;width:48px;height:48px;border-radius:50%;background:rgb(15 26 46 / .6);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(255 255 255 / .14);display:flex;align-items:center;justify-content:center;z-index:10}
  .livepill{position:absolute;right:16px;top:70px;height:32px;padding:0 14px;border-radius:16px;background:rgb(15 26 46 / .6);box-shadow:0 0 0 1px rgb(255 220 140 / .45);display:flex;gap:8px;align-items:center;font-size:14px;font-weight:700;color:#ffe9a8;z-index:10}
  .big{position:absolute;left:50%;top:108px;width:168px;height:168px;margin-left:-84px}
  .big img{width:168px;height:168px;border-radius:50%;object-fit:cover;display:block;box-shadow:0 0 0 3px #fff0c0,0 0 0 9px rgb(255 205 100 / .55),0 0 44px 16px rgb(255 205 100 / .4),0 20px 30px -10px #000a}
  .nm{position:absolute;left:0;right:0;top:284px;text-align:center}.nm h2{font-size:28px;line-height:1.1}.nm p{font-size:16px;color:var(--tx2);margin-top:2px;font-weight:600}
  .desk{position:absolute;left:0;right:0;top:346px;bottom:0;border-radius:34px 34px 0 0;background:linear-gradient(180deg,#2c4a7c,#1e3358 40%,#182b4d);box-shadow:inset 0 2px 0 rgb(255 255 255 / .22),0 -10px 30px -8px #0008}
  .mon{position:absolute;left:18px;right:18px;top:16px;border-radius:20px;padding:14px 16px 14px;background:linear-gradient(180deg,#fff3cf,#ffe39a);color:#2a2008;box-shadow:0 0 0 3px #3b4f7a,0 0 36px 4px rgb(255 205 100 / .5)}
  .mon .k{font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;display:flex;gap:8px;align-items:center;color:#6a4b08}
  .mon .l{font:600 21px/1.2 Fraunces,Georgia,serif;margin-top:5px}
  .bar{height:8px;border-radius:4px;background:rgb(80 60 10 / .2);margin-top:11px;overflow:hidden}.bar i{display:block;height:100%;width:66%;border-radius:4px;background:#d98a1d}
  .pr{font-size:14px;font-weight:600;margin-top:6px;color:#5d4408}
  .lab{position:absolute;left:24px;font-size:14px;font-weight:600;color:var(--mu)}
  .step{position:absolute;left:18px;right:18px;height:32px;display:flex;align-items:center;gap:12px;font-size:16px;color:var(--tx)}
  .step .ck{width:26px;height:26px;border-radius:50%;background:rgb(255 255 255 / .08);display:flex;align-items:center;justify-content:center;flex:none}
  .step em{margin-left:auto;font-style:normal;font-size:13px;color:var(--mu)}
  .tm{position:absolute;top:0;display:flex;flex-direction:column;align-items:center;gap:5px;width:84px;font-size:13px;color:var(--tx2);font-weight:600}
  .tm .b{width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;color:#aebbd4;background:rgb(120 150 205 / .3);box-shadow:0 0 0 1px rgb(255 255 255 / .18)}
  .tm.on .b{color:#3a2a08;background:#ffe08a;box-shadow:0 0 0 3px rgb(255 224 138 / .35),0 0 16px 4px rgb(255 205 100 / .6)}
  .tm small{font-size:13px;color:var(--mu);font-weight:500}.tm.on small{color:#ffe9a8}
  .act{position:absolute;bottom:40px;height:56px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:10px;font:700 18px Geist}
  .yel{left:18px;width:190px;color:#262320;background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:inset 0 1px 0 #fffb,0 10px 26px -8px rgb(247 181 69 / .75)}
  .msg{left:220px;right:18px;color:var(--tx);background:rgb(255 255 255 / .09);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(255 255 255 / .16)}
  .hb{position:absolute;left:50%;bottom:9px;width:134px;height:5px;margin-left:-67px;border-radius:3px;background:rgb(238 243 251 / .85)}
  `;
  const steps = [["Wrote the video's opening line", "10 min ago"], ["Picked the 3 best clips", "25 min ago"], ["Sent the plan to Maya", "1 h ago"]];
  const team: [string, string, boolean, string][] = [["MH", "Marcus", true, "Editing"], ["ZA", "Zoe", false, "Resting"], ["JM", "Jade", false, "Resting"], ["LF", "Liam", false, "Resting"]];
  const body = `${status}
  <div class="wall"><div class="win2">${stars(410, 100, 11)}${sunArt(410, 100)}</div><div class="glow"></div></div>
  <div class="back">${icon("back", 32)}</div><div class="livepill"><i class="ld"></i>Live</div>
  <div class="big"><img src="${V8}/cmo.webp" alt=""></div>
  <div class="nm"><h2 class="serif">Chloe Dubois</h2><p>CMO · at her desk now</p></div>
  <section class="desk">
    <div class="mon"><div class="k">${icon("video", 16)}Right now</div><div class="l">Cutting Monday's video</div><div class="bar"><i></i></div><div class="pr">2 of 3 clips done</div></div>
    <div class="lab" style="top:140px">Just did</div>
    ${steps.map(([t, a], i) => `<div class="step" style="top:${160 + i * 32}px"><span class="ck">${icon("check", 16)}</span>${t}<em>${a}</em></div>`).join("")}
    <div class="lab" style="top:268px">Her team</div>
    <div style="position:absolute;left:18px;right:18px;top:292px;height:70px">${team.map(([n, nm, on, st], i) => `<div class="tm${on ? " on" : ""}" style="left:${i * 88 + 2}px"><span class="b">${n}</span>${nm}<small>${st}</small></div>`).join("")}</div>
  </section>
  <a class="act yel">${icon("voice", 32)}Talk</a><a class="act msg">${icon("chat", 32)}Message</a><i class="hb"></i>`;
  return doc(body, css);
}

const files = { "room-top": top(), "room-inside": inside() };
const browser = await chromium.launch({ args: ["--no-sandbox"] });
for (const [name, html] of Object.entries(files)) {
  const file = resolve(OUT, name + ".html");
  writeFileSync(file, html);
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.goto("file://" + file);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForLoadState("networkidle");
  const rep = await p.evaluate(() => {
    const out: string[] = [];
    const els = [...document.querySelectorAll(".slab,.team,.act,.back")].map((e) => ({ e, r: e.getBoundingClientRect() }));
    for (let i = 0; i < els.length; i++) {
      const a = els[i].r;
      if (a.right > innerWidth - 4 || a.left < 4) out.push("edge " + (els[i].e.textContent || "").trim().slice(0, 14));
      if ((els[i].e.matches(".act,.back")) && a.height < 44) out.push("small");
      for (let j = i + 1; j < els.length; j++) { const b = els[j].r; if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`overlap ${(els[i].e.textContent || "").trim().slice(0, 12)} / ${(els[j].e.textContent || "").trim().slice(0, 12)}`); }
    }
    return out;
  });
  console.log(name, JSON.stringify(rep));
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  await ctx.close();
}
await browser.close();
