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

// Headquarters building (front door) and the management page it opens. Sample data only.
// Run: npx tsx docs/design/2026-11-29-headquarters-platform/hq-building.mts
const who = (n: string) => ALL.find((a) => a.name === n)!;
const P = (n: string) => ALL.findIndex((a) => a.name === n);
const pic = (n: string, s: number) => `<div class="pic" style="width:${s}px;height:${s}px">${portrait(P(n))}</div>`;
const ceoPic = (s: number) => `<div class="pic" style="width:${s}px;height:${s}px">${portrait(ALL.length)}</div>`;

const CSS = `
@font-face{font-family:Fraunces;src:url(../fonts/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(../fonts/geist-latin.woff2);font-weight:100 900}
:root{--bg:#152643;--surface:#1e3150;--s2:#263b5d;--s3:#30466b;--bd:#30466b;--bd2:#41608e;--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--sun:#f5a524;--sun-ink:#ffc56b;--ok:#7fdcab;--ac:#7db3f2;--acs:#233f68;--warn:#f0bb6c}
*{box-sizing:border-box;margin:0}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);background:linear-gradient(180deg,#0c1830,#152643 46%,#1b3558);min-height:100vh;padding-bottom:36px}
.top{display:flex;align-items:center;gap:16px;padding:12px 24px;border-bottom:1px solid #41608e44;background:#0c183099;flex-wrap:wrap}
.brand{font-family:Fraunces;font-size:19px;font-weight:600}.brand small{display:block;font:600 11px Geist;letter-spacing:.08em;color:var(--mu);text-transform:uppercase}
.nav{display:flex;gap:4px;flex-wrap:wrap}.nav span{padding:8px 12px;border-radius:10px;color:var(--tx2);font-weight:600;font-size:14px}.nav span.on{background:var(--acs);color:var(--tx)}
.sp{flex:1}.tag{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--mu);border:1px dashed #a1aec288;border-radius:6px;padding:2px 8px}
.wrap{padding:20px 24px 0}
h1{font-family:Fraunces,Georgia,serif;font-weight:600;font-size:28px}.sub{color:var(--mu);font-size:14px;margin-top:4px}
.needs{margin-top:16px;background:#2a2a3dcc;border:1px solid #f5a52477;border-radius:16px;padding:14px 16px;display:flex;gap:14px;align-items:center;flex-wrap:wrap}
.btn{display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border-radius:12px;border:1px solid var(--bd2);font-weight:600;font-size:14px;color:var(--tx)}
.btn.pri{background:var(--sun);border-color:var(--sun);color:#2a1a02}
.lab{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--mu);font-weight:600}
/* the building */
.bld{margin-top:16px;border:2px solid #5d7aa8;border-radius:22px;background:linear-gradient(180deg,#1c3257cc,#14284a);overflow:hidden;position:relative}
.roof{display:flex;align-items:center;justify-content:center;gap:12px;padding:12px;background:#263b5d;border-bottom:2px solid #5d7aa8;font-family:Fraunces;font-weight:600;font-size:18px}
.floor{display:grid;gap:12px;padding:14px 16px;border-bottom:1px solid #41608e66;position:relative}
.floor.top{grid-template-columns:repeat(2,1fr)}
.floor.mid{grid-template-columns:repeat(4,1fr)}
.floor .fl{position:absolute;left:10px;top:4px;font-size:10px;letter-spacing:.08em;color:var(--mu);text-transform:uppercase}
.room{background:#1e3150e6;border:1px solid var(--bd2);border-radius:14px;padding:10px;display:flex;gap:10px;align-items:center;margin-top:12px}
.room .nm{font-size:14px;font-weight:600}.room .ti{font-size:12px;color:var(--sun);font-weight:700}
.room .st{font-size:11px;color:var(--mu)}
.pic{flex:none;border-radius:12px;background:linear-gradient(180deg,#2c4a78,#223a62);border:1px solid var(--bd2);overflow:hidden;display:flex;align-items:flex-end;justify-content:center}
.pic .pt{width:100%;height:100%;display:block}
.dot{width:8px;height:8px;border-radius:50%;background:var(--ok);display:inline-block;margin-right:4px}.dot.w{background:var(--sun)}.dot.o{background:#6b7b95}
.ground{display:grid;grid-template-columns:1.6fr 1fr;gap:12px;padding:14px 16px}
.meet{background:linear-gradient(180deg,#24406a66,#1a2f52aa);border:1px solid #5d7aa866;border-radius:16px;padding:12px}
.bub{background:#263b5dcc;border-radius:12px;padding:8px 10px;font-size:13px;line-height:1.35;margin-top:8px;display:flex;gap:8px;align-items:flex-start}
.bub .w{font-size:11px;font-weight:700;color:var(--sun);margin-bottom:1px}
.door{background:#0c1830cc;border:2px dashed var(--sun);border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:8px;justify-content:center}
.door b{font-family:Fraunces;font-size:18px;font-weight:600}
.walk{display:flex;align-items:center;gap:10px;color:var(--sun-ink);font-weight:700;font-size:13px}
.walk i{flex:1;height:2px;background:repeating-linear-gradient(90deg,var(--sun) 0 8px,transparent 8px 14px)}
/* management page */
.mg{display:grid;grid-template-columns:200px 1fr 300px;gap:0;min-height:800px}
.rail{border-right:1px solid #41608e55;padding:16px 12px;background:#0c183066;display:flex;flex-direction:column;gap:4px}
.rail span{padding:9px 12px;border-radius:10px;color:var(--tx2);font-weight:600;font-size:14px}.rail span.on{background:var(--acs);color:var(--tx)}
.rail .h{font-size:11px;color:var(--mu);letter-spacing:.06em;text-transform:uppercase;margin:12px 12px 4px}
.main{padding:18px 22px}
.tree{display:flex;flex-direction:column;align-items:center;margin-top:12px}
.tnode{display:flex;flex-direction:column;align-items:center;text-align:center;gap:4px;padding:8px;border-radius:14px;background:#1e3150;border:1px solid #41608e66;width:124px}
.tnode .nm{font-family:Fraunces;font-weight:600;font-size:13px}.tnode .ti{font-size:11px;color:var(--sun);font-weight:700}
.tnode.sel{border-color:var(--sun);box-shadow:0 0 0 3px #f5a52433}
.row{display:flex;gap:10px;justify-content:center;align-items:flex-start;position:relative}
.vline{width:2px;height:22px;background:#5d7aa8;margin:0 auto}
.hline{height:2px;background:#5d7aa8}
.side{border-left:1px solid #41608e55;padding:18px;background:#0c183066}
.big{font-family:Fraunces;font-size:22px;font-weight:600}
.kv{display:flex;justify-content:space-between;font-size:13px;padding:7px 0;border-bottom:1px solid #41608e44;color:var(--tx2)}
.bar{height:8px;border-radius:6px;background:var(--s3);overflow:hidden;margin-top:6px}.bar>i{display:block;height:100%;background:linear-gradient(90deg,#5aa0ee,#9cc6f6)}
`;

