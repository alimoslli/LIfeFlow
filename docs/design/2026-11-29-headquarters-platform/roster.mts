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

const card = (a: Agent, i: number, head = false) => `
<div class="card${head ? " head" : ""}">
  <div class="av">${portrait(i)}</div>
  <div class="who">
    <div class="nm">${a.name}</div>
    <div class="ti">${a.title}</div>
    <div class="rt">Reports to ${a.reportsTo}</div>
    <div class="jb">${a.job}</div>
  </div>
</div>`;

let idx = 0;
const sections = LEADS.map((g) => {
  const headHtml = card(g.head, idx++, true);
  const teamHtml = g.team.map((a) => card(a, idx++)).join("");
  return `<section><h2>${g.head.title} · ${g.head.name}</h2><div class="grid">${headHtml}${teamHtml}</div></section>`;
}).join("");

const CSS = `
@font-face{font-family:Fraunces;src:url(../fonts/fraunces-latin-600-normal.woff2);font-weight:600}
@font-face{font-family:Geist;src:url(../fonts/geist-latin.woff2);font-weight:100 900}
:root{--bg:#152643;--s2:#263b5d;--bd2:#41608e;--tx:#eef3fb;--tx2:#c8d3e4;--mu:#a1aec2;--sun:#f5a524;--ac:#7db3f2;--acs:#233f68}
*{box-sizing:border-box;margin:0}
body{font-family:Geist,system-ui,sans-serif;color:var(--tx);background:linear-gradient(180deg,#0c1830,#152643 46%,#1b3558);padding:28px 32px 40px;min-height:100vh}
header{display:flex;align-items:baseline;gap:16px;flex-wrap:wrap;margin-bottom:6px}
h1{font-family:Fraunces,Georgia,serif;font-weight:600;font-size:30px}
.lede{color:var(--tx2);font-size:15px;margin:6px 0 22px;max-width:760px}
.tag{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--mu);border:1px dashed #a1aec288;border-radius:6px;padding:2px 8px}
section{margin-top:22px}
h2{font-family:Fraunces,Georgia,serif;font-weight:600;font-size:18px;color:var(--tx2);margin-bottom:10px}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.card{display:flex;gap:14px;background:#1e3150cc;border:1px solid #41608e66;border-radius:16px;padding:14px;align-items:flex-start}
.card.head{border-color:#f5a52455;background:#2a2a3dcc}
.av{flex:none;width:88px;height:88px;border-radius:14px;background:linear-gradient(180deg,#2c4a78,#223a62);border:1px solid var(--bd2);overflow:hidden;display:flex;align-items:flex-end;justify-content:center}
.pt{width:88px;height:88px;display:block}
.who{min-width:0;display:flex;flex-direction:column;gap:3px}
.nm{font-family:Fraunces,Georgia,serif;font-weight:600;font-size:19px;line-height:1.15}
.ti{font-size:14px;font-weight:700;color:var(--sun)}
.rt{font-size:12px;color:var(--mu)}
.jb{font-size:13px;color:var(--tx2);line-height:1.35;margin-top:4px}
.count{color:var(--mu);font-size:14px;margin-top:20px}
@media (max-width:760px){body{padding:20px 16px 32px}.grid{grid-template-columns:1fr}}
`;

const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Roster</title><style>${CSS}</style></head><body>
<header><h1>Your agents and subagents</h1><span class="tag">Sample names · drawn portraits</span></header>
<p class="lede">Everyone who works for you, with who they report to. The group chat shows only titles; this is the one place with names and faces. Each portrait is different on purpose. Subagents are spoken for by their head in the chat.</p>
<p class="count">${ALL.length} people: ${LEADS.length} in the chat (COO and heads) and ${ALL.length - LEADS.length} on their teams.</p>
${sections}
</body></html>`;

writeFileSync(resolve(OUT, "html/roster.html"), page);

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const laptop = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
await laptop.setContent(page, { waitUntil: "load" });
await laptop.screenshot({ path: resolve(OUT, "roster-laptop.png"), fullPage: true });
const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await phone.setContent(page, { waitUntil: "load" });
await phone.screenshot({ path: resolve(OUT, "roster-phone.png"), fullPage: true });
await browser.close();
console.log(`drew ${ALL.length} agents with unique portraits`);
