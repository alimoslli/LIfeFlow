// The website for the opening's first beat, rendered on its own so the page inside the recreated Safari is pixel-true:
// the site's own HTML, CSS and scripts (birds.js, homes.js) in Chromium at the Safari window's page size (1000 x 792 pt,
// 2x), its timers on a fake clock so every run gives the same frames. The pointer hovers and presses "Download for Mac"
// at the scene's times (opening/scene.js SITE); the click never navigates.
//   node opening/site.mjs <site dir with index.html, birds.js, homes.js> [still]
// -> <W>/syn/site/fNNNN.png, one per frame of the scene's Safari beat (scene t = frame / 30).
// The site's files are not part of this repo; the page needs its web fonts (Google Fonts) at render time. Its video
// panel shows the dir's vlog-poster.jpg (the web copy's poster); the video itself is never loaded.
import { createRequire } from "node:module";
import { readFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
const require = createRequire("/home/user/LIfeFlow/marketing/studio/package.json");
const { chromium } = require("playwright");
const WORK = process.env.VLOG_WORK ?? "/tmp/claude-0/-home-user/77458121-78bd-5404-8e7b-4f5218da6002/scratchpad/vw";
const [siteDir, mode] = process.argv.slice(2);
const OUT = join(WORK, "syn", "site"); mkdirSync(OUT, { recursive: true });
export const VIEW = { width: 1000, height: 792 }; // the page area of #safari in scene.html (1000 x 844 window, 52-pt toolbar)
const T0 = 4300;      // ms after load: the flock has landed on the Observatory's perch and the first label is up
const FRAMES = 73;    // scene t 0 .. 2.4 (the Safari beat)
const HOVER = 0.95, DOWN = 1.15, UP = 1.25; // scene times: the pointer reaches the button, presses it, lets go (= scene.js SITE)
const TYPES = { html: "text/html", js: "text/javascript", jpg: "image/jpeg", mp4: "video/mp4" };
const browser = await chromium.launch({ args: ["--font-render-hinting=none", "--disable-lcd-text"] });
const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.error("page error:", e.message));
await page.route("**/*", (r) => {
  const u = new URL(r.request().url());
  if (u.host === "site.local") {
    const f = join(siteDir, u.pathname === "/" ? "index.html" : u.pathname.slice(1));
    return existsSync(f) && !/\.(mp4)$/.test(f) ? r.fulfill({ contentType: TYPES[f.split(".").pop()] ?? "application/octet-stream", body: readFileSync(f) }) : r.abort();
  }
  return /^fonts\.(googleapis|gstatic)\.com$/.test(u.host) ? r.continue() : r.abort();
});
await page.addInitScript(() => document.addEventListener("click", (e) => { if (e.target.closest("a")) e.preventDefault(); }, true));
await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
await page.goto("http://site.local/", { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await page.clock.runFor(T0);
const btn = await page.locator(".hero .dl").boundingBox();
const bc = { x: btn.x + btn.width / 2, y: btn.y + btn.height / 2 };
console.log("button", JSON.stringify(btn));
await page.mouse.move(VIEW.width * 0.3, VIEW.height * 0.55);
let down = false;
async function shot(f) {
  const t = f / 30;
  await page.evaluate((s) => document.querySelectorAll("svg").forEach((v) => { if (v.pauseAnimations) { v.pauseAnimations(); v.setCurrentTime(s); } }), T0 / 1000 + t);
  if (t >= HOVER) await page.mouse.move(bc.x, bc.y);
  if (t >= DOWN && t < UP && !down) { await page.mouse.down(); down = true; }
  if (t >= UP && down) { await page.mouse.up(); down = false; }
  await page.screenshot({ path: `${OUT}/f${String(f).padStart(4, "0")}.png`, animations: "allow" });
}
if (mode === "still") await shot(0);
else for (let f = 0; f < FRAMES; f++) { await shot(f); await page.clock.runFor(1000 / 30); }
await browser.close();
