// HQ v9: the cloud sky IS the headquarters. Run from repo root:
//   npx tsx docs/design/2026-11-29-headquarters-platform/v9-cloud-hq/build.mts
// Pictures only: HTML/CSS, the app's pixel art, the v8 portraits. All names and lines are made up.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { icon } from "../v7-team/lib.mts";

const OUT = dirname(fileURLToPath(import.meta.url));
const FONTS = "../fonts", V8 = "../v8-people", YOU = "../v5/people/ceo-you-avatar.webp";
const W = 390, H = 844;

type Member = { name: string; job: string; now: string; working?: boolean };
type Head = { key: string; file: string; title: string; name: string; fill: string; job: string; working?: boolean; now: string; last: string; team: Member[]; pron: string };
const HEADS: Head[] = [
  { key: "coo", file: "coo", title: "COO", name: "Maya Lin", fill: "#fff1d2", pron: "Her", job: "Runs the team and brings you what needs you.", working: true, now: "", last: "", team: [] },
  { key: "cfo", file: "cfo", title: "CFO", name: "Victor Hale", fill: "#f5968a", pron: "His", job: "Watches the money and the spend limits.", now: "", last: "checked this week's spend.", team: [{ name: "Ruth Kim", job: "Checks prices and spending", now: "" }] },
  { key: "design", file: "design", title: "Chief Design Officer", name: "Owen Park", fill: "#ffdb6a", pron: "His", job: "Decides what the app does and how it looks.", now: "", last: "sent the new Today screen.", team: [{ name: "Nina Brooks", job: "Draws the screens", now: "" }, { name: "Ethan Ross", job: "Watches how students use it", now: "" }] },
  { key: "cto", file: "cto", title: "CTO", name: "Priya Shah", fill: "#bba6f6", pron: "Her", job: "Builds the app and keeps it working.", working: true,
    now: "Fixing the sign-in bug, about an hour left.", last: "shipped the sync fix.",
    team: [{ name: "Sam Ortiz", job: "Checks every code change", now: "Checking the sign-in fix, about 20 minutes left.", working: true }, { name: "Leo Chen", job: "Keeps the app up and fast", now: "Watching the chat speed.", working: true }, { name: "Ava Kim", job: "Keeps the data correct", now: "" }, { name: "Ben Carter", job: "Puts updates live", now: "" }] },
  { key: "qa", file: "quality", title: "Quality & Security", name: "Grace Moreno", fill: "#ffc58e", pron: "Her", job: "Tests everything and keeps data safe.", now: "", last: "tested the new sign-up.", team: [{ name: "Tara Nguyen", job: "Tests every screen", now: "" }, { name: "Daniel Ross", job: "Keeps accounts safe", now: "" }, { name: "Hannah Wolfe", job: "Tracks the legal rules", now: "" }] },
  { key: "ai", file: "ai", title: "Chief AI Officer", name: "Kenji Mori", fill: "#82a4f4", pron: "His", job: "Trains our own AI and checks its answers.", working: true, now: "Training, about 4 hours left.", last: "",
    team: [{ name: "Sofia Alvarez", job: "Writes tests for the skyling", now: "" }, { name: "Ezra Lane", job: "Checks its answers", now: "", working: true }, { name: "Mina Patel", job: "Scores the answers", now: "" }] },
  { key: "fb", file: "feedback", title: "Customer Feedback", name: "Rosa Delgado", fill: "#ffb0c6", pron: "Her", job: "Turns what users say into fixes.", now: "", last: "sorted this week's reports.", team: [{ name: "Noah Price", job: "Answers people's reports", now: "" }] },
  { key: "cmo", file: "cmo", title: "CMO", name: "Chloe Dubois", fill: "#e284d9", pron: "Her", job: "Makes the videos and gets people to find us.", working: true, now: "Cutting the slow start of the video.", last: "",
    team: [{ name: "Marcus Hill", job: "Makes the videos", now: "", working: true }, { name: "Zoe Adams", job: "Talks with followers", now: "" }, { name: "Jade Morgan", job: "Works with schools", now: "" }, { name: "Liam Foster", job: "Sees what brings people in", now: "" }] },
  { key: "res", file: "research", title: "Head of Research", name: "Aaron Blake", fill: "#74d6fb", pron: "His", job: "Finds out what students need next.", now: "", last: "read the new student survey.", team: [] },
];
const H_ = (k: string) => HEADS.find((h) => h.key === k)!;
const first = (n: string) => n.split(" ")[0];
const f1 = (n: number) => n.toFixed(1);
const portrait = (h: Head) => `${V8}/${h.file}.webp`;
function rng(seed: number) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296; }
function dust(seed: number, n: number) {
  const r = rng(seed); let s = "";
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = 96 + r() * 650, big = r() > 0.92, o = 0.14 + r() * 0.3;
    s += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${big ? 2.5 : 1.5}" height="${big ? 2.5 : 1.5}" fill="#fff" opacity="${o.toFixed(2)}"/>`;
  }
  return `<svg class="dust" width="${W}" height="${H}" aria-hidden="true">${s}</svg>`;
}

