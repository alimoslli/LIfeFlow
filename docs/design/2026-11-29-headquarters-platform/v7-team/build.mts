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

// ============================================================ A: Orbit
const A_CX = 195, A_CY = 412, A_RX = 132, A_RY = 226;
const A_ORDER = ["design", "cto", "qa", "ai", "cmo", "fb", "res", "cfo"];
function orbit(picked: string | null) {
  let nodes = "", moons = "", labels = "", ringdots = "";
  A_ORDER.forEach((k, i) => {
    const h = H_(k), a = i * 45;
    const x = A_CX + A_RX * Math.sin(rad(a)), y = A_CY - A_RY * Math.cos(rad(a));
    // moons: outward and away from the title (below) and from the middle
    const outward = (Math.atan2(x - A_CX, -(y - A_CY)) * 180) / Math.PI;
    const inward = outward + 180;
    const norm = (d: number) => ((d % 360) + 360) % 360;
    const diff = (p: number, q: number) => Math.abs(((norm(p) - norm(q) + 540) % 360) - 180);
    const cand: number[] = [];
    for (let d = 0; d < 360; d += 30) if (diff(d, 180) > 52 && diff(d, inward) > 50) cand.push(d);
    cand.sort((p, q) => diff(p, outward) - diff(q, outward));
    const pick = cand.slice(0, h.team.length).sort((p, q) => p - q);
    // each moon sits on the faint ring round its head
    h.team.forEach((m, j) => {
      const ang = pick[j], r = 41;
      const mx = x + Math.sin(rad(ang)) * r, my = y - Math.cos(rad(ang)) * r;
      moons += `<circle cx="${f1(mx)}" cy="${f1(my)}" r="${m.working ? 14 : 0}" fill="url(#gl-${k})"/><circle cx="${f1(mx)}" cy="${f1(my)}" r="${m.working ? 5.5 : 4.6}" fill="${h.fill}" opacity="${m.working ? 1 : 0.8}"/><circle cx="${f1(mx - 1.3)}" cy="${f1(my - 1.3)}" r="1.4" fill="#fff" opacity=".7"/>`;
    });
    moons += `<circle cx="${f1(x)}" cy="${f1(y)}" r="41" fill="none" stroke="${h.fill}" stroke-opacity=".16" stroke-width="1" stroke-dasharray="1 5" stroke-linecap="round"/>`;
    nodes += `<button class="onode" style="left:${f1(x)}px;top:${f1(y)}px"><span class="disc${h.working ? " live" : ""}${picked === k ? " picked" : ""}" style="--f:${h.fill};width:52px;height:52px">${icon(h.icon, 32)}</span></button>`;
    labels += `<span class="lbl" style="left:${f1(x)}px;top:${f1(y + 33)}px">${h.title}</span>`;
  });
  for (let i = 0; i < 64; i++) { const t = (i / 64) * 2 * Math.PI; ringdots += `<circle cx="${f1(A_CX + A_RX * Math.sin(t))}" cy="${f1(A_CY - A_RY * Math.cos(t))}" r="1" fill="#ffe4a0" opacity=".28"/>`; }
  const defs = HEADS.map((h) => `<radialGradient id="gl-${h.key}"><stop offset="0" stop-color="${h.fill}" stop-opacity=".7"/><stop offset="1" stop-color="${h.fill}" stop-opacity="0"/></radialGradient>`).join("");
  return `<div class="field"><svg class="dust" width="${W}" height="${H}"><defs>${defs}<radialGradient id="sun"><stop offset="0" stop-color="#ffd25e" stop-opacity=".42"/><stop offset=".6" stop-color="#ffd25e" stop-opacity=".12"/><stop offset="1" stop-color="#ffd25e" stop-opacity="0"/></radialGradient></defs>
  <circle cx="${A_CX}" cy="${A_CY}" r="120" fill="url(#sun)"/>${ringdots}${moons}</svg>
  <div class="pair" style="left:${A_CX}px;top:${A_CY}px"><div class="col ctr" style="gap:6px">${youImg(74)}<span class="who">You</span></div>
  <i class="bond"></i><div class="col ctr" style="gap:6px"><span class="disc live" style="--f:${COO.fill};width:54px;height:54px">${icon("flag", 32)}</span><span class="who">COO</span></div></div>
  ${nodes}${labels}</div>`;
}
const A_CSS = `.dust{position:absolute;left:0;top:0}.field{position:absolute;inset:0}
.onode{position:absolute;transform:translate(-50%,-50%);display:block;width:56px;height:56px;display:flex;align-items:center;justify-content:center}
.pair{position:absolute;transform:translate(-50%,-50%);display:flex;align-items:center;gap:0;margin-top:10px}
.pair .ctr{align-items:center}.bond{display:block;width:34px;height:4px;border-radius:2px;background:#ffe8a8;box-shadow:0 0 14px 3px rgb(255 210 94 / .45);margin-top:-22px}
.who{font-size:13px;font-weight:650;color:var(--tx);letter-spacing:.03em}`;
const mTeamA = (h: Head) => `<div class="agrid">${h.team.map((m) => `<div class="atile">${av(m, h.fill, 40, m.working)}<div class="col"><b>${m.name.split(" ")[0]}</b><span>${m.job}</span></div></div>`).join("")}</div>`;
const A_CSS2 = `.agrid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.atile{display:flex;gap:10px;align-items:flex-start;padding:10px;border-radius:18px;background:rgb(255 255 255 / .07);box-shadow:inset 0 1px 0 var(--edge);min-height:72px}
.atile b{font-size:16px;font-weight:650}.atile span:not(.mav){font-size:13.5px;color:var(--tx2);line-height:1.25;margin-top:2px}`;

