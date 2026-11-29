// Draws the HQ roster: every agent with a name, a title, who they report to and a drawn pixel portrait.
// Run: npx tsx docs/design/2026-11-29-headquarters-platform/roster.mts
// Portraits are drawn in code (no image model, no credits). All names are placeholders.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = dirname(fileURLToPath(import.meta.url));

type Agent = { name: string; title: string; reportsTo: string; job: string };
type Group = { head: Agent; team: Agent[] };

const LEADS: Group[] = [
  { head: { name: "Maya Lin", title: "COO", reportsTo: "You (CEO)", job: "Runs the company day to day and brings you only what needs you." }, team: [] },
  { head: { name: "Victor Hale", title: "CFO", reportsTo: "COO", job: "Spend against the caps, pricing proposals and money decisions." },
    team: [{ name: "Ruth Kim", title: "Finance and Pricing Analyst", reportsTo: "CFO", job: "Checks prices, caps and the numbers behind a pricing proposal." }] },
  { head: { name: "Owen Park", title: "Chief Product Officer", reportsTo: "COO", job: "What LifeFlow does and in what order: plan, roadmap, design." },
    team: [
      { name: "Nina Brooks", title: "Product Designer", reportsTo: "Chief Product Officer", job: "Draws the screens and pictures you approve." },
      { name: "Ethan Ross", title: "UX Research Manager", reportsTo: "Chief Product Officer", job: "Watches how students use the app and reports what's hard." } ] },
  { head: { name: "Priya Shah", title: "CTO", reportsTo: "COO", job: "The app's code, its releases and its quality bar." },
    team: [
      { name: "Sam Ortiz", title: "Code Reviewer", reportsTo: "CTO", job: "Reads every change before it can merge." },
      { name: "Leo Chen", title: "Site Reliability Engineer", reportsTo: "CTO", job: "Keeps the app up and fast." },
      { name: "Ava Kim", title: "Data Engineer", reportsTo: "CTO", job: "Keeps the data pipes and the reports correct." },
      { name: "Ben Carter", title: "Release Manager", reportsTo: "CTO", job: "Ships only what you approved, with a way back." } ] },
  { head: { name: "Grace Moreno", title: "Quality and Security Manager", reportsTo: "COO", job: "Tests every screen, keeps accounts and personal data safe, and watches the rules for minors." },
    team: [
      { name: "Tara Nguyen", title: "QA Tester", reportsTo: "Quality and Security Manager", job: "Runs the phone and web checks on every screen." },
      { name: "Daniel Ross", title: "Security and Privacy Manager", reportsTo: "Quality and Security Manager", job: "Reviews money, sign-in and data changes." },
      { name: "Hannah Wolfe", title: "Compliance Tracker", reportsTo: "Quality and Security Manager", job: "Tracks the legal duties and the answers they need." } ] },
  { head: { name: "Kenji Mori", title: "Chief AI Officer", reportsTo: "COO", job: "Our own model, the skyling's answers, and the tests that check them." },
    team: [
      { name: "Sofia Alvarez", title: "Situation Writer", reportsTo: "Chief AI Officer", job: "Writes the real-life cases the skyling must handle." },
      { name: "Ezra Lane", title: "Skyling Quality Manager", reportsTo: "Chief AI Officer", job: "Checks the skyling's answers and its tone." },
      { name: "Mina Patel", title: "Answer Grader", reportsTo: "Chief AI Officer", job: "Scores each answer against the expected one." } ] },
  { head: { name: "Chloe Dubois", title: "CMO", reportsTo: "COO", job: "What we say, where, and how people find us." },
    team: [
      { name: "Marcus Hill", title: "Video Producer", reportsTo: "CMO", job: "Makes the short videos and sends them for your yes." },
      { name: "Zoe Adams", title: "Community Manager", reportsTo: "CMO", job: "Answers the people who talk about LifeFlow." },
      { name: "Jade Morgan", title: "Campus Partnerships Manager", reportsTo: "CMO", job: "Works with schools and student groups." },
      { name: "Liam Foster", title: "Growth Analyst", reportsTo: "CMO", job: "Reads which posts and campaigns bring people back." } ] },
  { head: { name: "Rosa Delgado", title: "Customer Feedback Manager", reportsTo: "COO", job: "Turns real complaints and errors into fixes." },
    team: [ { name: "Noah Price", title: "Support Agent", reportsTo: "Customer Feedback Manager", job: "Answers what people report and passes on the real errors." } ] },
  { head: { name: "Aaron Blake", title: "Head of Research", reportsTo: "COO", job: "What students need, what competitors do, and what to build next." }, team: [] },
];

