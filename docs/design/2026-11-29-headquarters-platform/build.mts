// Draws the Headquarters pictures: `npx tsx docs/design/2026-11-29-headquarters-platform/build.mts`
// Pixel icons and skylings come straight from the app's own art, so it is one family. All data is made up.
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COLOR, MONO, PIXEL_PALETTE, SOFT } from "../../../src/components/pixel/art";
import { COMPANIONS } from "../../../src/lib/companions";
import { pixels } from "../../../src/components/day-clock/companion";

const OUT = dirname(fileURLToPath(import.meta.url));
mkdirSync(resolve(OUT, "html"), { recursive: true });

function icon(name: string, cls = "i16") {
  const mono = name in MONO;
  const rows: string[] = ((mono ? (MONO as any)[name] : (COLOR as any)[name]) ?? []).concat([]);
  let d = "";
  const paint = (rs: string[], m: boolean) =>
    rs.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] !== ".") d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${m ? "currentColor" : (PIXEL_PALETTE as any)[row[x]] ?? "currentColor"}"/>`;
    });
  paint(rows, mono);
  paint(((SOFT as any)[name] ?? []) as string[], false);
  return `<svg class="pi ${cls}" viewBox="0 0 16 16" shape-rendering="crispEdges">${d}</svg>`;
}
function sk(key: string, pose: any = "idle", night = false, size = 72, frame = 0) {
  const info = COMPANIONS.find((c) => c.key === key)!;
  const px = pixels(info, pose, frame, night);
  const body = px.map(([x, y, c]: any) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`).join("");
  return `<svg class="sk" width="${size}" height="${size}" viewBox="0 0 24 24" shape-rendering="crispEdges">${body}</svg>`;
}
const nm = (k: string) => COMPANIONS.find((c) => c.key === k)!.name;

const CSS = `
@font-face{font-family:Fraunces;src:url(../fonts/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(../fonts/geist-latin.woff2);font-weight:100 900}
:root{--bg:#152643;--surface:#1e3150;--s2:#263b5d;--s3:#30466b;--bd:#30466b;--bd2:#41608e;--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;
--ac:#7db3f2;--acs:#233f68;--sun:#f5a524;--ok:#7fd9a8;--oks:#173d33;--warn:#f5c36b;--warns:#4a3716;--bad:#f59a8e;--bads:#4a2527;--night:#0c1830}
*{box-sizing:border-box;margin:0}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);background:linear-gradient(180deg,#0c1830 0%,#152643 46%,#1b3558 100%);min-height:100vh;position:relative;-webkit-font-smoothing:antialiased}
body:before{content:"";position:absolute;inset:0 0 auto 0;height:420px;pointer-events:none;
background:radial-gradient(1.5px 1.5px at 8% 14%,#fff8,transparent),radial-gradient(1.5px 1.5px at 22% 6%,#fff6,transparent),radial-gradient(2px 2px at 41% 11%,#fffa,transparent),radial-gradient(1.5px 1.5px at 63% 5%,#fff7,transparent),radial-gradient(2px 2px at 78% 16%,#fff9,transparent),radial-gradient(1.5px 1.5px at 92% 8%,#fff6,transparent),radial-gradient(1.5px 1.5px at 55% 24%,#fff5,transparent),radial-gradient(1.5px 1.5px at 31% 27%,#fff5,transparent)}
.pi{display:block;flex:none}.i16{width:16px;height:16px}.i32{width:32px;height:32px}.i24{width:24px;height:24px}.sk{image-rendering:pixelated;display:block}
h1,h2,h3,.serif{font-family:Fraunces,Georgia,serif;font-weight:600;letter-spacing:-.01em}
.glass{background:#1e3150cc;border:1px solid #41608e66;border-radius:18px;box-shadow:0 10px 30px -12px #0008;backdrop-filter:blur(8px)}
.lab{font-size:12px;color:var(--mu);letter-spacing:.06em;text-transform:uppercase;font-weight:600}
.mu{color:var(--mu)}.tx2{color:var(--tx2)}
.row{display:flex;align-items:center;gap:10px}.col{display:flex;flex-direction:column}.sp{flex:1}
.pill{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:4px 11px;font-size:13px;font-weight:600;background:var(--s2);color:var(--tx2)}
.pill.ok{background:var(--oks);color:var(--ok)}.pill.warn{background:var(--warns);color:var(--warn)}.pill.bad{background:var(--bads);color:var(--bad)}.pill.ac{background:var(--acs);color:var(--ac)}.pill.mut{background:#ffffff12;color:var(--mu)}
.dot{width:9px;height:9px;border-radius:50%;background:var(--ok);box-shadow:0 0 8px var(--ok)}.dot.off{background:#6b7b95;box-shadow:none}.dot.wait{background:var(--sun);box-shadow:0 0 8px var(--sun)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:12px;padding:0 16px;min-height:44px;font:600 15px Geist;border:1px solid var(--bd2);background:transparent;color:var(--tx)}
.btn.pri{background:var(--sun);border-color:var(--sun);color:#2a1a02}.btn.ac{background:var(--ac);border-color:var(--ac);color:#06101f}.btn.sm{min-height:36px;padding:0 12px;font-size:14px}.btn.dng{color:var(--bad);border-color:#f59a8e66}
.sample{font-size:11px;color:var(--mu);border:1px dashed #a1aec288;border-radius:6px;padding:1px 7px;white-space:nowrap}
.bar{height:10px;border-radius:6px;background:var(--s3);overflow:hidden}.bar>i{display:block;height:100%;background:linear-gradient(90deg,#5aa0ee,#9cc6f6);border-radius:6px}.bar.sun>i{background:linear-gradient(90deg,#d98a14,#f5c36b)}
.av{border-radius:14px;background:linear-gradient(180deg,#2c4a78,#223a62);border:1px solid var(--bd2);display:flex;align-items:flex-end;justify-content:center;overflow:hidden}
.nav{display:flex;gap:6px}.nav a{display:flex;align-items:center;gap:8px;padding:9px 14px;border-radius:12px;color:var(--tx2);font-weight:600;font-size:15px}.nav a.on{background:var(--acs);color:var(--tx)}
.top{display:flex;align-items:center;gap:20px;padding:14px 28px;border-bottom:1px solid #41608e44;background:#0c183099}
.brand{display:flex;align-items:center;gap:10px;font-family:Fraunces;font-size:19px;font-weight:600}.brand small{font:600 12px Geist;color:var(--mu);letter-spacing:.08em;text-transform:uppercase;display:block;margin-top:-2px}
.dock{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-around;padding:8px 6px 18px;background:#0c1830ee;border-top:1px solid #41608e55}
.dock a{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11px;font-weight:600;color:var(--mu);min-width:56px}.dock a.on{color:var(--tx)}
.phone{width:390px;position:relative;overflow:hidden}
.tile{background:var(--s2);border-radius:14px;padding:12px 14px}
.k{font-family:Fraunces;font-size:26px;font-weight:600}
`;

const page = (title: string, body: string, extra = "") => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>${CSS}${extra}</style></head><body>${body}</body></html>`;

const NAVS = [["home", "Home"], ["chat", "Chat"], ["shift", "Work"], ["cog", "Training"], ["video", "Videos"]];
const topbar = (on: string) => `<div class="top"><div class="brand">${icon("today", "i32")}<div>LifeFlow<small>Headquarters</small></div></div>
<nav class="nav">${NAVS.map(([ic, n]) => `<a class="${n === on ? "on" : ""}">${icon(ic === "home" ? "home" : ic)}${n}</a>`).join("")}</nav><div class="sp"></div>
<span class="pill ok"><span class="dot"></span>Everything running</span><div class="row mu" style="font-size:14px">${icon("person")}You, CEO</div></div>`;
const dock = (on: string) => `<div class="dock">${[["home", "Home"], ["chat", "Chat"], ["shift", "Work"], ["cog", "Training"], ["video", "Videos"]].map(([ic, n]) => `<a class="${n === on ? "on" : ""}">${icon(ic, "i24")}${n}</a>`).join("")}</div>`;

// ---------- sample data ----------
const TEAM = [
  { k: "dawn", n: nm("dawn"), role: "COO", state: "working", line: "Sorting this morning's reports" },
  { k: "ray", n: nm("ray"), role: "Engineer", state: "working", line: "Fixing the sync retry" },
  { k: "goldie", n: nm("goldie"), role: "AI lab", state: "working", line: "Watching training run #14" },
  { k: "star", n: nm("star"), role: "Marketing", state: "wait", line: "Waiting for your yes on a video" },
  { k: "moon", n: nm("moon"), role: "Designer", state: "off", line: "Off shift, back at 8 AM" },
];
const stLabel: any = { working: ["On shift", "ok"], off: ["Off shift", "mut"], wait: ["Waiting for your yes", "warn"] };
const dotCls: any = { working: "", off: "off", wait: "wait" };
const pose = (s: string): any => (s === "working" ? "sip" : s === "off" ? "sleep" : "think");

function teamCard(t: any, big = false) {
  const [lab, c] = stLabel[t.state];
  return `<div class="glass col" style="padding:14px;gap:10px;align-items:center;text-align:center;min-width:0;${t.state === "wait" ? "border-color:#f5a52488" : ""}">
 <div class="av" style="width:${big ? 80 : 80}px;height:${big ? 80 : 80}px">${sk(t.k, pose(t.state), t.state === "off", big ? 80 : 80)}</div>
 <div><div style="font-weight:700;font-size:16px">${t.n}</div><div class="mu" style="font-size:13px">${t.role}</div></div>
 <span class="pill ${c}"><span class="dot ${dotCls[t.state]}"></span>${lab}</span>
 <div class="tx2" style="font-size:13px;line-height:1.35;min-height:18px">${t.line}</div></div>`;
}
const needs = (compact = false) => `<div class="glass" style="padding:${compact ? 16 : 20}px;border-color:#f5a524;box-shadow:0 0 0 1px #f5a52455,0 14px 34px -14px #f5a52466">
 <div class="row" style="gap:8px;margin-bottom:8px"><span class="pill warn">${icon("alert")}Needs you</span><span class="sample">sample data</span></div>
 <div class="row" style="align-items:flex-start;gap:14px"><div class="av" style="width:56px;height:56px;flex:none">${sk("star", "think", false, 56)}</div>
 <div class="col" style="gap:4px"><h3 style="font-size:${compact ? 19 : 22}px;line-height:1.2">Approve the "Study with me" video for posting?</h3>
 <div class="tx2" style="font-size:14px">Twinkle (marketing) rendered it for 38 credits. Posting waits for your yes.</div></div></div>
 <div class="row" style="margin-top:14px;gap:10px;flex-wrap:wrap"><button class="btn pri">${icon("check")}Yes, go</button><button class="btn">Send changes</button><button class="btn">${icon("video")}Watch</button></div></div>`;
const train = (compact = false) => `<div class="glass" style="padding:18px">
 <div class="row"><span class="lab">Training run #14</span><span class="sample">sample data</span><div class="sp"></div><span class="pill ok"><span class="dot"></span>Running</span></div>
 <div class="row" style="margin-top:12px;gap:${compact ? 14 : 28}px;align-items:flex-end"><div><div class="k">4,180<span class="mu" style="font-size:15px;font-family:Geist;font-weight:500"> / 10,000 steps</span></div></div></div>
 <div class="bar" style="margin-top:10px"><i style="width:42%"></i></div>
 <div class="row" style="margin-top:14px;gap:10px">
 <div class="tile sp"><div class="mu" style="font-size:12px">Loss</div><div class="k" style="font-size:22px">1.84</div><div style="color:var(--ok);font-size:12px">down from 2.31</div></div>
 <div class="tile sp"><div class="mu" style="font-size:12px">Credits</div><div class="k" style="font-size:22px">18<span class="mu" style="font-size:13px;font-family:Geist"> of 60 credits</span></div><div class="mu" style="font-size:12px">cap you set</div></div></div></div>`;
const VIDS = [
  ["Study with me", "Ready for you", "warn", 38, "Twinkle", "#3a5d94"],
  ["Sunrise to-do list", "Approved", "ok", 22, "Twinkle", "#c07a2e"],
  ["Meet the skylings", "Rendering", "ac", 51, "Twinkle", "#5b4aa6"],
  ["Exam week ad", "Draft", "mut", 0, "Twinkle", "#35586d"],
];
const thumb = (c: string, w: number, h: number, who = "ray") => `<div style="width:${w}px;height:${h}px;border-radius:12px;background:linear-gradient(180deg,${c},#152643);position:relative;overflow:hidden;display:flex;align-items:flex-end;justify-content:center;flex:none">${sk(who, "celebrate", false, Math.min(w, h) * 0.8)}<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center"><div style="width:42px;height:42px;border-radius:50%;background:#0c1830cc;border:1px solid #fff5;display:flex;align-items:center;justify-content:center;color:#fff">${icon("play", "i16")}</div></div></div>`;
const vstrip = () => `<div class="glass" style="padding:18px"><div class="row"><span class="lab">Latest videos</span><span class="sample">sample data</span><div class="sp"></div><span class="mu" style="font-size:14px">All videos</span></div>
 <div class="row" style="gap:14px;margin-top:12px;align-items:flex-start">${VIDS.map(([t, s, c, cr, , col], i) => `<div class="col" style="gap:8px;width:${100 / 4}%;min-width:0">${thumb(col as string, 170, 72, ["ray", "goldie", "dawn", "moon"][i])}<div style="font-weight:600;font-size:14px">${t}</div><div class="row" style="gap:6px"><span class="pill ${c}" style="padding:2px 9px;font-size:12px">${s}</span><span class="mu" style="font-size:12px">${cr ? cr + " cr" : "free"}</span></div></div>`).join("")}</div></div>`;

const files: Record<string, { html: string; w: number; h: number; scale: number; full?: boolean }> = {};

// ---------- 1 home laptop ----------
files["home-laptop"] = { w: 1440, h: 900, scale: 1, html: page("Home", `${topbar("Home")}
<div style="padding:22px 28px;display:grid;gap:14px;grid-template-columns:1fr">
 <div class="row"><div><h1 style="font-size:32px">Good evening. Four are on shift.</h1><div class="mu" style="margin-top:2px">Sunday, Nov 29 · one thing needs you</div></div></div>
 <div style="display:grid;grid-template-columns:1.25fr 1fr;gap:18px">${needs()}${train()}</div>
 <div><div class="row" style="margin-bottom:10px"><span class="lab">Your team</span><span class="sample">sample data</span></div>
 <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:14px">${TEAM.map((t) => teamCard(t)).join("")}</div></div>
 ${vstrip()}</div>`) };

// ---------- 1 home phone ----------
files["home-phone"] = { w: 390, h: 1500, scale: 2, html: page("Home", `<div class="phone" style="padding:16px 14px 100px;display:flex;flex-direction:column;gap:14px">
 <div class="row"><div class="brand">${icon("today", "i32")}<div>Headquarters</div></div><div class="sp"></div><span class="pill ok"><span class="dot"></span>All running</span></div>
 <h1 style="font-size:27px;line-height:1.15">Four are on shift. One thing needs you.</h1>
 ${needs(true)}
 <div><div class="row" style="margin-bottom:8px"><span class="lab">Your team</span><span class="sample">sample data</span></div>
 <div class="col" style="gap:8px">${TEAM.map((t) => `<div class="glass row" style="padding:10px 12px;gap:12px"><div class="av" style="width:56px;height:56px;flex:none">${sk(t.k, pose(t.state), t.state === "off", 56)}</div><div class="col sp" style="min-width:0"><div style="font-weight:700">${t.n} <span class="mu" style="font-weight:500;font-size:13px">${t.role}</span></div><div class="tx2" style="font-size:13px">${t.line}</div></div><span class="dot ${dotCls[t.state]}"></span></div>`).join("")}</div></div>
 ${train(true)}
 <div><div class="row" style="margin-bottom:8px"><span class="lab">Latest videos</span><span class="sample">sample data</span></div>
 <div class="row" style="gap:10px;overflow:hidden">${VIDS.slice(0, 3).map(([t, s, c, , , col], i) => `<div class="col" style="gap:6px;width:140px;flex:none">${thumb(col as string, 140, 180, ["ray", "goldie", "dawn"][i])}<div style="font-weight:600;font-size:13px">${t}</div><span class="pill ${c}" style="font-size:11px;padding:2px 8px;align-self:flex-start">${s}</span></div>`).join("")}</div></div>
 </div>${dock("Home")}`) };

// ---------- 2 agent ----------
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const shifts: any = { Mon: [8, 17], Tue: [8, 17], Wed: [8, 17], Thu: [8, 17], Fri: [8, 14], Sat: null, Sun: [8, 12] };
files["agent-laptop"] = { w: 1440, h: 900, scale: 1, html: page("Agent", `${topbar("Home")}
<div style="padding:20px 28px;display:grid;grid-template-columns:360px 1fr;gap:18px">
 <div class="col" style="gap:18px">
  <div class="glass col" style="padding:20px;align-items:center;text-align:center;gap:10px">
   <div class="av" style="width:150px;height:150px">${sk("ray", "sip", false, 150)}</div>
   <h1 style="font-size:28px">${nm("ray")}</h1><div class="mu">Engineer · reports to Dawn (COO)</div>
   <span class="pill ok"><span class="dot"></span>On shift since 8:02 AM</span><span class="sample">sample data</span>
   <div class="row" style="gap:10px;margin-top:6px;width:100%"><button class="btn pri sp">${icon("play")}Start shift</button><button class="btn dng sp">${icon("pause")}End shift</button></div>
   <div class="mu" style="font-size:12px">Ending a shift lets the current task finish, then stops.</div></div>
  <div class="glass" style="padding:18px"><div class="lab">Contract</div><div class="col" style="gap:9px;margin-top:10px;font-size:14.5px" >
   ${["Builds what you said yes to, nothing else", "Tests first, then asks for a review", "Never deploys or merges without your yes", "Reports to the COO, not to you"].map((x) => `<div class="row" style="align-items:flex-start;gap:8px">${icon("check")}<span class="tx2">${x}</span></div>`).join("")}</div></div>
 </div>
 <div class="col" style="gap:18px">
  <div class="glass" style="padding:18px"><div class="row"><span class="lab">Current goals</span><div class="sp"></div><span class="sample">sample data</span></div>
   <div class="col" style="gap:14px;margin-top:12px">${[["Syncs never lose a day", 70], ["Today loads in under 1 second", 45]].map(([g, p]) => `<div><div class="row" style="margin-bottom:6px">${icon("target")}<b>${g}</b><div class="sp"></div><span class="mu">${p}%</span></div><div class="bar"><i style="width:${p}%"></i></div></div>`).join("")}</div></div>
  <div class="glass" style="padding:18px"><div class="row"><span class="lab">Tasks</span><div class="sp"></div><button class="btn sm">${icon("plus")}Give a task</button></div>
   <div class="col" style="gap:8px;margin-top:12px">${[["Fix the sync retry", "In progress", "ac", "now"], ["Add retry test for Plaid", "Next", "mut", ""], ["Waiting: review of the cache change", "Waiting for review", "warn", ""], ["Speed up the Money page", "Done", "ok", "yesterday"]].map(([t, s, c, w]) => `<div class="tile row" style="gap:12px"><b class="sp" style="font-weight:600">${t}</b><span class="mu" style="font-size:13px">${w}</span><span class="pill ${c}">${s}</span></div>`).join("")}</div></div>
  <div class="glass" style="padding:18px"><div class="row"><span class="lab">Shift calendar</span><span class="mu" style="font-size:13px">you set it</span><div class="sp"></div><button class="btn sm">${icon("edit")}Change hours</button></div>
   <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px;margin-top:12px">${days.map((d) => { const s = shifts[d]; return `<div class="tile col" style="gap:6px;align-items:center;${d === "Sun" ? "outline:2px solid var(--ac)" : ""}"><span class="mu" style="font-size:12px;font-weight:600">${d}</span>${s ? `<div style="height:44px;width:100%;border-radius:8px;background:#2c5aa0;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600">${s[0]}-${s[1]}</div>` : `<div style="height:44px;width:100%;border-radius:8px;border:1px dashed var(--bd2);display:flex;align-items:center;justify-content:center;font-size:12px" class="mu">off</div>`}</div>`; }).join("")}</div></div>
 </div></div>`) };

// ---------- 3 group chat ----------
type Msg = { from: string; key: string; role: string; time: string; kind: string; text: string; to?: string; extra?: string };
const MSGS: Msg[] = [
  { from: nm("ray"), key: "ray", role: "Engineer", time: "8:41 AM", kind: "Finished", text: "The sync retry is fixed and tested. Ready for review.", to: "Dawn" },
  { from: nm("goldie"), key: "goldie", role: "AI lab", time: "9:05 AM", kind: "Status", text: "Run #14 is at step 4,180 of 10,000. Loss 1.84, on track. 18 of 60 credits spent.", to: "Dawn" },
  { from: nm("star"), key: "star", role: "Marketing", time: "9:30 AM", kind: "Needs your yes", text: "The \"Study with me\" video is rendered (38 credits). OK to post it on Friday?", to: "Dawn", extra: "ask" },
  { from: "You", key: "", role: "CEO", time: "9:34 AM", kind: "Request", text: "Hold the post until Goldie's run finishes. Then show me both.", to: "" },
  { from: nm("dawn"), key: "dawn", role: "COO", time: "9:36 AM", kind: "Reply", text: "Got it. Twinkle holds the post. I will put both on your Home when the run ends.", to: "CEO" },
];
const msgHtml = (m: Msg, sz = 44, phone = false) => {
  const me = m.from === "You";
  const cls: any = { Finished: "ok", Status: "ac", "Needs your yes": "warn", Request: "mut", Reply: "mut" };
  const av = me ? `<div class="av" style="width:${sz}px;height:${sz}px;flex:none">${icon("person", "i32")}</div>` : `<div class="av" style="width:${sz}px;height:${sz}px;flex:none">${sk(m.key, "idle", false, sz)}</div>`;
  return `<div class="row" style="align-items:flex-start;gap:12px;${me ? "flex-direction:row-reverse" : ""}">${av}
  <div class="glass col" style="padding:${phone ? 12 : 14}px 16px;gap:8px;max-width:${phone ? 290 : 640}px;${me ? "background:#233f68dd;border-color:#7db3f288" : ""}${m.extra ? ";border-color:#f5a524" : ""}">
   <div class="row" style="gap:8px;flex-wrap:wrap"><b>${m.from}</b><span class="mu" style="font-size:13px">${m.role} · ${m.time}</span><span class="pill ${cls[m.kind]}" style="padding:2px 9px;font-size:12px">${m.kind === "Finished" ? icon("check") : ""}${m.kind}</span></div>
   <div style="font-size:15px;line-height:1.45">${m.text}</div>
   ${m.extra ? `<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn pri sm">Yes</button><button class="btn sm">Not yet</button><button class="btn sm">${icon("chat")}Reply</button></div>` : ""}
   ${!m.extra && !me ? `<div class="row" style="gap:12px;font-size:12.5px" ><span class="mu">${m.to ? `${icon("arrow", "i16").replace("pi i16", "pi i16")}` : ""}</span><span class="mu" style="margin-left:-8px">${m.to ? "Reports to " + m.to : ""}</span><div class="sp"></div><span class="mu row" style="gap:4px">${icon("chat")}Reply</span></div>` : ""}
   ${m.extra ? `<div class="mu" style="font-size:12.5px">Reports to ${m.to} (COO)</div>` : ""}
  </div></div>`;
};
const composer = (phone: boolean) => `<div class="glass row" style="padding:10px 12px;gap:10px;border-radius:16px"><div class="col sp"><div class="mu" style="font-size:15px">Post a request to the whole team${phone ? "" : "  ·  or tap Reply on a message"}</div></div><button class="btn pri" style="min-width:44px;padding:0 14px">${icon("send")}${phone ? "" : "Post"}</button></div>`;
files["group-chat-laptop"] = { w: 1440, h: 900, scale: 1, html: page("Chat", `${topbar("Chat")}
<div style="display:grid;grid-template-columns:280px 1fr;gap:18px;padding:18px 28px;height:calc(900px - 74px)">
 <div class="glass col" style="padding:16px;gap:12px"><div class="lab">In this chat</div>
  ${[...TEAM].map((t) => `<div class="row" style="gap:10px"><div class="av" style="width:40px;height:40px">${sk(t.k, "idle", false, 40)}</div><div class="col sp"><b style="font-size:14px">${t.n}</b><span class="mu" style="font-size:12px">${t.role}</span></div><span class="dot ${dotCls[t.state]}"></span></div>`).join("")}
  <div class="row" style="gap:10px;margin-top:4px"><div class="av" style="width:40px;height:40px">${icon("person", "i32")}</div><div class="col sp"><b style="font-size:14px">You</b><span class="mu" style="font-size:12px">CEO</span></div></div>
  <div class="sp"></div><div class="tile mu" style="font-size:12.5px;line-height:1.4">Everyone reports to Dawn (COO). Dawn brings you only what needs you.</div></div>
 <div class="col" style="gap:14px;min-height:0"><div class="row"><h1 style="font-size:26px">LifeFlow team</h1><span class="pill mut">Today</span><span class="sample">sample data</span><div class="sp"></div>
  <span class="pill warn">${icon("alert")}1 needs your yes</span></div>
  <div class="col sp" style="gap:14px;overflow:hidden">${MSGS.map((m) => msgHtml(m)).join("")}</div>${composer(false)}</div></div>`) };
files["group-chat-phone"] = { w: 390, h: 844, scale: 2, html: page("Chat", `<div class="phone" style="height:844px;display:flex;flex-direction:column;padding:14px 12px 92px;gap:12px">
 <div class="row"><h1 style="font-size:24px">LifeFlow team</h1><span class="sample">sample data</span><div class="sp"></div><span class="pill warn">1 needs you</span></div>
 <div class="col sp" style="gap:12px;overflow:hidden;justify-content:flex-end">${[MSGS[2], MSGS[3], MSGS[4]].map((m) => msgHtml(m, 34, true)).join("")}</div>${composer(true)}</div>${dock("Chat")}`) };

// ---------- 4 work ----------
const COLS = [
  ["Next", "mut", [["Add retry test for Plaid", "ray", "Ray", 0, "next"], ["Photo of the new waitlist page", "moon", "Dreamy", 0, "next"]]],
  ["Working now", "ok", [["Fix the sync retry", "ray", "Ray", 6, "run"], ["Training run #14", "goldie", "Goldie", 18, "run"], ["Render \"Meet the skylings\"", "star", "Twinkle", 51, "run"]]],
  ["Waiting for you", "warn", [["Post \"Study with me\"", "star", "Twinkle", 38, "wait"], ["Review the cache change", "ray", "Ray", 0, "wait"]]],
  ["Done today", "ok", [["Morning report", "dawn", "Dawn", 2, "done"], ["Sunrise to-do list video", "star", "Twinkle", 22, "done"]]],
] as const;
const card = (t: any) => `<div class="tile col" style="gap:10px;${t[4] === "wait" ? "outline:1px solid #f5a52499" : ""}">
 <b style="font-size:15px;line-height:1.25">${t[0]}</b>
 <div class="row" style="gap:8px"><div class="av" style="width:30px;height:30px;border-radius:9px">${sk(t[1], "idle", false, 30)}</div><span class="tx2" style="font-size:13px">${t[2]}</span><div class="sp"></div><span class="mu" style="font-size:13px">${t[3] ? t[3] + " credits" : "no cost"}</span></div>
 ${t[4] === "run" ? `<div class="bar sun"><i style="width:${t[3] > 40 ? 80 : t[3] > 10 ? 42 : 65}%"></i></div><div class="row" style="gap:8px"><button class="btn sm sp">${icon("eye" in MONO ? "eye" : "clock")}See</button><button class="btn sm sp">${icon("pause")}Pause</button><button class="btn sm dng" aria-label="Stop">${icon("close")}Stop</button></div>` : ""}
 ${t[4] === "wait" ? `<div class="row" style="gap:8px"><button class="btn pri sm sp">${icon("check")}Yes</button><button class="btn sm sp">Open</button></div>` : ""}
 ${t[4] === "next" ? `<div class="row"><button class="btn sm sp">${icon("clock")}See</button><button class="btn sm dng">${icon("close")}Drop</button></div>` : ""}
 ${t[4] === "done" ? `<span class="pill ok" style="align-self:flex-start">${icon("check")}Done</span>` : ""}</div>`;
files["work-laptop"] = { w: 1440, h: 900, scale: 1, html: page("Work", `${topbar("Work")}
<div style="padding:20px 28px" class="col"><div class="row" style="margin-bottom:16px"><h1 style="font-size:30px">The work being done</h1><span class="sample">sample data</span><div class="sp"></div>
 <div class="glass row" style="padding:10px 16px;gap:22px"><div><div class="mu" style="font-size:12px">Credits today</div><div class="k" style="font-size:22px">43</div></div><div><div class="mu" style="font-size:12px">Credits this month</div><div class="k" style="font-size:22px">212</div></div><div><div class="mu" style="font-size:12px">Monthly cap (credits)</div><div class="k" style="font-size:22px">400</div></div></div>
 <button class="btn dng">${icon("pause")}Pause everything</button></div>
 <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px">${COLS.map(([n, c, items]) => `<div class="glass col" style="padding:14px;gap:12px"><div class="row"><span class="pill ${c}">${n}</span><span class="mu">${items.length}</span></div>${items.map(card).join("")}</div>`).join("")}</div>
 <div class="mu" style="margin-top:14px;font-size:13px">Pause keeps the work and its place. Stop ends it; money already spent stays counted.</div></div>`) };

// ---------- 5 training ----------
const pts = [2.31, 2.2, 2.12, 2.1, 2.02, 1.97, 1.99, 1.93, 1.9, 1.88, 1.86, 1.85, 1.84];
const chart = (() => { const W = 620, H = 220; const x = (i: number) => 20 + (i / (pts.length - 1)) * (W - 40); const y = (v: number) => 20 + ((v - 1.7) / (2.4 - 1.7)) * (H - 40);
  const d = pts.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}"><g stroke="#41608e55">${[0, 1, 2, 3].map((i) => `<line x1="20" x2="${W - 20}" y1="${20 + i * 60}" y2="${20 + i * 60}"/>`).join("")}</g><path d="${d}" fill="none" stroke="#9cc6f6" stroke-width="3" stroke-linejoin="round"/><circle cx="${x(pts.length - 1)}" cy="${y(1.84)}" r="6" fill="#f5a524"/><text x="26" y="14" fill="#a1aec2" font-size="12" font-family="Geist">loss</text></svg>`; })();
files["training-laptop"] = { w: 1440, h: 900, scale: 1, html: page("Training", `${topbar("Training")}
<div style="padding:20px 28px" class="col"><div class="row" style="margin-bottom:16px;gap:12px"><div class="av" style="width:56px;height:56px">${sk("goldie", "think", false, 56)}</div><div><h1 style="font-size:30px">Training run #14</h1><div class="mu">Goldie (AI lab) · started 6:10 AM</div></div><span class="sample">sample data</span><div class="sp"></div><span class="pill ok"><span class="dot"></span>Running</span><button class="btn dng" style="min-height:52px;padding:0 24px">${icon("close")}Stop training</button></div>
<div style="display:grid;grid-template-columns:1.6fr 1fr;gap:18px">
 <div class="col" style="gap:18px">
  <div class="glass" style="padding:20px"><div class="row"><span class="lab">Progress</span><div class="sp"></div><span class="mu">about 2 hours 40 minutes left</span></div><div class="k" style="font-size:40px;margin-top:6px">4,180 <span class="mu" style="font-size:18px;font-family:Geist;font-weight:500">of 10,000 steps</span></div><div class="bar" style="height:16px;margin-top:12px"><i style="width:42%"></i></div></div>
  <div class="glass" style="padding:20px"><div class="row"><span class="lab">Loss</span><span class="mu" style="font-size:13px">lower is better</span><div class="sp"></div><b style="color:var(--ok)">1.84 · down from 2.31</b></div>${chart}</div></div>
 <div class="col" style="gap:18px">
  <div class="glass" style="padding:20px"><span class="lab">Speed on the real box</span><div class="k" style="font-size:36px;margin-top:6px">1.6 <span class="mu" style="font-size:16px;font-family:Geist;font-weight:500">steps a second</span></div><div class="mu" style="font-size:13px;margin-top:4px">Measured on the rented machine, last 5 minutes</div><div class="tile row" style="margin-top:12px;gap:10px">${icon("cog")}<span class="tx2" style="font-size:13.5px">1 GPU · 78% busy · 61 C</span></div></div>
  <div class="glass" style="padding:20px"><div class="row"><span class="lab">Credits</span><div class="sp"></div><span class="mu">cap you set</span></div><div class="k" style="font-size:36px;margin-top:6px">18 <span class="mu" style="font-size:16px;font-family:Geist;font-weight:500">of 60 credits</span></div><div class="bar sun" style="height:14px;margin-top:10px"><i style="width:30%"></i></div>
   <div class="mu" style="font-size:13px;margin-top:10px;line-height:1.4">At this speed it finishes near 43 credits. It stops by itself at 60.</div><button class="btn sm" style="margin-top:12px">${icon("edit")}Change the cap</button></div>
  <div class="glass row" style="padding:14px 18px;gap:10px">${icon("shield")}<span class="tx2" style="font-size:13.5px">Trained only on made-up data. Nothing from real people.</span></div></div></div></div>`) };

// ---------- 6 videos phone ----------
const VG = [
  ["Study with me", "Rendered, ready for you", "warn", 38, "#3a5d94", "ray", "0:24"],
  ["Sunrise to-do list", "Approved", "ok", 22, "#c07a2e", "goldie", "0:18"],
  ["Meet the skylings", "Rendering...", "ac", 51, "#5b4aa6", "dawn", "0:30"],
  ["Exam week ad", "Draft", "mut", 0, "#35586d", "moon", "script only"],
];
files["videos-phone"] = { w: 390, h: 1130, scale: 2, html: page("Videos", `<div class="phone" style="padding:16px 14px 100px;display:flex;flex-direction:column;gap:14px">
 <div class="row"><h1 style="font-size:26px">Videos</h1><span class="sample">sample data</span><div class="sp"></div><span class="pill mut">${icon("video")}4</span></div>
 <div class="glass row" style="padding:12px 14px"><div class="col sp"><span class="mu" style="font-size:12px">Credits spent this month</span><span class="k" style="font-size:22px">111 <span class="mu" style="font-size:13px;font-family:Geist;font-weight:500">of 150</span></span></div><div style="width:110px"><div class="bar sun"><i style="width:74%"></i></div></div></div>
 ${VG.map(([t, s, c, cr, col, who, len]) => `<div class="glass col" style="padding:12px;gap:10px">
  <div style="height:170px;border-radius:12px;background:linear-gradient(180deg,${col},#152643);position:relative;display:flex;align-items:flex-end;justify-content:center;overflow:hidden">${sk(who as string, "celebrate", false, 140)}
   <div style="position:absolute;left:10px;bottom:10px;display:flex">${s === "Rendering..." || s === "Draft" ? "" : `<div style="width:44px;height:44px;border-radius:50%;background:#0c1830cc;border:1px solid #fff6;display:flex;align-items:center;justify-content:center;color:#fff">${icon("play", "i24")}</div>`}</div>
   <span style="position:absolute;right:8px;bottom:8px;background:#0c1830cc;border-radius:6px;padding:2px 7px;font-size:12px">${len}</span></div>
  <div class="row"><b style="font-size:16px">${t}</b><div class="sp"></div><span class="mu" style="font-size:13px">${cr ? cr + " credits" : "no cost yet"}</span></div>
  <div class="row"><span class="pill ${c}">${c === "ok" ? icon("check") : c === "ac" ? icon("hourglass") : ""}${s}</span></div>
  ${c === "warn" ? `<div class="row" style="gap:8px"><button class="btn pri sp">${icon("check")}Approve</button><button class="btn sp">Send changes</button></div>` : ""}
 </div>`).join("")}
 </div>${dock("Videos")}`) };

// ---------- render ----------
const browser = await chromium.launch();
for (const [name, f] of Object.entries(files)) {
  writeFileSync(resolve(OUT, "html", name + ".html"), f.html);
  const ctx = await browser.newContext({ viewport: { width: f.w, height: f.h }, deviceScaleFactor: f.scale });
  const p = await ctx.newPage();
  await p.goto("file://" + resolve(OUT, "html", name + ".html"));
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: resolve(OUT, name + ".png"), fullPage: f.w === 390 && name !== "group-chat-phone" });
  await ctx.close();
}
await browser.close();