// ============================================================ B: Tree
const B_ORDER = ["design", "cto", "cfo", "qa", "ai", "cmo", "fb", "res"];
const B_TOP = 270, B_TILE = 96, B_GAP = 12;
function tile(h: Head, picked: boolean, i: number) {
  const col = i % 2, row = Math.floor(i / 2);
  const x = col === 0 ? 16 : 16 + 174 + 14, y = B_TOP + row * (B_TILE + B_GAP);
  const faces = h.team.slice(0, 4).map((m) => av(m, h.fill, 26, m.working)).join("");
  return `<button class="tile${picked ? " picked" : ""}" style="left:${x}px;top:${y}px;--f:${h.fill}">
   <span class="tr"><span class="disc" style="--f:${h.fill};width:42px;height:42px">${icon(h.icon, 32)}</span><b>${h.title}</b></span>
   <span class="bt"><span class="faces">${faces || `<em>On their own</em>`}</span>${h.working ? `<i class="livedot sm"></i>` : ""}</span></button>`;
}
function tree(picked: string | null) {
  const rows = 4, bottom = B_TOP + rows * B_TILE + (rows - 1) * B_GAP;
  const spine = `<svg class="dust" width="${W}" height="${H}"><g stroke="#ffe49a" stroke-opacity=".55" stroke-width="2" stroke-linecap="round" fill="none">
   <line x1="195" y1="178" x2="195" y2="200"/><line x1="195" y1="252" x2="195" y2="${B_TOP + 3 * (B_TILE + B_GAP) + B_TILE / 2}"/>
   ${[0, 1, 2, 3].map((r) => { const y = B_TOP + r * (B_TILE + B_GAP) + B_TILE / 2; return `<line x1="180" y1="${y}" x2="195" y2="${y}"/><line x1="195" y1="${y}" x2="210" y2="${y}"/>`; }).join("")}</g></svg>`;
  return `<div class="field">${spine}
  <div class="top row" style="top:108px"><div class="row" style="gap:14px">${youImg(66)}<div class="col"><b class="nm">You</b><span class="sub">Owner</span></div></div></div>
  <div class="coo row"><span class="disc live" style="--f:${COO.fill};width:46px;height:46px">${icon("flag", 32)}</span><div class="col"><b class="nm">COO</b><span class="sub">Maya Lin</span></div><i class="livedot" style="margin-left:auto"></i></div>
  ${B_ORDER.map((k, i) => tile(H_(k), picked === k, i)).join("")}</div>`;
}
const B_CSS = `.field{position:absolute;inset:0}.dust{position:absolute;left:0;top:0}
.top{position:absolute;left:0;right:0;justify-content:center}.nm{font-size:18px;font-weight:700}.sub{font-size:14px;color:var(--mu)}
.top .col{margin-top:0}
.coo{position:absolute;left:96px;right:96px;top:200px;height:52px;gap:12px;padding:0 14px 0 4px;border-radius:26px;background:rgb(255 241 210 / .1);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1.5px rgb(255 214 120 / .7)}
.tile{box-sizing:border-box;position:absolute;width:174px;height:${B_TILE}px;border-radius:22px;padding:11px 12px;display:flex;flex-direction:column;justify-content:space-between;background:rgb(255 255 255 / .075);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(255 255 255 / .1);backdrop-filter:blur(6px)}
.tile .tr{display:flex;align-items:center;gap:10px}.tile b{font-size:14px;line-height:1.18;font-weight:650}
.tile .bt{display:flex;align-items:center;justify-content:space-between;min-height:30px}
.faces{display:flex}.faces .mav{margin-right:-2px;gap:0;box-shadow:0 0 0 2px #223a64}.faces .mav.on{box-shadow:0 0 0 2px #ffd25e}.faces em{font-style:normal;font-size:13px;color:var(--mu)}
.tile.picked{background:rgb(255 255 255 / .15);box-shadow:inset 0 1px 0 #fff3,0 0 0 2.5px #ffe49a,0 0 24px 2px rgb(255 210 94 / .35)}`;
const mTeamB = (h: Head) => `<div class="hrow">${h.team.map((m) => `<div class="hcard">${av(m, h.fill, 52, m.working)}<b>${m.name.split(" ")[0]}</b><span>${m.job}</span></div>`).join("")}</div>`;
const B_CSS2 = `.hrow{display:flex;gap:10px;margin:0 -18px;padding:0 18px;overflow:hidden}.hcard{flex:none;width:128px;min-height:132px;border-radius:20px;padding:12px;display:flex;flex-direction:column;gap:6px;background:rgb(255 255 255 / .07);box-shadow:inset 0 1px 0 var(--edge)}
.hcard b{font-size:16px;margin-top:4px}.hcard span:not(.mav){font-size:13.5px;line-height:1.25;color:var(--tx2)}`;

