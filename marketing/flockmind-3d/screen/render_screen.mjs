// Render the laptop screen content to out/screen/f0000.png ... (3840x2400, 16:10), one PNG per film frame.
//   node screen/render_screen.mjs            -> all frames
//   node screen/render_screen.mjs 120 140    -> just these frames (stills)
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire("/home/user/LIfeFlow/marketing/studio/package.json");
const { chromium } = require("playwright");
const HERE = join(dirname(fileURLToPath(import.meta.url)), "..");          // flockmind-3d
const ROOT = join(HERE, "..");                                              // marketing (so ../flockagents resolves)
const OUT = join(HERE, "out", "screen");
mkdirSync(OUT, { recursive: true });
const TL = JSON.parse(readFileSync(join(HERE, "timeline.json"), "utf8"));

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json" };
const server = createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!p.startsWith(ROOT) || !existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); res.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.error("page error:", e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/flockmind-3d/screen/screen.html`);
await page.waitForFunction(() => window.SCREEN);
await page.evaluate((tl) => window.SCREEN.ready(tl), TL);
const args = process.argv.slice(2).map(Number);
const from = args[0] ?? 0, to = args[1] ?? TL.frames - 1;
const t0 = Date.now();
for (let f = from; f <= to; f++) {
  const url = await page.evaluate((f) => window.SCREEN.frame(f), f);
  writeFileSync(join(OUT, `f${String(f).padStart(4, "0")}.png`), Buffer.from(url.split(",")[1], "base64"));
}
console.log(`screen frames ${from}-${to} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
await browser.close(); server.close();
