// Render the opening (scene.html) at 2940x1912, 30 fps -> <W>/syn/opening/opening.mp4, plus stills on request.
// The website's frames come from opening/site.mjs (<W>/syn/site), which must run first.
//   node opening/render.mjs <welcome.html> [stills t...]
// <W> = env VLOG_WORK (the vlog work dir). The welcome page is the film kit's own, decoded to a file and loaded as data.
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
const require = createRequire("/home/user/LIfeFlow/marketing/studio/package.json");
const { chromium } = require("playwright");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WORK = process.env.VLOG_WORK ?? "/tmp/claude-0/-home-user/77458121-78bd-5404-8e7b-4f5218da6002/scratchpad/vw";
const [welcomePath, mode, ...ts] = process.argv.slice(2);
const OUT = join(WORK, "syn", "opening"); mkdirSync(OUT + "/stills", { recursive: true });
const FILES = { "/": [join(ROOT, "opening/scene.html"), "text/html"], "/opening/scene.js": [join(ROOT, "opening/scene.js"), "text/javascript"],
  "/src/app-core.js": [join(ROOT, "src/app-core.js"), "text/javascript"], "/plate": [join(WORK, "plates/op_plate_a.png"), "image/png"],
  "/plate2": [join(WORK, "plates/op_plate_b.png"), "image/png"] }; // neutral Dock: without, then with Flockmind once it is opened
const browser = await chromium.launch({ args: ["--font-render-hinting=none", "--disable-lcd-text"] });
const page = await browser.newPage({ viewport: { width: 1470, height: 956 }, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.error("page error:", e.message));
// /site/<n>: the website's frame n (opening/site.mjs, run first)
const siteFrame = (p) => { const m = /^\/site\/(\d+)$/.exec(p); return m && [join(WORK, "syn/site", `f${m[1].padStart(4, "0")}.png`), "image/png"]; };
await page.route("**/*", (r) => { const u = new URL(r.request().url()); const f = u.host === "scene.local" && (FILES[u.pathname] ?? siteFrame(u.pathname)); return f ? r.fulfill({ contentType: f[1], body: readFileSync(f[0]) }) : r.abort(); });
await page.goto("http://scene.local/");
await page.evaluate((doc) => window.loadWelcome(doc), readFileSync(welcomePath, "utf8"));
await page.waitForFunction(() => window.__welcomeReady === true, null, { timeout: 20000 });
await page.waitForTimeout(500);
const actions = await page.evaluate(() => window.ACTIONS);
let done = 0;
async function at(t) {
  while (done < actions.length && actions[done][0] <= t) {
    await page.frameLocator("#welcome").getByRole("button", { name: actions[done][1], exact: true }).first().click(); done++;
    await page.waitForTimeout(60);
  }
  await page.evaluate((t) => window.setT(t), t);
  await page.evaluate((t) => window.showSite(t), t);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
if (mode === "stills") {
  for (const t of ts.map(Number).sort((a, b) => a - b)) { await at(t); await page.screenshot({ path: `${OUT}/stills/t${t.toFixed(2)}.png` }); }
} else {
  const total = await page.evaluate(() => window.TOTAL), n = Math.round(total * 30);
  const enc = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-pix_fmt", "yuv420p", join(OUT, "opening.mp4")], { stdio: ["pipe", "inherit", "inherit"] });
  for (let f = 0; f < n; f++) {
    await at(f / 30);
    const buf = await page.screenshot({ type: "jpeg", quality: 95 });
    if (!enc.stdin.write(buf)) await new Promise((r) => enc.stdin.once("drain", r));
    if (f % 60 === 0) console.log("frame", f, "/", n);
  }
  enc.stdin.end(); await new Promise((r) => enc.on("close", r));
}
await browser.close();