// ============================================================ C: Constellation
type CS = { x: number; y: number; side: "b" | "t" | "l" | "r"; team: [number, number][] };
const C_POS: Record<string, CS> = {
  cfo: { x: 60, y: 316, side: "b", team: [[-24, -30]] },
  design: { x: 112, y: 206, side: "t", team: [[-34, 2], [-24, 30]] },
  cto: { x: 232, y: 170, side: "r", team: [[-12, -34], [-40, -22], [-38, 18], [4, 34]] },
  qa: { x: 330, y: 276, side: "l", team: [[24, -26], [30, 12], [8, 38]] },
  ai: { x: 318, y: 446, side: "b", team: [[26, -26], [34, 8], [-22, -36]] },
  cmo: { x: 292, y: 590, side: "b", team: [[30, -22], [42, 8], [-30, -22], [-42, 6]] },
  fb: { x: 168, y: 640, side: "b", team: [[-34, 12]] },
  res: { x: 62, y: 524, side: "b", team: [] },
};
const C_CHAIN = ["cfo", "design", "cto", "qa", "ai", "cmo", "fb", "res"];
const C_PAIR = { x: 168, y: 420 };
function star(x: number, y: number, r: number, fill: string, live: boolean, bright = true) {
  const p = `M0 ${-r} Q${r * 0.16} ${-r * 0.16} ${r} 0 Q${r * 0.16} ${r * 0.16} 0 ${r} Q${-r * 0.16} ${r * 0.16} ${-r} 0 Q${-r * 0.16} ${-r * 0.16} 0 ${-r}Z`;
  return `<g transform="translate(${f1(x)} ${f1(y)})">${live ? `<circle r="${r * 2.3}" fill="url(#cg-${fill.slice(1)})"/>` : ""}<circle r="${r * 1.25}" fill="url(#cg-${fill.slice(1)})" opacity="${bright ? 0.75 : 0.3}"/><path d="${p}" fill="${fill}" opacity="${bright ? 1 : 0.8}"/><circle r="${r * 0.28}" fill="#fff"/></g>`;
}
function constel(picked: string | null) {
  const defs = HEADS.map((h) => `<radialGradient id="cg-${h.fill.slice(1)}"><stop offset="0" stop-color="${h.fill}" stop-opacity=".6"/><stop offset="1" stop-color="${h.fill}" stop-opacity="0"/></radialGradient>`).join("");
  let lines = "", stars = "", labels = "", hits = "";
  C_CHAIN.forEach((k, i) => {
    if (i === 0) return;
    const a = C_POS[C_CHAIN[i - 1]], b = C_POS[k];
    lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#d8e4ff" stroke-opacity=".34" stroke-width="1.1"/>`;
  });
  // faint threads from the two of you to each head
  for (const k of C_CHAIN) { const p = C_POS[k]; lines += `<line x1="${C_PAIR.x + 30}" y1="${C_PAIR.y}" x2="${p.x}" y2="${p.y}" stroke="#ffe49a" stroke-opacity=".07" stroke-width="1"/>`; }
  for (const h of HEADS) {
    const p = C_POS[h.key];
    h.team.forEach((m, j) => {
      const [dx, dy] = p.team[j];
      lines += `<line x1="${p.x}" y1="${p.y}" x2="${p.x + dx}" y2="${p.y + dy}" stroke="${h.fill}" stroke-opacity=".38" stroke-width=".9"/>`;
      stars += star(p.x + dx, p.y + dy, m.working ? 5 : 3.6, h.fill, !!m.working, false);
    });
  }
  for (const h of HEADS) {
    const p = C_POS[h.key];
    stars += star(p.x, p.y, picked === h.key ? 15 : 12, h.fill, !!h.working || picked === h.key);
    let st = "";
    if (p.side === "b") st = `left:${p.x}px;top:${p.y + 21}px`;
    else if (p.side === "t") st = `left:${p.x}px;top:${p.y - 50}px`;
    else if (p.side === "r") st = `left:${p.x + 22}px;top:${p.y - 9}px;transform:none;text-align:left;width:86px`;
    else st = `left:${p.x - 22 - 86}px;top:${p.y - 9}px;transform:none;text-align:right;width:86px`;
    labels += `<span class="lbl ${picked === h.key ? "pk" : ""}" style="${st}">${h.title}</span>`;
  }
  return `<div class="field"><svg class="dust" width="${W}" height="${H}"><defs>${defs}<radialGradient id="sun"><stop offset="0" stop-color="#ffd25e" stop-opacity=".4"/><stop offset=".6" stop-color="#ffd25e" stop-opacity=".1"/><stop offset="1" stop-color="#ffd25e" stop-opacity="0"/></radialGradient></defs>
  <circle cx="${C_PAIR.x + 14}" cy="${C_PAIR.y}" r="115" fill="url(#sun)"/>${lines}${stars}</svg>
  <div class="pair" style="left:${C_PAIR.x + 14}px;top:${C_PAIR.y}px"><div class="col ctr" style="gap:6px">${youImg(70)}<span class="who">You</span></div><i class="bond"></i>
  <div class="col ctr" style="gap:6px"><span class="disc live" style="--f:${COO.fill};width:52px;height:52px">${icon("flag", 32)}</span><span class="who">COO</span></div></div>
  ${labels}</div>`;
}
const C_CSS = A_CSS + `.lbl{width:92px}.lbl.pk{color:#fff;font-weight:700}`;
const mTeamC2 = (h: Head) => `<div class="thread"><i class="tl"></i>${h.team.map((m) => `<div class="tm"><span class="sd"><svg width="26" height="26" viewBox="-13 -13 26 26"><defs><radialGradient id="q${ini(m.name)}"><stop offset="0" stop-color="${h.fill}" stop-opacity=".6"/><stop offset="1" stop-color="${h.fill}" stop-opacity="0"/></radialGradient></defs><circle r="${m.working ? 12 : 8}" fill="url(#q${ini(m.name)})"/><path d="M0 -7Q1 -1 7 0Q1 1 0 7Q-1 1 -7 0Q-1 -1 0 -7Z" fill="${h.fill}"/><circle r="1.6" fill="#fff"/></svg></span><div class="col"><span class="row" style="gap:10px"><b>${m.name}</b>${m.working ? `<span class="tnow"><i class="livedot sm"></i>Working now</span>` : ""}</span><span class="jb">${m.job}</span></div></div>`).join("")}</div>`;
const C_CSS2 = `.thread{position:relative;display:flex;flex-direction:column;gap:6px}.tl{position:absolute;left:12px;top:22px;bottom:22px;width:1px;background:rgb(216 228 255 / .3)}
.tm{display:flex;align-items:center;gap:14px;min-height:52px}.tm b{font-size:17px;font-weight:650}.jb{font-size:15px;color:var(--tx2);line-height:1.25}.sd{flex:none;width:26px;height:26px}`;

