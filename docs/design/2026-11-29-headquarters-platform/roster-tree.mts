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

// Family-tree view: who reports to whom. Same people, same portraits, same names as roster.mts.
// Run: npx tsx docs/design/2026-11-29-headquarters-platform/roster-tree.mts
const node = (a: Agent, i: number, cls: string, size: number) =>
  `<div class="node ${cls}"><div class="av">${portrait(i)}</div><div class="nm">${a.name}</div><div class="ti">${a.title}</div></div>`;

let idx = 0;
const root = node(LEADS[0].head, idx++, "root", 80);
const kids = LEADS.slice(1).map((g) => {
  const head = node(g.head, idx++, "lead", 64);
  const team = g.team.map((a) => node(a, idx++, "member", 48)).join("");
  return `<div class="branch">${head}${g.team.length ? `<div class="team">${team}</div>` : ""}</div>`;
}).join("");

const CSS = `
@font-face{font-family:Fraunces;src:url(../fonts/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(../fonts/geist-latin.woff2);font-weight:100 900}
:root{--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--sun:#f5a524;--bd2:#41608e;--line:#5d7aa8}
*{box-sizing:border-box;margin:0}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);background:linear-gradient(180deg,#0c1830,#152643 46%,#1b3558);padding:28px 24px 40px;min-height:100vh}
header{display:flex;align-items:baseline;gap:16px;flex-wrap:wrap}
h1{font-family:Fraunces,Georgia,serif;font-weight:600;font-size:30px}
.tag{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--mu);border:1px dashed #a1aec288;border-radius:6px;padding:2px 8px}
.lede{color:var(--tx2);font-size:15px;margin:8px 0 26px;max-width:820px}
.tree{display:flex;flex-direction:column;align-items:center}
.you{font-size:13px;color:var(--mu);letter-spacing:.04em;text-transform:uppercase;margin-bottom:10px}
.rootwrap{display:flex;flex-direction:column;align-items:center}
.rootwrap::after{content:"";width:2px;height:28px;background:var(--line)}
.kids{display:flex;justify-content:center;gap:12px;align-items:flex-start}
.branch{position:relative;display:flex;flex-direction:column;align-items:center;padding-top:28px;width:150px}
.branch::before{content:"";position:absolute;top:0;left:0;right:0;height:2px;background:var(--line)}
.branch::after{content:"";position:absolute;top:0;left:50%;width:2px;height:28px;background:var(--line)}
.branch:first-child::before{left:50%}
.branch:last-child::before{right:50%}
.branch:only-child::before{display:none}
.node{position:relative;z-index:1;width:140px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:5px;padding:10px 8px;border-radius:14px;background:#1e3150;border:1px solid #41608e66}
.node.root{width:220px;background:#2a2a3d;border-color:#f5a52466;padding:14px 10px}
.node.lead{border-color:#7db3f266}
.node .av{width:64px;height:64px;border-radius:12px;background:linear-gradient(180deg,#2c4a78,#223a62);border:1px solid var(--bd2);overflow:hidden;display:flex;align-items:flex-end;justify-content:center}
.node.root .av{width:84px;height:84px}
.node.member{width:132px;padding:8px 6px}
.node.member .av{width:48px;height:48px}
.pt{width:100%;height:100%;display:block}
.nm{font-family:Fraunces,Georgia,serif;font-weight:600;font-size:15px;line-height:1.15}
.node.root .nm{font-size:18px}
.ti{font-size:12px;font-weight:700;color:var(--sun);line-height:1.25}
.node.member .ti{font-weight:600;color:var(--tx2);font-size:11.5px}
.team{position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;margin-top:14px;padding-top:12px}
.team::before{content:"";position:absolute;top:-14px;bottom:24px;left:50%;width:2px;background:var(--line)}
@media (max-width:760px){
  body{padding:20px 16px 32px}
  .tree{align-items:stretch}
  .rootwrap{align-items:flex-start}
  .rootwrap::after{display:none}
  .you{align-self:flex-start}
  .root{align-self:flex-start}
  .kids{flex-direction:column;align-items:stretch;gap:16px;margin-left:22px;padding-left:18px;border-left:2px solid var(--line)}
  .branch{width:100%;padding-top:0;align-items:stretch}
  .branch::before,.branch::after{display:none}
  .node{flex-direction:row;width:100%;text-align:left;gap:12px}
  .node .av{width:52px;height:52px;flex:none}
  .node.member{width:100%}
  .node.member .av{width:44px;height:44px}
  .team{align-items:stretch;margin:10px 0 0 22px;padding:0 0 0 16px;border-left:2px solid var(--line);gap:8px}
  .team::before{display:none}
}`;

const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Roster tree</title><style>${CSS}</style></head><body>
<header><h1>Your agents and subagents</h1><span class="tag">Sample names · drawn portraits</span></header>
<p class="lede">Who reports to whom. You sit above the COO, who runs the company. Each head speaks for their own team in the group chat; subagents report up through their head.</p>
<div class="tree">
  <div class="you">You, CEO</div>
  <div class="rootwrap">${root}</div>
  <div class="kids">${kids}</div>
</div>
</body></html>`;

writeFileSync(resolve(OUT, "html/roster-tree.html"), page);
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const laptop = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
await laptop.setContent(page, { waitUntil: "load" });
await laptop.screenshot({ path: resolve(OUT, "roster-tree-laptop.png"), fullPage: true });
const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await phone.setContent(page, { waitUntil: "load" });
await phone.screenshot({ path: resolve(OUT, "roster-tree-phone.png"), fullPage: true });
await browser.close();
console.log(`tree drawn: ${idx} people`);