// ---- pixel pieces drawn here: a moon and a "z z" (the app's own art has no moon icon at this size)
function pix(rows: string[], px: number, color: string, extra = "") {
  let d = "";
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === "#") d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${color}"/>`; else if (c === "o") d += `<rect x="${x}" y="${y}" width="1" height="1" fill="#fff6d6"/>`; }));
  return `<svg class="px" ${extra} width="${rows[0].length * px}" height="${rows.length * px}" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${d}</svg>`;
}
const MOON = ["..###..", ".##oo..", "##oo...", "##oo...", "##ooo..", ".##oooo", "..######"].map((r) => r.replace(/#/g, "#"));
const moon = (px: number) => pix(["..oooo..", ".ooo....", "ooo.....", "ooo.....", "ooo.....", "ooo.....", ".ooo..oo", "..oooo.."], px, "#fff6d6").replace(/fill="#fff6d6"/g, 'fill="#ffe9a8"');
const Z = (px: number) => pix(["####", "..#.", ".#..", "####"], px, "#cfd9ee");

// ---- pixel cloud (same builder as the picked B3 page)
const U = 5;
function cloudPx(w: number, h: number, body: string, shade: string, hi: string) {
  const cw = Math.round(w / U), ch = Math.round(h / U);
  const inside = (x: number, y: number) => {
    const px = x + 0.5, py = y + 0.5, r = ch * 0.3, by0 = ch * 0.32;
    let ok = false;
    if (py >= by0 && py <= ch) {
      const cx = Math.min(Math.max(px, r), cw - r), cy = Math.min(py, ch - r);
      ok = Math.hypot(px - cx, Math.max(0, py - cy)) <= r + 0.01 && px >= 0 && px <= cw;
      if (py <= ch - r) ok = px >= 0 && px <= cw && (px >= 0.5 || py > by0 + 1);
    }
    const puff = (cx: number, cy: number, rr: number) => Math.hypot(px - cx, py - cy) <= rr;
    return ok || puff(cw * 0.25, ch * 0.38, ch * 0.27) || puff(cw * 0.5, ch * 0.3, ch * 0.33) || puff(cw * 0.76, ch * 0.4, ch * 0.25);
  };
  const g = Array.from({ length: ch }, (_, y) => Array.from({ length: cw }, (_, x) => inside(x, y)));
  let s = "";
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    if (!g[y][x]) continue;
    const up = y === 0 || !g[y - 1][x];
    const low = y >= ch - 2 || (y + 2 < ch && !g[y + 2][x]);
    s += `<rect x="${x * U}" y="${y * U}" width="${U}" height="${U}" fill="${up ? hi : low ? shade : body}"/>`;
  }
  return `<svg class="cloud" width="${cw * U}" height="${ch * U}" viewBox="0 0 ${cw * U} ${ch * U}" shape-rendering="crispEdges" aria-hidden="true">${s}</svg>`;
}
const WARM = { body: "#fff0cb", shade: "#f1cf84", hi: "#fffaf0" };
const DIM = { body: "#b3c1de", shade: "#8e9ec6", hi: "#cbd6ec" };
const starSvg = (x: number, y: number, r: number, fill: string, live: boolean) => {
  const p = `M0 ${-r} Q${r * 0.16} ${-r * 0.16} ${r} 0 Q${r * 0.16} ${r * 0.16} 0 ${r} Q${-r * 0.16} ${r * 0.16} ${-r} 0 Q${-r * 0.16} ${-r * 0.16} 0 ${-r}Z`;
  return `<g transform="translate(${f1(x)} ${f1(y)})">${live ? `<circle r="${r * 2.4}" fill="${fill}" opacity=".25"/>` : ""}<path d="${p}" fill="${fill}" ${live ? "" : 'opacity=".8"'}/><circle r="${r * 0.26}" fill="#fff"/></g>`;
};

// ---- shared chrome
const status = `<div class="status" aria-hidden="true"><span>9:41</span><span style="display:flex;gap:6px;align-items:center">
 <svg width="18" height="12" viewBox="0 0 18 12"><g fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2.5" width="3" height="9.5" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></g></svg>
 <svg width="26" height="13" viewBox="0 0 26 13"><rect x=".5" y=".5" width="22" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".5"/><rect x="2.5" y="2.5" width="15" height="8" rx="2" fill="currentColor"/><rect x="24" y="4.5" width="1.6" height="4" rx=".8" fill="currentColor" opacity=".5"/></svg></span></div>`;
const PLACES: [string, string, string?][] = [["home", "Home"], ["chat", "Room", "4"], ["team", "Team"], ["shift", "Work"], ["more", "More"]];
const dock = `<nav class="dock">${PLACES.map(([ic, n, d]) => `<a class="${n === "Team" ? "on" : ""}">${icon(ic, 32)}${n}${d ? `<span class="dot">${d}</span>` : ""}</a>`).join("")}</nav>`;

const CSS = `
@font-face{font-family:Fraunces;src:url(${FONTS}/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(${FONTS}/geist-latin.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0;padding:0}
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a9b6ca;--edge:rgb(255 255 255 / .14)}
html,body{height:100%}
body{width:${W}px;height:${H}px;font-family:Geist,system-ui,sans-serif;color:var(--tx);-webkit-font-smoothing:antialiased;letter-spacing:.01em;background:#152643;position:relative;overflow:hidden}
button{all:unset;display:block;cursor:pointer}
.px{display:block;flex:none;image-rendering:pixelated}
.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.row{display:flex;align-items:center}.col{display:flex;flex-direction:column}
.sky{position:absolute;inset:0;background:radial-gradient(ellipse 280px 340px at 195px 400px,rgb(46 78 134 / .85),rgb(46 78 134 / 0)),linear-gradient(180deg,#152643 0%,#1a3060 42%,#1c3361 68%,#16294b 100%)}
.dust{position:absolute;left:0;top:0}
.status{position:absolute;left:0;right:0;top:0;height:54px;padding:18px 34px 0 46px;display:flex;justify-content:space-between;font:600 17px Geist;z-index:20}
.hd{position:absolute;left:22px;right:22px;top:64px;display:flex;align-items:baseline;justify-content:space-between;z-index:3}
.hd h1{font-size:28px}.sample{font-size:12px;opacity:.55;font-weight:500}
.round{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center}
.yellow{color:#262320;background:linear-gradient(180deg,#ffe49a,#f7b545);box-shadow:inset 0 1px 0 #fffb,0 10px 26px -8px rgb(247 181 69 / .75)}
.dock{position:absolute;left:12px;right:12px;bottom:34px;height:72px;border-radius:28px;display:grid;grid-template-columns:repeat(5,1fr);align-items:center;padding:0 6px;background:rgb(15 26 46 / .96);box-shadow:inset 0 1px 0 rgb(255 255 255 / .08),0 0 0 1px rgb(255 255 255 / .08);z-index:6}
.dock a{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 0 7px;border-radius:20px;font-size:13px;font-weight:600;color:var(--mu)}
.dock a.on{color:var(--tx);background:#233f68}
.dot{position:absolute;top:2px;left:calc(50% + 8px);min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:#f08a78;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #0f1a2e}
.livedot{display:block;width:10px;height:10px;border-radius:50%;background:#ffd25e;box-shadow:0 0 0 3px rgb(255 210 94 / .22),0 0 10px 2px rgb(255 210 94 / .55)}
.cloud{position:absolute;left:0;top:0;filter:drop-shadow(0 8px 10px rgb(10 20 50 / .45))}
/* a face in a window */
.win{position:relative;flex:none;border-radius:50%;overflow:hidden;background:#233f68;box-shadow:0 0 0 3px var(--ring),0 0 0 5px rgb(255 255 255 / .35)}
.win img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 20%;transform:scale(1.22);transform-origin:50% 30%}
.win.lit{--ring:#ffd25e;box-shadow:0 0 0 3px #ffd25e,0 0 0 5px rgb(255 255 255 / .5),0 0 16px 3px rgb(255 210 94 / .55)}
.win.dim{--ring:#7f90b6}.win.dim img{filter:saturate(.55) brightness(.62)}
.starwin{border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;background:radial-gradient(circle at 34% 28%,color-mix(in srgb,var(--f) 55%,#fff),var(--f) 70%);box-shadow:0 0 0 3px #fff8}
.starwin.dim{filter:saturate(.5) brightness(.8)}
`;
const page = (body: string, extra = "", cls = "") => `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}${extra}</style></head><body class="${cls}">${body}${status}</body></html>`;

// ============================================================ 1. the sky
const I_L = ["cto", "qa", "ai", "res"], I_R = ["design", "cfo", "cmo", "fb"];
function isle(h: Head, x: number, y: number) {
  const on = !!h.working, pal = on ? WARM : DIM;
  let st = "";
  h.team.forEach((m, j) => {
    const n = h.team.length, cx = x + 85 + (j - (n - 1) / 2) * 30, cy = y + 9 + (j % 2) * 4;
    st += starSvg(cx, cy, on && m.working ? 6 : 4.6, h.fill, on && !!m.working);
  });
  const badge = on ? `<i class="sundot"></i>` : `<span class="zz">${moon(2)}<span class="zs">${Z(2)}${Z(3)}</span></span>`;
  const html = `<button class="isle" style="left:${x}px;top:${y}px">${on ? `<i class="glow"></i>` : ""}${cloudPx(170, 75, pal.body, pal.shade, pal.hi)}
    <span class="itx"><span class="win ${on ? "lit" : "dim"}" style="width:46px;height:46px"><img src="${portrait(h)}" alt=""></span><b>${h.title}</b></span>${badge}</button>`;
  return { html, st };
}
function sky() {
  let out = "", st = "";
  const put = (k: string, col: number, i: number) => {
    const x = col ? 208 : 12, y = 274 + (col ? 40 : 0) + i * 102;
    const r = isle(H_(k), x, y); out += r.html; st += r.st;
  };
  I_L.forEach((k, i) => put(k, 0, i)); I_R.forEach((k, i) => put(k, 1, i));
  const coo = H_("coo");
  return `<div class="sky"></div>${dust(43, 120)}<div class="field">
   <svg class="dust" width="${W}" height="${H}"><defs><radialGradient id="sunb"><stop offset="0" stop-color="#ffd25e" stop-opacity=".4"/><stop offset="1" stop-color="#ffd25e" stop-opacity="0"/></radialGradient></defs>
   <circle cx="195" cy="140" r="90" fill="url(#sunb)"/><line x1="195" y1="206" x2="195" y2="690" stroke="#ffe49a" stroke-opacity=".3" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/></svg>
   <div class="i-you"><img class="youimg" src="${YOU}" width="64" height="64" alt="You"></div>
   <div class="i-cl">${cloudPx(130, 32, WARM.body, WARM.shade, WARM.hi)}</div>
   <button class="i-coo"><i class="glow" style="left:20px;right:20px;top:0;bottom:0"></i>${cloudPx(210, 70, WARM.body, WARM.shade, WARM.hi)}<span class="itx" style="left:34px;top:24px;gap:12px"><span class="win lit" style="width:46px;height:46px"><img src="${portrait(coo)}" alt=""></span><b style="font-size:17px">COO</b></span><i class="sundot" style="right:26px;top:16px"></i></button>
   ${out}<svg class="dust" style="z-index:3;pointer-events:none" width="${W}" height="${H}">${st}</svg></div>
   <header class="hd"><h1 class="serif">Your team</h1><span class="sample">Sample data</span></header>${dock}`;
}
const SKY_CSS = `.field{position:absolute;inset:0}
.youimg{display:block;border-radius:50%;object-fit:cover;box-shadow:0 0 0 3px #f7b955,0 0 0 6px rgb(247 185 85 / .2),0 0 26px 4px rgb(255 200 90 / .35),0 14px 30px -10px #000c}
.i-you{position:absolute;left:163px;top:100px;z-index:2}.i-cl{position:absolute;left:130px;top:138px}.i-cl .cloud{position:static;display:block}
.i-coo{position:absolute;left:90px;top:190px;width:210px;height:70px}
.isle{position:absolute;width:170px;height:95px}.isle .cloud{top:20px}
.glow{position:absolute;left:-14px;right:-14px;top:14px;bottom:-10px;border-radius:50%;background:radial-gradient(closest-side,rgb(255 214 120 / .42),rgb(255 214 120 / 0));pointer-events:none}
.itx{position:absolute;left:12px;right:8px;top:44px;height:46px;display:flex;align-items:center;gap:9px;color:#1f2f52}
.itx b{font-size:13.5px;line-height:1.15;font-weight:700;color:#1b2a4d}
.isle.cto .itx{}
.sundot{position:absolute;right:12px;top:30px;width:14px;height:14px;border-radius:50%;background:#ff9f2e;box-shadow:0 0 0 3px rgb(255 159 46 / .32),0 0 12px 3px rgb(255 190 80 / .6)}
.zz{position:absolute;right:10px;top:27px;display:flex;align-items:flex-start;gap:3px}.zs{display:flex;gap:2px;margin-top:-6px;opacity:.9}.zs .px{opacity:.9}
.zz .px path{}
`;

// ============================================================ 2/3. an office
const deskIcons = (h: Head) => `<span class="dsk dl">${icon("note", 48)}</span><span class="dsk dr">${icon("code", 48)}</span>`;
function member(m: Member, h: Head, asleep: boolean, picked = false) {
  const on = !asleep && !!m.working, pal = asleep ? DIM : on ? WARM : { body: "#e9f0ff", shade: "#bccbec", hi: "#fff" };
  return `<button class="mc${picked ? " picked" : ""}">${cloudPx(170, 90, pal.body, pal.shade, pal.hi)}<span class="mct"><span class="starwin${asleep ? " dim" : ""}" style="--f:${h.fill};width:34px;height:34px">${icon("star", 16)}</span>
    <span class="col"><b>${first(m.name)}</b><span>${m.job}</span></span></span>${on ? `<i class="sundot sm"></i>` : ""}</button>`;
}
function office(h: Head, asleep: boolean, who?: Member) {
  const sub = who;
  const on = !asleep;
  const name = sub ? sub.name : h.name;
  const title = sub ? `Works for ${first(h.name)}` : h.title;
  const nowLine = sub ? (on && sub.now ? sub.now : "Not working right now.") : on ? h.now : `Off till 8 AM. Last thing: ${h.last}`;
  const pal = on ? WARM : DIM;
  let stars = "";
  const base = sub ? [] : h.team;
  base.forEach((m, j) => { const xs = [58, 100, 290, 332], ys = [158, 128, 128, 158]; stars += starSvg(xs[j], ys[j], on && m.working ? 8 : 6, h.fill, on && !!m.working); });
  const windowHtml = sub
    ? `<div class="starbig starwin${on ? "" : " dim"}" style="--f:${h.fill}">${icon("star", 64)}</div>`
    : `<div class="arch${on ? " lit" : " dim"}"><img src="${portrait(h)}" alt=""></div>`;
  const lamp = on ? `<i class="bigsun"></i>` : `<span class="bigmoon">${moon(5)}<span class="zs2">${Z(4)}${Z(3)}${Z(2)}</span></span>`;
  const teamTitle = `${h.pron} team`;
  const grid = sub ? `<div class="th">Also on ${first(h.name)}'s team</div><div class="mg">${h.team.filter((m) => m !== sub).map((m) => member(m, h, asleep)).join("")}</div>` : `<div class="th">${teamTitle}</div><div class="mg">${h.team.map((m) => member(m, h, asleep, !asleep && m.name === "Sam Ortiz" && false)).join("")}</div>`;
  const stateRow = on
    ? `<span class="row" style="gap:8px"><i class="livedot"></i><span>Working now</span></span>`
    : `<span class="row" style="gap:8px">${moon(2)}<span>Asleep</span></span>`;
  const note = on ? "" : `<p class="note">${sub ? "" : `${first(h.name)} sees it at 8 AM.`}</p>`;
  return `<div class="sky"></div>${dust(sub ? 61 : on ? 51 : 52, 110)}
  <div class="scene">${on ? `<i class="halo"></i>` : ""}
    <div class="bigcloud">${cloudPx(350, 100, pal.body, pal.shade, pal.hi)}</div>
    <svg class="dust" style="z-index:3" width="${W}" height="${H}">${stars}</svg>
    ${windowHtml}<div class="ledge"></div>${sub ? "" : deskIcons(h)}${lamp}
  </div>
  <button class="round back" style="position:absolute;left:18px;top:62px;z-index:5;background:rgb(255 255 255 / .1);box-shadow:inset 0 1px 0 var(--edge)">${icon("back", 32)}</button>
  <section class="who">
    <h2 class="serif">${name}</h2>
    <div class="row meta"><span class="ttl">${title}</span>${stateRow}</div>
    <p class="line">${nowLine}</p>
    <div class="row" style="gap:10px;margin-top:14px"><span class="act yellow">${icon("voice", 32)}Talk</span><span class="act msg">${icon("chat", 32)}Message</span></div>${note}
    ${grid}
  </section>${dock}`;
}
const OFFICE_CSS = `
.scene{position:absolute;left:0;top:0;width:${W}px;height:290px}
.halo{position:absolute;left:30px;top:70px;width:330px;height:220px;border-radius:50%;background:radial-gradient(closest-side,rgb(255 210 110 / .4),rgb(255 210 110 / 0))}
.bigcloud{position:absolute;left:20px;top:176px}.bigcloud .cloud{position:static;display:block;filter:drop-shadow(0 10px 12px rgb(10 20 50 / .5))}
.arch,.starbig{position:absolute;left:132px;top:84px;width:126px;height:136px;z-index:2}
.arch{border-radius:63px 63px 10px 10px;overflow:hidden;background:#233f68;border:5px solid #f3dfae;box-shadow:0 0 0 3px #b98a4a,0 12px 24px -8px #000a}
.arch.lit{box-shadow:0 0 0 3px #d9a24f,0 0 30px 8px rgb(255 210 94 / .5),0 12px 24px -8px #000a}
.arch img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 20%;transform:scale(1.15);transform-origin:50% 30%}
.arch.dim{border-color:#9aa9c8;box-shadow:0 0 0 3px #6e7fa6,0 12px 24px -8px #000a}.arch.dim img{filter:saturate(.5) brightness(.55)}
.starbig{width:112px;height:112px;left:139px;top:104px;border-radius:50%;display:flex;align-items:center;justify-content:center}
.starbig svg{width:64px;height:64px}
.ledge{position:absolute;left:62px;width:266px;top:212px;height:16px;border-radius:8px;z-index:3;background:linear-gradient(180deg,#f0c981,#c38a45);box-shadow:inset 0 1px 0 #fff9,0 6px 10px -3px #0007}
.dsk{position:absolute;z-index:4;top:166px}.dl{left:76px}.dr{left:266px}
.bigsun{position:absolute;z-index:4;right:44px;top:100px;width:22px;height:22px;border-radius:50%;background:#ff9f2e;box-shadow:0 0 0 5px rgb(255 159 46 / .3),0 0 22px 6px rgb(255 190 80 / .65)}
.bigmoon{position:absolute;z-index:4;right:36px;top:96px;display:flex;gap:4px}.zs2{display:flex;gap:3px;margin-top:-18px;margin-left:-2px}
.back{z-index:6}
.who{position:absolute;left:20px;right:20px;top:290px;z-index:4}
.who h2{font-size:27px;line-height:1.1}
.meta{gap:12px;margin-top:4px;font-size:15px;color:var(--tx2);font-weight:600}.meta .ttl{color:var(--tx)}.meta>span:last-child{font-weight:500;color:var(--mu)}
.line{text-wrap:balance;font-size:18.5px;line-height:1.35;margin-top:8px;min-height:50px;font-weight:500}
.act{flex:1;height:56px;border-radius:999px;display:flex;align-items:center;justify-content:center;gap:10px;font:700 18px Geist}
.act.msg{color:var(--tx);background:rgb(255 255 255 / .09);box-shadow:inset 0 1px 0 var(--edge),0 0 0 1px rgb(255 255 255 / .14)}
.note{font-size:14px;color:var(--mu);margin-top:8px;text-align:center}
.th{margin:14px 4px 6px;font-size:15px;font-weight:600;color:var(--mu)}
.mg{display:grid;grid-template-columns:170px 170px;gap:6px 10px;margin-left:-4px}
.mc{position:relative;width:170px;height:90px}.mc .cloud{filter:drop-shadow(0 6px 8px rgb(10 20 50 / .4))}
.mct{position:absolute;left:12px;right:8px;top:24px;display:flex;gap:8px;align-items:flex-start;color:#1b2a4d}
.mct b{font-size:15px;font-weight:700}.mct span:not(.starwin){font-size:12.5px;line-height:1.2;color:#34456c;display:block}.mct .col{margin-top:-1px}
.mc .sundot{top:20px;right:10px}.sundot.sm{width:11px;height:11px}
.mc .starwin{margin-top:2px}
.sundot{position:absolute;width:12px;height:12px;border-radius:50%;background:#ff9f2e;box-shadow:0 0 0 3px rgb(255 159 46 / .32),0 0 10px 2px rgb(255 190 80 / .55)}
`;

// ============================================================ 4. meeting room (light, like the build shots)
const RCSS = `
body{background:linear-gradient(180deg,#f6f8fc,#eaf0f9);color:#1b2a4d}
.status{color:#1b2a4d}
.rh{position:absolute;left:14px;right:18px;top:60px;display:flex;align-items:center;gap:12px}
.rh .round{background:#fff;box-shadow:0 2px 8px rgb(30 50 90 / .15),0 0 0 1px rgb(30 50 90 / .08);color:#1b2a4d}
.rh h1{font-size:28px;flex:1}
.tv{display:flex;gap:16px;font-size:16px;font-weight:600;color:#7a879f}.tv .on{color:#1b2a4d}
.msgs{position:absolute;left:0;right:0;top:122px;display:flex;flex-direction:column;gap:6px;padding:0 18px}
.ttl2{font-size:13px;font-weight:700;color:#2563c9;margin:8px 0 0 54px;letter-spacing:.02em}
.m{display:flex;align-items:flex-end;gap:10px}
.m .win{--ring:#c9d4ea;box-shadow:0 0 0 2px #fff,0 2px 6px rgb(30 50 90 / .25)}
.bub{position:relative;background:#fff;border-radius:22px;padding:14px 16px;font-size:17px;line-height:1.35;box-shadow:0 2px 10px rgb(30 50 90 / .1),0 0 0 1px rgb(30 50 90 / .06);max-width:296px;display:flex;gap:10px;align-items:flex-end;color:#1b2a4d}
.bub .t{flex:1}
.mine{align-self:flex-end;max-width:310px;background:#dbe6fb;border-radius:22px;padding:10px 14px 12px;box-shadow:0 2px 10px rgb(30 50 90 / .1),0 0 0 1px rgb(60 100 200 / .15);position:relative;margin-top:10px}
.to{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;color:#3a5a9a;margin-bottom:6px;letter-spacing:.02em}
.to .pp{display:flex}.to .pp img{width:24px;height:24px;border-radius:50%;object-fit:cover;object-position:50% 20%;box-shadow:0 0 0 2px #dbe6fb;margin-right:-6px;transform:none}
.to .pp span{width:24px;height:24px;border-radius:50%;overflow:hidden;box-shadow:0 0 0 2px #dbe6fb;margin-right:-6px;display:block}
.to .pp span img{width:100%;height:100%;margin:0;box-shadow:none;transform:scale(1.2);transform-origin:50% 30%}
.mine p{font-size:17px;line-height:1.35}
.sent{align-self:flex-end;font-size:13px;color:#6b7893;margin:2px 6px 0 0}
.comp{position:absolute;left:0;right:0;bottom:0;padding:10px 0 34px;background:linear-gradient(180deg,rgb(246 248 252 / 0),#f3f6fb 22%)}
.toh{display:flex;align-items:center;gap:8px;padding:0 0 0 18px;font-size:15px;font-weight:700;color:#4a5a80}
.chips{display:flex;gap:6px;overflow:hidden;position:relative;flex:1;padding:6px 0 2px;-webkit-mask-image:linear-gradient(90deg,#000 82%,transparent)}
.chip{display:flex;flex-direction:column;align-items:center;gap:2px;width:52px;min-height:62px;flex:none;position:relative}
.chip .ph{width:44px;height:44px;border-radius:50%;overflow:hidden;position:relative;opacity:.5;filter:grayscale(.6);box-shadow:0 0 0 2px #fff,0 0 0 3px #c5d0e6}
.chip .ph img{width:100%;height:100%;object-fit:cover;object-position:50% 20%;transform:scale(1.2);transform-origin:50% 30%;display:block}
.chip small{font-size:12px;font-weight:600;color:#6b7893;line-height:1.1;white-space:nowrap}
.chip.on .ph{opacity:1;filter:none;box-shadow:0 0 0 2px #fff,0 0 0 4px #f5b13f,0 4px 10px rgb(245 177 63 / .4)}
.chip.on small{color:#1b2a4d;font-weight:700}
.chip .ck{position:absolute;right:2px;top:28px;width:18px;height:18px;border-radius:50%;background:#f5b13f;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #f3f6fb}
.chip .ck .px{width:12px;height:12px}
.every{flex:none;height:44px;margin-top:6px;border-radius:999px;display:flex;align-items:center;gap:6px;padding:0 14px 0 10px;background:#fff;color:#4a5a80;font-weight:700;font-size:15px;box-shadow:0 0 0 1px #c5d0e6}
.hint{font-size:13.5px;color:#5a6a8c;padding:2px 18px 8px}
.bar{display:flex;gap:10px;padding:0 18px;align-items:center}
.field2{flex:1;height:56px;border-radius:28px;background:#fff;box-shadow:0 2px 10px rgb(30 50 90 / .12),0 0 0 1px rgb(30 50 90 / .08);display:flex;align-items:center;padding:0 18px;font-size:17px;color:#1b2a4d}
.caret{display:inline-block;width:2px;height:22px;background:#2563c9;margin-left:2px}
.sendb{width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center}
`;
const chip = (h: Head, on: boolean) => `<button class="chip${on ? " on" : ""}"><span class="ph"><img src="${portrait(h)}" alt=""></span>${on ? `<span class="ck">${icon("check", 16)}</span>` : ""}<small>${({ design: "Design", qa: "Quality", fb: "Feedback", res: "Research", ai: "AI" } as any)[h.key] ?? h.title}</small></button>`;
function room() {
  const cto = H_("cto"), cmo = H_("cmo");
  const rest = HEADS.filter((h) => h.key !== "cto" && h.key !== "cmo");
  const small = (h: Head) => `<span><img src="${portrait(h)}" alt=""></span>`;
  return `<div class="rh"><span class="round">${icon("back", 32)}</span><h1 class="serif">Meeting room</h1><span class="tv"><span class="on">Text</span><span>Voice</span></span></div>
  <div class="msgs">
    <div class="ttl2">CTO</div>
    <div class="m"><span class="win" style="width:44px;height:44px"><img src="${portrait(cto)}" alt=""></span><div class="bub"><span class="t">Sign-in's fixed. Nothing for you.</span>${icon("voice", 16)}${icon("chat", 16)}</div></div>
    <div class="ttl2">CMO</div>
    <div class="m"><span class="win" style="width:44px;height:44px"><img src="${portrait(cmo)}" alt=""></span><div class="bub"><span class="t">Video's cut. Can I post it Monday?</span>${icon("voice", 16)}${icon("chat", 16)}</div></div>
    <div class="mine"><div class="to">To <span class="pp">${small(cto)}${small(cmo)}</span><span style="margin-left:8px">CTO, CMO</span></div><p>Go for it. Tell me when it's live.</p></div>
    <div class="sent">Sent to 2</div>
    <div class="ttl2">CTO</div>
    <div class="m"><span class="win" style="width:44px;height:44px"><img src="${portrait(cto)}" alt=""></span><div class="bub"><span class="t">Will do.</span>${icon("voice", 16)}${icon("chat", 16)}</div></div>
  </div>
  <div class="comp">
    <div class="toh"><span style="margin-top:4px">To:</span><div class="chips"><button class="every">${icon("chat", 16)}Everyone</button>${chip(cto, true)}${chip(cmo, true)}${rest.map((h) => chip(h, false)).join("")}</div></div>
    <p class="hint">Only the CTO and CMO hear this.</p>
    <div class="bar"><div class="field2">Thanks both. Tell me when<i class="caret"></i></div><span class="sendb yellow">${icon("send", 32)}</span></div>
  </div>`;
}

const files: Record<string, string> = {
  "hq-sky": page(sky(), SKY_CSS),
  "office-cto": page(office(H_("cto"), false), OFFICE_CSS),
  "office-cto-asleep": page(office(H_("cto"), true), OFFICE_CSS),
  "office-cto-member": page(office(H_("cto"), false, H_("cto").team[0]), OFFICE_CSS),
  "room-addressed": page(room(), RCSS),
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
    document.querySelectorAll("button,.act,.chip,.every,.round").forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width < 44 || r.height < 44) out.push(`small ${e.className} ${Math.round(r.width)}x${Math.round(r.height)}`);
      if (r.right > innerWidth + 1 && !e.closest(".chips")) out.push("edge " + e.className);
    });
    const who = document.querySelector(".who")?.getBoundingClientRect(), dock = document.querySelector(".dock")?.getBoundingClientRect();
    if (who && dock && who.bottom > dock.top) out.push(`content ${Math.round(who.bottom)} runs into dock ${Math.round(dock.top)}`);
    return out;
  });
  console.log(name, JSON.stringify(rep));
  await p.screenshot({ path: resolve(OUT, name + ".png") });
  await ctx.close();
}
await browser.close();
