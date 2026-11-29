// HQ v7, Team page: three directions (A orbit, B tree, C constellation), each as page + tapped CTO.
// Run from repo root: npx tsx docs/design/2026-11-29-headquarters-platform/v7-team/build.mts
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { icon } from "./lib.mts";

const OUT = dirname(fileURLToPath(import.meta.url));
const FONTS = "../fonts", PEOPLE = "../v5/people";
const W = 390, H = 844;

type Member = { name: string; job: string; working?: boolean };
type Head = { key: string; title: string; name: string; icon: string; fill: string; job: string; team: Member[]; working?: boolean; pron: string };
const COO = { title: "COO", name: "Maya Lin", fill: "#fff1d2" };
const H_ = (key: string): Head => HEADS.find((h) => h.key === key)!;
const HEADS: Head[] = [
  { key: "cfo", title: "CFO", name: "Victor Hale", pron: "His", icon: "money", fill: "#f5968a", job: "Watches the money and the spend limits.", team: [{ name: "Ruth Kim", job: "Checks prices and spending" }] },
  { key: "design", title: "Chief Design Officer", name: "Owen Park", pron: "His", icon: "palette", fill: "#ffdb6a", job: "Decides what the app does and how it looks.", team: [{ name: "Nina Brooks", job: "Draws the screens" }, { name: "Ethan Ross", job: "Watches how students use it" }] },
  { key: "cto", title: "CTO", name: "Priya Shah", pron: "Her", icon: "code", fill: "#bba6f6", job: "Builds the app and keeps it working.", working: true,
    team: [{ name: "Sam Ortiz", job: "Checks every code change", working: true }, { name: "Leo Chen", job: "Keeps the app up and fast", working: true }, { name: "Ava Kim", job: "Keeps the data correct" }, { name: "Ben Carter", job: "Puts updates live" }] },
  { key: "qa", title: "Quality & Security", name: "Grace Moreno", pron: "Her", icon: "shield", fill: "#ffc58e", job: "Tests everything and keeps data safe.", team: [{ name: "Tara Nguyen", job: "Tests every screen" }, { name: "Daniel Ross", job: "Keeps accounts safe" }, { name: "Hannah Wolfe", job: "Tracks the legal rules" }] },
  { key: "ai", title: "Chief AI Officer", name: "Kenji Mori", pron: "His", icon: "chip", fill: "#82a4f4", job: "Trains our own AI and checks its answers.", working: true, team: [{ name: "Sofia Alvarez", job: "Writes tests for the skyling" }, { name: "Ezra Lane", job: "Checks its answers", working: true }, { name: "Mina Patel", job: "Scores the answers" }] },
  { key: "fb", title: "Customer Feedback", name: "Rosa Delgado", pron: "Her", icon: "feedback", fill: "#ffb0c6", job: "Turns what users say into fixes.", team: [{ name: "Noah Price", job: "Answers people's reports" }] },
  { key: "cmo", title: "CMO", name: "Chloe Dubois", pron: "Her", icon: "megaphone", fill: "#e284d9", job: "Makes the videos and gets people to find us.", working: true,
    team: [{ name: "Marcus Hill", job: "Makes the videos", working: true }, { name: "Zoe Adams", job: "Talks with followers" }, { name: "Jade Morgan", job: "Works with schools" }, { name: "Liam Foster", job: "Sees what brings people in" }] },
  { key: "res", title: "Head of Research", name: "Aaron Blake", pron: "His", icon: "find", fill: "#74d6fb", job: "Finds out what students need next.", team: [] },
];
const ini = (n: string) => n.split(" ").map((w) => w[0]).join("");
const f1 = (n: number) => n.toFixed(1);
const rad = (d: number) => (d * Math.PI) / 180;
function rng(seed: number) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; }
function dust(seed: number, n: number, avoid: (x: number, y: number) => boolean) {
  const r = rng(seed); let s = "";
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = 96 + r() * 640, big = r() > 0.92, o = 0.14 + r() * 0.32;
    if (avoid(x, y)) continue;
    s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${big ? 2.5 : 1.5}" height="${big ? 2.5 : 1.5}" fill="#fff" opacity="${o.toFixed(2)}"/>`;
  }
  return `<svg class="dust" width="${W}" height="${H}" aria-hidden="true">${s}</svg>`;
}