const ALL = LEADS.flatMap((g) => [g.head, ...g.team]);

// Portrait: 16 x 16 pixel grid, built from five traits. Each agent gets a unique combination.
const SKIN = ["#f2c9a0", "#d9a57a", "#b9825a", "#8d5a3b", "#5c3a25"];
const HAIR = ["#2a1d14", "#6b4426", "#c49a52", "#9a3b2c", "#3a3f55", "#d7d2c8"];
const SHIRT = ["#7db3f2", "#f5a524", "#7fd9a8", "#f59a8e", "#b49cf0", "#e8edf6", "#5f7fa6"];
const ACC = ["none", "glasses", "headset", "cap", "earring"] as const;
const INK = "#1b1b2a";

function traits(i: number) {
  return { skin: i % 5, style: Math.floor(i / 5) % 4, hair: (i * 7) % 6, shirt: (i * 3) % 7, acc: ACC[Math.floor(i / 3) % 5] };
}
const seen = new Set<string>();
ALL.forEach((_, i) => {
  const t = traits(i);
  const key = `${t.skin}|${t.style}|${t.hair}|${t.shirt}|${t.acc}`;
  if (seen.has(key)) throw new Error(`portrait ${i} repeats an earlier one`);
  seen.add(key);
});

function portrait(i: number): string {
  const t = traits(i);
  const g: (string | null)[][] = Array.from({ length: 16 }, () => Array(16).fill(null));
  const put = (x: number, y: number, c: string) => { if (x >= 0 && x < 16 && y >= 0 && y < 16) g[y][x] = c; };
  const rect = (x0: number, x1: number, y0: number, y1: number, c: string) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, c); };
  const skin = SKIN[t.skin], hair = HAIR[t.hair], shirt = SHIRT[t.shirt];
  rect(2, 13, 12, 15, shirt); // shoulders
  rect(6, 9, 11, 11, skin); // neck
  rect(5, 10, 3, 3, skin); rect(4, 11, 4, 10, skin); rect(5, 10, 3, 3, skin); rect(5, 10, 10, 10, skin);
  rect(4, 11, 5, 9, skin);
  // hair
  if (t.style === 0) { rect(5, 10, 2, 2, hair); rect(4, 11, 3, 4, hair); }
  if (t.style === 1) { rect(5, 10, 2, 2, hair); rect(4, 11, 3, 4, hair); rect(7, 8, 0, 1, hair); }
  if (t.style === 2) { rect(5, 10, 2, 2, hair); rect(4, 11, 3, 4, hair); rect(3, 3, 5, 10, hair); rect(12, 12, 5, 10, hair); }
  if (t.style === 3) { rect(4, 11, 1, 4, hair); rect(3, 3, 3, 6, hair); rect(12, 12, 3, 6, hair); }
  // face
  put(6, 6, INK); put(9, 6, INK); rect(7, 8, 8, 8, "#7a3b2e");
  // accessories
  if (t.acc === "glasses") { put(5, 6, INK); put(7, 6, INK); put(8, 6, INK); put(10, 6, INK); }
  if (t.acc === "headset") { rect(3, 3, 5, 8, "#5f7fa6"); rect(12, 12, 5, 8, "#5f7fa6"); }
  if (t.acc === "cap") { rect(4, 11, 1, 2, SHIRT[1]); rect(3, 12, 3, 3, SHIRT[1]); }
  if (t.acc === "earring") { put(12, 8, "#f5c36b"); }
  let d = "";
  g.forEach((row, y) => row.forEach((c, x) => { if (c) d += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`; }));
  return `<svg class="pt" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${d}</svg>`;
}

// The Headquarters front door: one picture with the meeting room in the middle, every chat reachable,
// and approvals on top. Sample data only. Run: npx tsx docs/design/2026-11-29-headquarters-platform/hq-front.mts
const P = (name: string) => ALL.findIndex((a) => a.name === name);
const av = (name: string, size = 44) => `<div class="av" style="width:${size}px;height:${size}px">${portrait(P(name))}</div>`;
const ceo = `<div class="av" style="width:56px;height:56px">${portrait(ALL.length)}</div>`;
const who = (name: string) => ALL.find((a) => a.name === name)!;

const CSS = `
@font-face{font-family:Fraunces;src:url(../fonts/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(../fonts/geist-latin.woff2);font-weight:100 900}
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--sun:#f5a524;--ok:#7fd9a8;--ac:#7db3f2;--bd:#41608e66;--s2:#263b5d}
*{box-sizing:border-box;margin:0}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);background:linear-gradient(180deg,#0c1830,#152643 46%,#1b3558);min-height:100vh;padding:0 0 36px}
.top{display:flex;align-items:center;gap:18px;padding:14px 24px;border-bottom:1px solid #41608e44;background:#0c183099;flex-wrap:wrap}
.brand{font-family:Fraunces;font-size:19px;font-weight:600}.brand small{display:block;font:600 11px Geist;letter-spacing:.08em;color:var(--mu);text-transform:uppercase}
.nav{display:flex;gap:4px;flex-wrap:wrap}.nav span{padding:8px 12px;border-radius:10px;color:var(--tx2);font-weight:600;font-size:14px}.nav span.on{background:#233f68;color:var(--tx)}
.sp{flex:1}.tag{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--mu);border:1px dashed #a1aec288;border-radius:6px;padding:2px 8px}
.wrap{padding:22px 24px 0}
h1{font-family:Fraunces,Georgia,serif;font-weight:600;font-size:28px}
.sub{color:var(--mu);font-size:14px;margin-top:4px}
.needs{margin-top:18px;background:#2a2a3d;border:1px solid #f5a52477;border-radius:16px;padding:16px 18px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}
.needs b{font-family:Fraunces;font-size:18px;font-weight:600}
.btn{display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border-radius:12px;border:1px solid #41608e;font-weight:600;font-size:14px;color:var(--tx)}
.btn.pri{background:var(--sun);border-color:var(--sun);color:#2a1a02}
.cols{display:grid;grid-template-columns:240px 1fr 260px;gap:14px;margin-top:16px;align-items:start}
.card{background:#1e3150cc;border:1px solid var(--bd);border-radius:16px;padding:14px}
.lab{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--mu);font-weight:600;margin-bottom:8px}
.chat{display:flex;align-items:center;gap:10px;padding:8px;border-radius:12px;margin-bottom:6px;background:#263b5d66}
.chat .nm{font-size:14px;font-weight:600}.chat .ti{font-size:12px;color:var(--sun);font-weight:700}
.chat .btn{min-height:30px;font-size:12px;padding:0 10px;margin-left:auto}
.dot{width:8px;height:8px;border-radius:50%;background:var(--ok);flex:none}.dot.w{background:var(--sun)}.dot.o{background:#6b7b95}
.room{background:linear-gradient(180deg,#24406a55,#1a2f52aa);border:1px solid #5d7aa866;border-radius:20px;padding:16px;display:flex;flex-direction:column;gap:10px;min-height:520px}
.msg{display:flex;gap:10px;align-items:flex-start}
.bub{background:#263b5dcc;border-radius:14px;padding:9px 12px;font-size:14px;line-height:1.4;max-width:520px}
.bub .who{font-size:12px;font-weight:700;color:var(--sun);margin-bottom:2px}
.bub .who i{font-style:normal;color:var(--mu);font-weight:500}
.bub.ask{border:1px solid #f5a52488}
.chips{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}.chips span{font-size:12px;border-radius:999px;padding:3px 9px;background:#ffffff14;color:var(--tx2)}
.me .bub{background:#233f68}
.compose{margin-top:auto;display:flex;gap:8px;align-items:center;background:#0c1830aa;border:1px solid #41608e;border-radius:14px;padding:8px 8px 8px 14px}
.compose span{color:var(--mu);font-size:14px;flex:1}
.compose .btn{min-height:36px;font-size:13px}
.side .who{display:flex;flex-direction:column;gap:6px}
.pri{}
.bottom{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;margin-top:14px}
.vid{height:70px;border-radius:12px;background:linear-gradient(120deg,#2c4a78,#4b3a6e);margin-bottom:8px}
.big{font-family:Fraunces;font-size:22px;font-weight:600}
@media (max-width:900px){.cols{grid-template-columns:1fr}.bottom{grid-template-columns:1fr}}
`;

const chat = (n: string, state: "ok" | "w" | "o", line: string) => {
  const a = who(n);
  return `<div class="chat">${av(n, 36)}<div style="min-width:0"><div class="nm">${a.name}</div><div class="ti">${a.title}</div></div><span class="dot ${state === "ok" ? "" : state}"></span><span class="btn">Talk</span></div>`;
};

const room = `
<div class="room">
  <div class="msg">${ceo}<div class="bub me"><div class="who">You <i>· CEO</i></div>Ship nothing until I've seen the picture. Who's on the video this week?</div></div>
  <div class="msg">${av("Maya Lin", 44)}<div class="bub"><div class="who">COO <i>· Maya Lin</i></div>Nothing ships today. Reports are in: Marketing has a video waiting for your yes, Finance has one question on pricing.</div></div>
  <div class="msg">${av("Chloe Dubois", 44)}<div class="bub ask"><div class="who">CMO <i>· Chloe Dubois</i></div>"Study with me" is rendered. Posting waits for your yes.<div class="chips"><span>Yes, go</span><span>Send changes</span><span>Watch</span></div></div></div>
  <div class="msg">${av("Victor Hale", 44)}<div class="bub"><div class="who">CFO <i>· Victor Hale</i></div>Spend is at 18 of 60 credits for training this month. No change proposed.</div></div>
  <div class="msg">${av("Kenji Mori", 44)}<div class="bub"><div class="who">Chief AI Officer <i>· Kenji Mori</i></div>Training run #14 is at 4,180 of 10,000 steps. Loss is falling.</div></div>
  <div class="msg">${av("Priya Shah", 44)}<div class="bub"><div class="who">CTO <i>· Priya Shah</i></div>The sync retry fix is in review. Nothing for you yet.</div></div>
  <div class="compose"><span>Message the room, or pick a chat on the right</span><span class="btn pri">Send</span></div>
</div>`;

const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Headquarters</title><style>${CSS}</style></head><body>
<div class="top"><div class="brand">LifeFlow<small>Headquarters</small></div>
  <nav class="nav"><span class="on">Headquarters</span><span>Roster</span><span>Work</span><span>Training</span><span>Videos</span></nav>
  <div class="sp"></div><span class="tag">Sample data</span></div>
<div class="wrap">
  <h1>Good evening. One thing needs you.</h1>
  <div class="sub">Sunday, Nov 29 · all chats in one room</div>
  <div class="needs">${ceo}<div style="flex:1;min-width:220px"><div class="lab" style="margin-bottom:4px">Needs you</div><b>Approve the "Study with me" video for posting?</b><div class="sub">Rendered for 38 credits. Posting waits for your yes.</div></div>
    <span class="btn pri">Yes, go</span><span class="btn">Send changes</span><span class="btn">Watch</span></div>
  <div class="cols">
    <div class="card side"><div class="lab">Every chat</div>
      ${chat("Maya Lin", "ok", "")}${chat("Victor Hale", "ok", "")}${chat("Owen Park", "ok", "")}${chat("Priya Shah", "ok", "")}${chat("Grace Moreno", "o", "")}${chat("Kenji Mori", "ok", "")}${chat("Chloe Dubois", "w", "")}${chat("Rosa Delgado", "o", "")}${chat("Aaron Blake", "o", "")}
    </div>
    <div>${room}</div>
    <div class="card"><div class="lab">Your CEO</div>
      <div style="display:flex;gap:12px;align-items:center">${ceo}<div><div class="big">You</div><div class="sub">Approve, ask, or talk to one chat</div></div></div>
      <div class="lab" style="margin-top:14px">Shortcuts</div>
      <div class="chips" style="flex-direction:column;align-items:stretch"><span>Work board</span><span>Training run #14</span><span>Videos</span><span>Roster tree</span><span>Admin (in LifeFlow)</span></div>
    </div>
  </div>
  <div class="bottom">
    <div class="card"><div class="lab">Work today</div><div class="big">4 in progress</div><div class="sub">2 waiting for you</div></div>
    <div class="card"><div class="lab">Training</div><div class="big">4,180 / 10,000</div><div class="sub">18 of 60 credits used</div></div>
    <div class="card"><div class="lab">Latest video</div><div class="vid"></div><div class="sub">"Study with me" · ready for you</div></div>
  </div>
</div></body></html>`;

writeFileSync(resolve(OUT, "html/hq-front.html"), page);
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const laptop = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
await laptop.setContent(page, { waitUntil: "load" });
await laptop.screenshot({ path: resolve(OUT, "hq-front-laptop.png"), fullPage: true });
await browser.close();
console.log("front door drawn");