const room = (n: string, state: "ok" | "w" | "o", line: string) => {
  const a = who(n);
  return `<div class="room">${pic(n, 56)}<div style="min-width:0;flex:1"><div class="nm">${a.name}</div><div class="ti">${a.title}</div><div class="st"><span class="dot ${state === "ok" ? "" : state}"></span>${line}</div></div></div>`;
};

const building = `
<div class="bld">
  <div class="roof">${ceoPic(40)}<span>LifeFlow Headquarters</span><span style="color:var(--mu);font-size:13px;font-weight:600">· Sunday, Nov 29</span></div>
  <div class="floor top"><span class="fl">Top floor</span>
    <div>${room("Maya Lin", "ok", "Running the day, one brief at 7")}</div>
    <div class="room" style="border-color:#f5a524aa">${ceoPic(56)}<div style="flex:1"><div class="nm">Your office</div><div class="ti">CEO</div><div class="st">Approve, ask, or walk to any room</div></div></div>
  </div>
  <div class="floor mid"><span class="fl">Departments</span>
    ${room("Victor Hale", "ok", "Spend 18 of 60 credits")}
    ${room("Owen Park", "ok", "Chief Product Officer")}
    ${room("Priya Shah", "ok", "Sync retry in review")}
    ${room("Grace Moreno", "o", "Off shift until 8 AM")}
    ${room("Kenji Mori", "ok", "Training run #14")}
    ${room("Chloe Dubois", "w", "Waiting for your yes")}
    ${room("Rosa Delgado", "o", "Off shift until 8 AM")}
    ${room("Aaron Blake", "o", "Off shift until 8 AM")}
  </div>
  <div class="ground"><span class="fl" style="position:absolute;margin:-14px 0 0 10px;font-size:10px;color:var(--mu);letter-spacing:.08em;text-transform:uppercase"></span>
    <div class="meet"><div class="lab">The meeting room · every chat, one thread</div>
      <div class="bub">${pic("Maya Lin", 30)}<div><div class="w">COO</div>Nothing ships today. One video waits for your yes.</div></div>
      <div class="bub">${pic("Chloe Dubois", 30)}<div><div class="w">CMO</div>"Study with me" is rendered. Posting waits for your yes.</div></div>
      <div class="bub">${pic("Victor Hale", 30)}<div><div class="w">CFO</div>Training spend is on plan.</div></div>
    </div>
    <div class="door"><div class="lab">Management</div><b>Walk through to every chat, approval and roster</b>
      <div class="walk">You walk in<i></i>Management</div>
      <div style="font-size:13px;color:var(--tx2)">Approvals, work, training, videos, the family tree.</div>
    </div>
  </div>
</div>`;