// ------------------------------------------------------------ shared chrome
const PLACES: [string, string, string?][] = [["home", "Home"], ["chat", "Room", "4"], ["team", "Team"], ["shift", "Work"], ["more", "More"]];
const dock = `<nav class="dock">${PLACES.map(([ic, n, d]) => `<a class="${n === "Team" ? "on" : ""}">${icon(ic, 32)}${n}${d ? `<span class="dot">${d}</span>` : ""}</a>`).join("")}</nav>`;
const status = `<div class="status" aria-hidden="true"><span>9:41</span><span class="row" style="gap:6px">
 <svg width="18" height="12" viewBox="0 0 18 12"><g fill="#eef3fb"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2.5" width="3" height="9.5" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></g></svg>
 <svg width="26" height="13" viewBox="0 0 26 13"><rect x=".5" y=".5" width="22" height="12" rx="3.5" fill="none" stroke="#eef3fb" opacity=".5"/><rect x="2.5" y="2.5" width="15" height="8" rx="2" fill="#eef3fb"/><rect x="24" y="4.5" width="1.6" height="4" rx=".8" fill="#eef3fb" opacity=".5"/></svg></span></div>`;
const header = `<header class="hd"><h1 class="serif">Your team</h1><span class="sample">Sample data</span></header>`;
const youImg = (d: number) => `<img class="youimg" src="${PEOPLE}/ceo-you-avatar.webp" width="${d}" height="${d}" alt="You">`;
const av = (m: { name: string }, fill: string, d: number, on = false) =>
  `<span class="mav${on ? " on" : ""}" style="width:${d}px;height:${d}px;background:${fill};font-size:${Math.round(d * 0.36)}px">${ini(m.name)}</span>`;

// the bottom sheet: the same top for every direction, the team part differs
function sheet(h: Head, team: string) {
  return `<div class="scrim"></div><section class="sheet">
  <i class="grab"></i>
  <div class="row" style="gap:16px;align-items:center">
    <span class="avatar"><span class="ini" style="background:${h.fill}">${ini(h.name)}</span><span class="badge">${icon(h.icon, 16)}</span></span>
    <div class="col" style="flex:1;min-width:0;gap:3px"><h2 class="serif">${h.name}</h2>
      <span class="row" style="gap:10px;font-size:16px;color:var(--tx2);font-weight:600">${h.title}${h.working ? `<span class="row" style="gap:7px;font-weight:500;font-size:15px;color:var(--mu)"><i class="livedot"></i>Working now</span>` : ""}</span></div>
    <span class="round x">${icon("close", 32)}</span>
  </div>
  <p class="job">${h.job}</p>
  <div class="row" style="gap:10px;margin-top:16px"><span class="act yellow">${icon("voice", 32)}Talk</span><span class="act msg">${icon("chat", 32)}Message</span></div>
  <div class="teamhead">${h.pron} team</div>
  ${team}
  <i class="homebar"></i></section>`;
}

