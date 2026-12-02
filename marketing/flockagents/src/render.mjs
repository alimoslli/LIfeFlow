// Film the harness frame by frame (no real-time playback: each frame is drawn at its exact time) and pipe PNGs to ffmpeg.
//   node src/render.mjs                 -> out/video.mp4 (silent) + out/cues.json
//   node src/render.mjs stills 0 90 300 -> out/stills/f00000.png ... (check frames)
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire("/home/user/LIfeFlow/marketing/studio/package.json");
const { chromium } = require("playwright");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "out");
mkdirSync(OUT, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".css": "text/css" };
const server = createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!p.startsWith(ROOT) || !existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); res.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/src/film.html`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.error("page error:", e.message));
await page.goto(url);
await page.waitForFunction(() => window.FILM);
const info = await page.evaluate(() => window.FILM.ready());
writeFileSync(join(OUT, "cues.json"), JSON.stringify(info.cues, null, 0));
const meta = await page.evaluate(() => ({ START: FILM.START, TOTAL: FILM.TOTAL, VO: FILM.VO, SHOTS: FILM.SHOTS }));
writeFileSync(join(OUT, "timeline.json"), JSON.stringify(meta, null, 1));
console.log(`frames ${info.frames}, cues ${info.cues.length}`);

const grab = async (f) => Buffer.from((await page.evaluate((f) => FILM.frame(f), f)).split(",")[1], "base64");
if (process.argv[2] === "stills") {
  mkdirSync(join(OUT, "stills"), { recursive: true });
  for (const f of process.argv.slice(3).map(Number)) writeFileSync(join(OUT, "stills", `f${String(f).padStart(5, "0")}.png`), await grab(f));
} else {
  const from = Number(process.argv[2] ?? 0), to = Number(process.argv[3] ?? info.frames);
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "png", "-i", "-",
    "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-pix_fmt", "yuv420p", "-tune", "animation", "-r", "30", join(OUT, "video.mp4")], { stdio: ["pipe", "inherit", "inherit"] });
  const t0 = Date.now();
  for (let f = from; f < to; f++) {
    const buf = await grab(f);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if (f % 150 === 0) console.log(`frame ${f}/${to} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end(); await new Promise((r) => ff.on("close", r));
}
await browser.close(); server.close();