const frontPage = (sub: string) => `<!doctype html><html><head><meta charset="utf-8"><title>Headquarters building</title><style>${CSS}</style></head><body>
<div class="top"><div class="brand">LifeFlow<small>Headquarters</small></div>
  <nav class="nav"><span class="on">Headquarters</span><span>Roster</span><span>Work</span><span>Training</span><span>Videos</span></nav>
  <div class="sp"></div><span class="tag">Sample data</span></div>
<div class="wrap">
  <h1>Good evening. One thing needs you.</h1><div class="sub">${sub}</div>
  <div class="needs">${ceoPic(56)}<div style="flex:1;min-width:220px"><div class="lab">Needs you</div><b style="font-family:Fraunces;font-size:18px">Approve the "Study with me" video for posting?</b><div class="sub">Rendered for 38 credits. Posting waits for your yes.</div></div>
    <span class="btn pri">Yes, go</span><span class="btn">Send changes</span><span class="btn">Watch</span></div>
  ${building}
</div></body></html>`;

const managePage = `<!doctype html><html><head><meta charset="utf-8"><title>Management</title><style>${CSS}</style></head><body>
<div class="top"><div class="brand">LifeFlow<small>Headquarters</small></div>
  <nav class="nav"><span>Headquarters</span><span class="on">Management</span></nav>
  <div class="sp"></div><span class="tag">Sample data</span></div>
<div class="mg">
  <div class="rail"><div class="h">Company</div><span class="on">Roster tree</span><span>Approvals</span><span>Work</span><span>Training</span><span>Videos</span>
    <div class="h">Owner</div><span>Settings</span><span>Admin (in LifeFlow)</span></div>
  <div class="main">
    <div class="lab">Roster · who reports to whom</div>
    <div class="big" style="margin-top:4px">Your company, as a family tree</div>
    <div class="tree">
      <div class="tnode" style="width:170px">${ceoPic(50)}<div class="nm">You</div><div class="ti" style="color:var(--mu)">CEO</div></div>
      <div class="vline"></div>
      <div class="tnode" style="width:150px">${pic("Maya Lin", 54)}<div class="nm">Maya Lin</div><div class="ti">COO</div></div>
      <div class="vline"></div>
      <div class="hline" style="width:820px"></div>
      <div class="row" style="margin-top:0">
        ${["Victor Hale", "Owen Park", "Priya Shah", "Grace Moreno", "Kenji Mori", "Chloe Dubois"].map((n) => `<div style="display:flex;flex-direction:column;align-items:center"><div class="vline"></div><div class="tnode${n === "Chloe Dubois" ? " sel" : ""}">${pic(n, 48)}<div class="nm">${who(n).name}</div><div class="ti">${who(n).title}</div></div></div>`).join("")}
      </div>
    </div>
    <div class="lab" style="margin-top:18px">Pick any agent to see its contract, budget and shift on the right</div>
  </div>
  <div class="side">
    <div class="lab">Selected</div>
    <div style="display:flex;gap:12px;align-items:center;margin-top:8px">${pic("Chloe Dubois", 64)}<div><div class="big">Chloe Dubois</div><div style="color:var(--sun);font-weight:700">CMO</div></div></div>
    <div class="kv"><span>Reports to</span><span>You</span></div>
    <div class="kv"><span>Shift</span><span>On until 10 PM</span></div>
    <div class="kv"><span>Budget this month</span><span>38 of 80 credits</span></div>
    <div class="bar"><i style="width:48%"></i></div>
    <div class="kv"><span>Waiting for you</span><span>1 video</span></div>
    <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><span class="btn pri">Talk</span><span class="btn">Pause</span><span class="btn">Contract</span></div>
  </div>
</div></body></html>`;

const browser = await chromium.launch({ args: ["--no-sandbox"] });
for (const [name, html, w] of [["hq-building", frontPage("Sunday, Nov 29 · every room, one building"), 1400], ["hq-management", managePage, 1400]] as const) {
  writeFileSync(resolve(OUT, `html/${name}.html`), html);
  const p = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 });
  await p.setContent(html, { waitUntil: "load" });
  await p.screenshot({ path: resolve(OUT, `${name}-laptop.png`), fullPage: true });
}
await browser.close();
console.log("building and management drawn");