// ------------------------------------------------------------ files
const cto = H_("cto");
const A_ALL = A_CSS + A_CSS2, B_ALL = B_CSS + B_CSS2, C_ALL = C_CSS + C_CSS2;
const files: Record<string, string> = {
  "A-page": page(`<div class="sky"></div>${orbit(null)}${header}${dock}`, A_ALL),
  "A-tapped": page(`<div class="sky"></div>${orbit("cto")}${header}${dock}${sheet(cto, mTeamA(cto))}${FADE}`, A_ALL),
  "B-page": page(`<div class="sky"></div>${dust(5, 120, () => false)}${tree(null)}${header}${dock}`, B_ALL),
  "B-tapped": page(`<div class="sky"></div>${dust(5, 120, () => false)}${tree("cto")}${header}${dock}${sheet(cto, mTeamB(cto))}${FADE}`, B_ALL),
  "C-page": page(`<div class="sky"></div>${constel(null)}${header}${dock}`, C_ALL),
  "C-tapped": page(`<div class="sky"></div>${constel("cto")}${header}${dock}${sheet(cto, mTeamC2(cto))}${FADE}`, C_ALL),
};
// star dust for A and C (added into the svg layer behind)
for (const k of ["A-page", "A-tapped", "C-page", "C-tapped"]) files[k] = files[k].replace('<div class="field">', `${dust(k[0] === "A" ? 11 : 23, 140, (x, y) => x < 20 || x > 370)}<div class="field">`);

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
    const els = [...document.querySelectorAll(".field .disc,.field .lbl,.field .tile,.field .youimg")].map((e) => ({ e, r: e.getBoundingClientRect() }));
    for (let i = 0; i < els.length; i++) {
      const a = els[i].r;
      if (a.left < 4 || a.right > innerWidth - 4) out.push("edge " + (els[i].e.textContent || els[i].e.className));
      for (let j = i + 1; j < els.length; j++) {
        const b = els[j].r;
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`overlap ${els[i].e.textContent || els[i].e.className} / ${els[j].e.textContent || els[j].e.className}`);
      }
    }
    return out;
  });
  console.log(name, JSON.stringify(rep));
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  await ctx.close();
}
await browser.close();