const CSS = `
@font-face{font-family:Fraunces;src:url(${FONTS}/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}/geist-latin.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a9b6ca;--page:#152643;--edge:rgb(255 255 255 / .14);--safe-bottom:34px}
html,body{height:100%}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);-webkit-font-smoothing:antialiased;letter-spacing:.01em;background:var(--page);position:relative;overflow:hidden}
button{all:unset}
.px{display:block;flex:none;image-rendering:pixelated}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}
.sky{position:absolute;inset:0;background:radial-gradient(ellipse 280px 340px at 195px 400px,rgb(46 78 134 / .85),rgb(46 78 134 / 0)),linear-gradient(180deg,#152643 0%,#1a3060 42%,#1c3361 68%,#16294b 100%)}
.dust{position:absolute;left:0;top:0}
.status{position:absolute;left:0;right:0;top:0;height:54px;padding:18px 34px 0 46px;display:flex;justify-content:space-between;font:600 17px Geist;z-index:20}
.hd{position:absolute;left:22px;right:22px;top:64px;display:flex;align-items:baseline;justify-content:space-between;z-index:3}
.hd h1{font-size:28px}
.sample{font-size:12px;opacity:.55;font-weight:500}
.round{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center}
.yellow{color:#262320;background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:inset 0 1px 0 #fffb,0 10px 26px -8px rgb(247 181 69 / .75)}
.dock{position:absolute;left:12px;right:12px;bottom:var(--safe-bottom);height:72px;border-radius:28px;display:grid;grid-template-columns:repeat(5,1fr);align-items:center;padding:0 6px;background:rgb(15 26 46 / .96);box-shadow:inset 0 1px 0 rgb(255 255 255 / .08),0 0 0 1px rgb(255 255 255 / .08);z-index:6}
.dock a{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0 7px;border-radius:20px;font-size:13px;font-weight:600;color:var(--mu)}
.dock a.on{color:var(--tx);background:#233f68}
.dot{position:absolute;top:2px;left:calc(50% + 8px);min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#f08a78;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #0f1a2e}
.livedot{display:block;width:10px;height:10px;border-radius:50%;background:#ffd25e;box-shadow:0 0 0 3px rgb(255 210 94 / .22),0 0 10px 2px rgb(255 210 94 / .55)}
.livedot.sm{width:8px;height:8px;box-shadow:0 0 0 2px rgb(255 210 94 / .22),0 0 8px 2px rgb(255 210 94 / .5)}
.youimg{display:block;border-radius:50%;object-fit:cover;box-shadow:0 0 0 3px #f7b955,0 0 0 6px rgb(247 185 85 / .2),0 0 26px 4px rgb(255 200 90 / .35),0 14px 30px -10px #000c}
.disc{border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 34% 28%,color-mix(in srgb,var(--f) 55%,#fff) 0%,var(--f) 62%,color-mix(in srgb,var(--f) 82%,#5a6b90) 100%);
  box-shadow:0 0 0 2px rgb(255 255 255 / .22),0 10px 22px -10px #000c}
.disc.live{box-shadow:0 0 0 2px rgb(255 232 166 / .95),0 0 0 6px rgb(255 210 94 / .16),0 0 22px 5px rgb(255 210 94 / .32),0 10px 22px -10px #000c}
.disc.picked{box-shadow:0 0 0 3px #fff,0 0 0 9px rgb(255 228 154 / .42),0 0 30px 8px rgb(255 210 94 / .5)}
.mav{border-radius:50%;display:flex;align-items:center;justify-content:center;color:#152643;font-weight:700;letter-spacing:.02em;flex:none;box-shadow:0 0 0 2px #1d3359}
.mav.on{box-shadow:0 0 0 2px #ffd25e,0 0 10px 1px rgb(255 210 94 / .5)}
/* sheet */
.scrim{position:absolute;inset:0;background:rgb(16 30 60 / .3);z-index:7}
.sheet{position:absolute;left:0;right:0;bottom:0;z-index:9;padding:10px 18px calc(var(--safe-bottom) + 8px);border-radius:30px 30px 0 0;background:linear-gradient(180deg,#25416f 0%,#1d3359 100%);box-shadow:inset 0 1px 0 rgb(255 255 255 / .16),0 -14px 34px -12px #0007}
.grab{display:block;width:40px;height:5px;border-radius:3px;background:rgb(255 255 255 / .3);margin:0 auto 14px}
.sheet h2{font-size:26px;line-height:1.15}
.avatar{position:relative;flex:none;margin-left:3px}
.ini{width:64px;height:64px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#152643;font-weight:700;font-size:21px;letter-spacing:.03em;box-shadow:0 0 0 3px rgb(255 228 154 / .9),0 0 22px rgb(255 210 94 / .45)}
.badge{position:absolute;right:-14px;bottom:-10px;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#24385d;box-shadow:inset 0 1px 0 var(--edge),0 0 0 2px #25416f}
.sheet .x{width:48px;height:48px;background:rgb(255 255 255 / .08);box-shadow:inset 0 1px 0 var(--edge);color:rgb(200 211 228 / .8);align-self:flex-start;margin-top:-4px}
.job{font-size:18px;line-height:1.4;margin-top:14px}
.act{flex:1;height:56px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:10px;font:700 18px Geist}
.act.msg{color:var(--tx);background:rgb(255 255 255 / .09);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(255 255 255 / .14)}
.teamhead{margin:20px 4px 10px;font-size:15px;font-weight:600;color:var(--mu)}
.homebar{display:block;position:absolute;left:50%;bottom:8px;width:134px;height:5px;margin-left:-67px;border-radius:3px;background:rgb(238 243 251 / .85)}
.tnow{font-size:13px;color:var(--mu);display:flex;align-items:center;gap:6px}
.lbl{position:absolute;text-align:center;font-weight:650;font-size:13px;line-height:1.2;color:var(--tx);transform:translateX(-50%);width:92px;text-shadow:0 1px 6px #0d1a33}
`;
const page = (body: string, extra = "") => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}${extra}</style></head><body>${body}${status}</body></html>`;
// fade the map out just above the sheet so nothing is cut
const FADE = `<script>{const top=document.querySelector(".sheet").getBoundingClientRect().top;const el=document.querySelector(".field");
const m="linear-gradient(180deg,#000 0,#000 "+(top-70)+"px,transparent "+(top-12)+"px)";el.style.maskImage=m;el.style.webkitMaskImage=m}</script>`;

const cto = H_("cto");
const BASE_EXTRA = `.field{position:absolute;inset:0}.dust{position:absolute;left:0;top:0}button{display:block}`;
const photo = (d: number) => youImg(d);
const faces = (h: Head, d = 28, ov = -2) => h.team.slice(0, 4).map((m) => `<span style="margin-right:${ov}px;display:flex">${av(m, h.fill, d, m.working)}</span>`).join("");
const sky = (seed: number) => `<div class="sky"></div>${dust(seed, 130, () => false)}`;
const firstName = (m: Member) => m.name.split(" ")[0];

// ============================================================ B1: the tower (lit windows)
const T = { y0: 254, step: 104, h: 84 };
const T_ORDER = ["cto", "design", "cfo", "qa", "ai", "cmo", "fb", "res"];
function tower(picked: string | null) {
  const wins = T_ORDER.map((k, i) => {
    const h = H_(k), col = i % 2, row = Math.floor(i / 2);
    const x = col ? 200 : 30, y = T.y0 + row * T.step;
    return `<button class="win${h.working ? " lit" : ""}${picked === k ? " picked" : ""}" style="left:${x}px;top:${y}px">
      <span class="wt"><span class="disc" style="--f:${h.fill};width:38px;height:38px">${icon(h.icon, 32)}</span><b>${h.title}</b></span>
      <span class="wb"><span class="wf">${h.team.length ? faces(h, 28, -3) : `<em>On their own</em>`}</span>${h.working ? `<i class="sun"></i>` : ""}</span></button>`;
  }).join("");
  const slabs = [0, 1, 2, 3].map((r) => `<i class="slab" style="top:${T.y0 + r * T.step - 9}px"></i>`).join("");
  return `<div class="field">
   <i class="mast"></i><i class="mastlight"></i>
   <i class="roofglow"></i>
   <div class="onroof">${photo(66)}</div>
   <i class="roof"></i>
   <div class="facade"></div>
   ${slabs}
   <div class="pent"><span class="disc" style="--f:${COO.fill};width:42px;height:42px">${icon("flag", 32)}</span><div class="col"><b>COO</b><span>Maya Lin</span></div><i class="sun" style="margin-left:auto"></i></div>
   ${wins}<i class="base"></i></div>`;
}
const T_CSS = BASE_EXTRA + `
.roofglow{position:absolute;left:95px;top:90px;width:200px;height:120px;background:radial-gradient(closest-side,rgb(255 210 94 / .38),transparent)}
.onroof{position:absolute;left:162px;top:100px}
.roof{position:absolute;left:34px;top:168px;width:322px;height:14px;border-radius:7px;background:linear-gradient(180deg,#4a6ca4,#2d4d84);box-shadow:inset 0 1px 0 #fff4,0 6px 18px -4px #0008}
.mast{position:absolute;left:66px;top:128px;width:3px;height:42px;background:#6f8bbd}
.mastlight{position:absolute;left:62px;top:122px;width:11px;height:11px;border-radius:50%;background:#ffd25e;box-shadow:0 0 12px 4px rgb(255 210 94 / .6)}
.facade{position:absolute;left:18px;top:180px;width:354px;height:488px;border-radius:12px 12px 4px 4px;background:linear-gradient(180deg,#223c68,#192f55);box-shadow:inset 0 1px 0 #fff2,0 0 0 1px rgb(255 255 255 / .1),0 20px 40px -14px #000a}
.slab{position:absolute;left:18px;width:354px;height:3px;background:rgb(255 255 255 / .09)}
.pent{position:absolute;left:30px;top:190px;width:330px;height:54px;border-radius:18px 18px 6px 6px;display:flex;align-items:center;gap:12px;padding:0 16px 0 6px;color:#262320;
 background:linear-gradient(180deg,#fff3d0,#ffdc8c);box-shadow:inset 0 1px 0 #fff,0 0 30px 4px rgb(255 210 94 / .38)}
.pent b{font-size:17px;line-height:1.1}.pent span:not(.disc){font-size:13.5px;opacity:.75;line-height:1.1}
.win{box-sizing:border-box;position:absolute;width:160px;height:${T.h}px;border-radius:20px 20px 6px 6px;padding:9px 10px 8px;display:flex;flex-direction:column;justify-content:space-between;
 background:linear-gradient(180deg,#38598f,#2c4b7e);box-shadow:inset 0 1px 0 #fff3,0 0 0 1px rgb(255 255 255 / .1);color:var(--tx)}
.win .wt{display:flex;align-items:center;gap:9px}.win b{font-size:14px;line-height:1.15;font-weight:650}
.win .wb{display:flex;align-items:center;justify-content:space-between;min-height:30px}.win .wf{display:flex}.win em{font-style:normal;font-size:13px;color:#c8d3e4}
.win.lit{color:#262320;background:linear-gradient(180deg,#fff0c2,#ffd780);box-shadow:inset 0 1px 0 #fff,0 0 28px 3px rgb(255 210 94 / .4)}
.win.lit .mav{box-shadow:0 0 0 2px #fff0c2}
.win .mav{box-shadow:0 0 0 2px #2f4f84}
.sun{display:block;width:12px;height:12px;border-radius:50%;background:#ffb43c;box-shadow:0 0 0 3px rgb(255 180 60 / .25)}
.win:not(.lit) .mav{opacity:.92}
.win.picked{box-shadow:0 0 0 3px #fff,0 0 0 8px rgb(255 228 154 / .45),0 0 30px 6px rgb(255 210 94 / .5)}
.base{position:absolute;left:8px;top:664px;width:374px;height:10px;border-radius:5px;background:linear-gradient(180deg,#3b5c92,#243f6d);box-shadow:0 12px 24px -6px #000a}
`;
const teamB1 = (h: Head) => `<div class="rooms">${h.team.map((m) => `<div class="room${m.working ? " lit" : ""}">${av(m, h.fill, 38, false)}<div class="col"><b>${firstName(m)}</b><span>${m.job}</span></div></div>`).join("")}</div>`;
const T_CSS2 = `.rooms{display:grid;grid-template-columns:1fr 1fr;gap:10px}.room{display:flex;gap:10px;align-items:flex-start;padding:10px;min-height:76px;border-radius:18px 18px 6px 6px;background:linear-gradient(180deg,#38598f,#2c4b7e);box-shadow:inset 0 1px 0 #fff3}
.room b{font-size:16px;font-weight:650}.room span:not(.mav){font-size:13px;line-height:1.25;color:#d6dfee;margin-top:2px}
.room.lit{background:linear-gradient(180deg,#fff0c2,#ffd780);color:#262320;box-shadow:inset 0 1px 0 #fff,0 0 20px 2px rgb(255 210 94 / .3)}.room.lit span:not(.mav){color:#4a3d22}.room .mav{box-shadow:none}`;

// ============================================================ B2: the light string (lanterns + bulbs)
const G_L = ["cto", "qa", "ai", "res"], G_R = ["design", "cfo", "cmo", "fb"];
const sx = (y: number) => 195 + 11 * Math.sin((y - 250) / 34);
function garland(picked: string | null) {
  let cords = "", bulbs = "", tiles = "", path = "";
  for (let y = 250; y <= 700; y += 4) path += (y === 250 ? "M" : "L") + f1(sx(y)) + " " + y + " ";
  const place = (k: string, col: number, i: number) => {
    const h = H_(k), x = col ? 216 : 14, y = (col ? 326 : 276) + i * 100, my = y + 30;
    const ex = col ? x : x + 160;
    cords += `<line x1="${f1(sx(my))}" y1="${my}" x2="${ex}" y2="${my}" stroke="#ffe49a" stroke-opacity=".7" stroke-width="1.6"/><circle cx="${f1(sx(my))}" cy="${my}" r="3.5" fill="#ffe49a"/>`;
    h.team.forEach((m, j) => {
      const bx = x + 26 + j * 36, by = y + 60 + 26;
      cords += `<line x1="${bx}" y1="${y + 60}" x2="${bx}" y2="${by - 8}" stroke="#d8e4ff" stroke-opacity=".45" stroke-width="1"/>`;
      bulbs += `${m.working ? `<circle cx="${bx}" cy="${by}" r="17" fill="url(#bg-${h.key})"/>` : ""}<rect x="${bx - 2.5}" y="${by - 10}" width="5" height="4" fill="#8da0c4"/><circle cx="${bx}" cy="${by}" r="${m.working ? 7.5 : 6.5}" fill="${h.fill}" opacity="${m.working ? 1 : 0.8}"/><circle cx="${bx - 2}" cy="${by - 2}" r="1.8" fill="#fff" opacity=".85"/>`;
    });
    tiles += `<button class="lan${h.working ? " lit" : ""}${picked === k ? " picked" : ""}" style="left:${x}px;top:${y}px"><span class="disc" style="--f:${h.fill};width:38px;height:38px">${icon(h.icon, 32)}</span><b>${h.title}</b>${h.working ? `<i class="sun"></i>` : ""}</button>`;
  };
  G_L.forEach((k, i) => place(k, 0, i));
  G_R.forEach((k, i) => place(k, 1, i));
  const defs = HEADS.map((h) => `<radialGradient id="bg-${h.key}"><stop offset="0" stop-color="${h.fill}" stop-opacity=".7"/><stop offset="1" stop-color="${h.fill}" stop-opacity="0"/></radialGradient>`).join("");
  let beads = "";
  for (let y = 262; y <= 690; y += 26) beads += `<circle cx="${f1(sx(y))}" cy="${y}" r="2.6" fill="#fff4cc" opacity=".9"/>`;
  return `<div class="field"><svg class="dust" width="${W}" height="${H}"><defs>${defs}</defs>
   <line x1="195" y1="168" x2="195" y2="200" stroke="#ffe49a" stroke-width="2.2" stroke-opacity=".8"/>
   <path d="${path}" fill="none" stroke="#ffe49a" stroke-width="7" stroke-opacity=".12" stroke-linejoin="round"/><path d="${path}" fill="none" stroke="#ffe49a" stroke-width="1.8" stroke-opacity=".85" stroke-linejoin="round"/>
   ${beads}${cords}${bulbs}</svg>
   <i class="g-glow"></i><div class="g-you">${photo(64)}</div>
   <div class="g-coo"><span class="disc live" style="--f:${COO.fill};width:40px;height:40px">${icon("flag", 32)}</span><div class="col"><b>COO</b><span>Maya Lin</span></div></div>
   ${tiles}</div>`;
}
const G_CSS = BASE_EXTRA + `
.g-glow{position:absolute;left:105px;top:92px;width:180px;height:150px;background:radial-gradient(closest-side,rgb(255 210 94 / .3),transparent)}
.g-you{position:absolute;left:163px;top:102px}
.g-coo{position:absolute;left:100px;top:198px;width:190px;height:52px;border-radius:26px;display:flex;align-items:center;gap:12px;padding:0 0 0 6px;background:rgb(255 241 210 / .12);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1.5px rgb(255 214 120 / .75),0 0 24px rgb(255 210 94 / .25)}
.g-coo b{font-size:17px}.g-coo span:not(.disc){font-size:13.5px;color:var(--mu)}.g-coo .col{line-height:1.1}
.lan{box-sizing:border-box;position:absolute;width:160px;height:60px;border-radius:22px;padding:0 10px;display:flex;align-items:center;gap:9px;background:linear-gradient(180deg,rgb(255 255 255 / .14),rgb(255 255 255 / .06));box-shadow:inset 0 1px 0 #fff3,0 0 0 1px rgb(255 255 255 / .14);backdrop-filter:blur(6px)}
.lan b{font-size:14px;line-height:1.15;font-weight:650;flex:1}
.lan.lit{background:linear-gradient(180deg,rgb(255 226 150 / .32),rgb(255 200 90 / .14));box-shadow:inset 0 1px 0 #fff6,0 0 0 1.5px rgb(255 226 150 / .8),0 0 26px rgb(255 210 94 / .3)}
.lan .sun{position:absolute;right:9px;top:8px;width:10px;height:10px}.lan.lit b{padding-right:8px}
.lan.picked{box-shadow:0 0 0 3px #fff,0 0 0 8px rgb(255 228 154 / .45),0 0 30px 6px rgb(255 210 94 / .5)}
.sun{display:block;width:12px;height:12px;border-radius:50%;background:#ffd25e;box-shadow:0 0 0 3px rgb(255 210 94 / .25),0 0 10px 2px rgb(255 210 94 / .6)}
`;
const teamB2 = (h: Head) => `<div class="bgrid">${h.team.map((m) => `<div class="bcard"><i class="cord"></i><span class="bulb" style="--c:${h.fill}">${ini(m.name)}</span><div class="col"><b>${firstName(m)}</b><span>${m.job}</span></div></div>`).join("")}</div>`;
const G_CSS2 = `.bgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding-top:8px}.bcard{position:relative;display:flex;gap:10px;align-items:flex-start;padding:10px;min-height:76px;border-radius:18px;background:rgb(255 255 255 / .07);box-shadow:inset 0 1px 0 var(--edge)}
.cord{position:absolute;left:30px;top:-8px;width:1px;height:8px;background:rgb(216 228 255 / .5)}
.bulb{flex:none;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;color:#152643;background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--c) 50%,#fff),var(--c));box-shadow:0 0 0 3px rgb(255 255 255 / .08),0 0 18px 3px color-mix(in srgb,var(--c) 50%,transparent)}
.bcard b{font-size:16px;font-weight:650}.bcard span:not(.bulb){font-size:13px;line-height:1.25;color:var(--tx2);margin-top:2px}`;

// ============================================================ B3: cloud islands (pixel clouds, stars above)
const U = 5;
function cloudPx(w: number, h: number, body: string, shade: string, hi: string) {
  const cw = Math.round(w / U), ch = Math.round(h / U);
  const inside = (x: number, y: number) => {
    const px = x + 0.5, py = y + 0.5;
    const r = ch * 0.3;
    // rounded base
    const by0 = ch * 0.32;
    let ok = false;
    if (py >= by0 && py <= ch) {
      const cx = Math.min(Math.max(px, r), cw - r), cy = Math.min(py, ch - r);
      ok = Math.hypot(px - cx, Math.max(0, py - cy)) <= r + 0.01 && px >= 0 && px <= cw;
      if (py <= ch - r) ok = px >= 0 && px <= cw && (px >= 0.5 || py > by0 + 1);
    }
    const puff = (cx: number, cy: number, rr: number) => Math.hypot(px - cx, py - cy) <= rr;
    return ok || puff(cw * 0.25, ch * 0.38, ch * 0.27) || puff(cw * 0.5, ch * 0.3, ch * 0.33) || puff(cw * 0.76, ch * 0.4, ch * 0.25);
  };
  const g: boolean[][] = Array.from({ length: ch }, (_, y) => Array.from({ length: cw }, (_, x) => inside(x, y)));
  let s = "";
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    if (!g[y][x]) continue;
    const up = y === 0 || !g[y - 1][x], dn = y === ch - 1 || !g[y + 1][x] || y >= ch - 1 || !g[y + 1]?.[x];
    const low = y >= ch - 2 || (y + 2 < ch && !g[y + 2][x]);
    const c = up ? hi : low ? shade : body;
    s += `<rect x="${x * U}" y="${y * U}" width="${U}" height="${U}" fill="${c}"/>`;
  }
  return `<svg class="cloud" width="${cw * U}" height="${ch * U}" viewBox="0 0 ${cw * U} ${ch * U}" shape-rendering="crispEdges" aria-hidden="true">${s}</svg>`;
}
const CL = { body: "#eaf1ff", shade: "#bccbec", hi: "#ffffff" };
const CLW = { body: "#fff0cb", shade: "#f1cf84", hi: "#fffaf0" };
const I_L = ["cto", "qa", "ai", "res"], I_R = ["design", "cfo", "cmo", "fb"];
const OFF_L = [0, 0, 0, 0], OFF_R = [40, 40, 40, 40];
function islands(picked: string | null) {
  let out = "", st = "";
  const place = (k: string, col: number, i: number) => {
    const h = H_(k), x = col ? 208 : 12, y = 274 + (col ? OFF_R[i] : OFF_L[i]) + i * 102;
    const pal = h.working ? CLW : CL;
    h.team.forEach((m, j) => {
      const n = h.team.length, cx = x + 85 + (j - (n - 1) / 2) * 30, cy = y + 9 + (j % 2) * 4;
      st += starSvg(cx, cy, m.working ? 6 : 4.6, h.fill, !!m.working);
    });
    out += `<button class="isle${picked === k ? " picked" : ""}" style="left:${x}px;top:${y}px">${cloudPx(170, 75, pal.body, pal.shade, pal.hi)}
      <span class="itx"><span class="disc" style="--f:${h.fill};width:36px;height:36px">${icon(h.icon, 32)}</span><b>${h.title}</b></span>${h.working ? `<i class="sun"></i>` : ""}</button>`;
  };
  I_L.forEach((k, i) => place(k, 0, i));
  I_R.forEach((k, i) => place(k, 1, i));
  return `<div class="field"><svg class="dust" width="${W}" height="${H}"><defs><radialGradient id="sunb"><stop offset="0" stop-color="#ffd25e" stop-opacity=".4"/><stop offset="1" stop-color="#ffd25e" stop-opacity="0"/></radialGradient></defs>
   <circle cx="195" cy="140" r="90" fill="url(#sunb)"/>
   <line x1="195" y1="206" x2="195" y2="690" stroke="#ffe49a" stroke-opacity=".3" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/></svg>
   <div class="i-you">${photo(64)}</div><div class="i-cl">${cloudPx(130, 32, CLW.body, CLW.shade, CLW.hi).replace('class="cloud"', 'class="cloud" style="display:block"')}</div>
   <div class="i-coo">${cloudPx(210, 70, CLW.body, CLW.shade, CLW.hi)}<span class="itx" style="left:34px;gap:10px"><span class="disc live" style="--f:${COO.fill};width:36px;height:36px">${icon("flag", 32)}</span><span class="col"><b>COO</b><span class="cs">Maya Lin</span></span></span></div>
   ${out}<svg class="dust" style="z-index:3;pointer-events:none" width="${W}" height="${H}">${st}</svg></div>`;
}
function starSvg(x: number, y: number, r: number, fill: string, live: boolean) {
  const p = `M0 ${-r} Q${r * 0.16} ${-r * 0.16} ${r} 0 Q${r * 0.16} ${r * 0.16} 0 ${r} Q${-r * 0.16} ${r * 0.16} ${-r} 0 Q${-r * 0.16} ${-r * 0.16} 0 ${-r}Z`;
  return `<g transform="translate(${f1(x)} ${f1(y)})">${live ? `<circle r="${r * 2.4}" fill="${fill}" opacity=".25"/>` : ""}<path d="${p}" fill="${fill}"/><circle r="${r * 0.26}" fill="#fff"/></g>`;
}
const I_CSS = BASE_EXTRA + `
.i-you{position:absolute;left:163px;top:100px;z-index:2}.i-cl{position:absolute;left:130px;top:138px}
.i-coo{position:absolute;left:90px;top:190px;width:210px;height:70px}
.isle{position:absolute;width:170px;height:95px;display:block}.isle .cloud{top:20px!important}.isle .cloud,.i-coo .cloud{position:absolute;left:0;top:0;filter:drop-shadow(0 8px 10px rgb(10 20 50 / .45))}
.itx{position:absolute;left:12px;right:10px;top:20px;bottom:0;display:flex;align-items:center;gap:8px;color:#1f2f52;padding-bottom:4px}
.isle .itx{top:46px;bottom:auto;height:40px;padding-bottom:0}.itx b{font-size:14px;line-height:1.15;font-weight:700}.cs{font-size:13.5px;color:#4a5a80}.i-coo .itx{top:24px;bottom:auto;height:40px;left:34px}.i-coo b{font-size:17px}
.isle .sun{position:absolute;right:12px;top:30px;background:#ff9f2e;box-shadow:0 0 0 3px rgb(255 159 46 / .3)}
.isle .itx{padding-right:8px}
.isle.picked .cloud{filter:drop-shadow(0 0 3px #fff) drop-shadow(0 0 12px rgb(255 228 154 / .9))}
.sun{display:block;width:12px;height:12px;border-radius:50%}
`;
const teamB3 = (h: Head) => `<div class="cgrid">${h.team.map((m) => `<div class="cc">${cloudPx(170, 90, CL.body, CL.shade, CL.hi)}<span class="cct"><span class="cs2" style="--c:${h.fill}">${ini(m.name)}</span><span class="col"><b>${firstName(m)}</b><span>${m.job}</span></span></span></div>`).join("")}</div>`;
const I_CSS2 = `.cgrid{display:grid;grid-template-columns:170px 170px;gap:10px 14px}.cc{position:relative;width:170px;height:90px}.cc .cloud{position:absolute;left:0;top:0;filter:drop-shadow(0 6px 8px rgb(10 20 50 / .4))}
.cct{position:absolute;left:14px;right:10px;top:28px;display:flex;gap:8px;align-items:flex-start;color:#1f2f52}.cct b{font-size:15px;font-weight:700}.cct span:not(.cs2){font-size:12.5px;line-height:1.2;color:#3d4d73;display:block}
.cs2{flex:none;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;background:var(--c);color:#152643;box-shadow:0 0 0 2px #fff}
.cct .col{margin-top:-1px}`;

// ------------------------------------------------------------ files
const FADE2 = `<script>{const top=document.querySelector(".sheet").getBoundingClientRect().top;const el=document.querySelector(".field");const y=top-el.getBoundingClientRect().top;
const m="linear-gradient(180deg,#000 0,#000 "+(y-30)+"px,transparent "+(y-4)+"px)";el.style.maskImage=m;el.style.webkitMaskImage=m}</script>`;
const mk = (seedName: number, field: (p: string | null) => string, css: string, team: (h: Head) => string, tapped: boolean, shift = 0) =>
  page(`${sky(seedName)}${field(tapped ? "cto" : null)}${header}${tapped ? sheet(cto, team(cto)) + FADE2 : dock}`, css + (tapped && shift ? `.field{transform:translateY(-${shift}px)}.hd{display:none}` : ""));
const files: Record<string, string> = {
  "B1-page": mk(41, tower, T_CSS + T_CSS2, teamB1, false),
  "B1-tapped": mk(41, tower, T_CSS + T_CSS2, teamB1, true),
  "B2-page": mk(42, garland, G_CSS + G_CSS2, teamB2, false),
  "B2-tapped": mk(42, garland, G_CSS + G_CSS2, teamB2, true, 30),
  "B3-page": mk(43, islands, I_CSS + I_CSS2, teamB3, false),
  "B3-tapped": mk(43, islands, I_CSS + I_CSS2, teamB3, true, 30),
};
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
    const els = [...document.querySelectorAll(".field .win,.field .lan,.field .isle,.field .g-coo,.field .pent,.field .i-coo")].map((e) => ({ e, r: e.getBoundingClientRect() }));
    for (let i = 0; i < els.length; i++) {
      const a = els[i].r;
      if (a.left < 4 || a.right > innerWidth - 4) out.push("edge " + els[i].e.textContent?.trim().slice(0, 14));
      if (a.height < 44) out.push("small " + els[i].e.textContent?.trim().slice(0, 14));
      for (let j = i + 1; j < els.length; j++) { const b = els[j].r; if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`overlap ${els[i].e.textContent?.trim().slice(0, 12)} / ${els[j].e.textContent?.trim().slice(0, 12)}`); }
    }
    return out;
  });
  console.log(name, JSON.stringify(rep));
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  await ctx.close();
}
await browser.close();
