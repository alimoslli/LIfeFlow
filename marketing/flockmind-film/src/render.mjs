// Render a timeline frame by frame through headless Chromium. Resumable: frames are encoded in chunks of 30
// (out/<tl>/chunks/cNNNN.mp4); a chunk that exists is skipped, so re-running continues where it stopped.
//   node src/render.mjs example            -> out/example/video.mp4 (silent) + cues.json + meta.json
//   node src/render.mjs example stills 0 45 -> out/example/stills/f00000.png ...
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, readdirSync, unlinkSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire("/home/user/LIfeFlow/marketing/studio/package.json");
const { chromium } = require("playwright");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TL = process.argv[2] ?? "example", MODE = process.argv[3] ?? "video";
const OUT = join(ROOT, "out", TL), CH = join(OUT, "chunks");
mkdirSync(CH, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!p.startsWith(ROOT) || !existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); res.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({ args: ["--font-render-hinting=none", "--disable-lcd-text"] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.error("page error:", e.message));
page.on("console", (m) => { if (m.type() === "error") console.error("console:", m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/src/page.html?tl=${TL}`);
await page.waitForFunction(() => window.FILM);
const info = await page.evaluate(() => window.FILM.ready());
writeFileSync(join(OUT, "cues.json"), JSON.stringify(info.cues));
writeFileSync(join(OUT, "meta.json"), JSON.stringify(info.meta, null, 1));
const grab = async (f) => Buffer.from((await page.evaluate((f) => FILM.frame(f), f)).split(",")[1], "base64");
if (MODE === "stills") {
  mkdirSync(join(OUT, "stills"), { recursive: true });
  for (const f of process.argv.slice(4).map(Number)) writeFileSync(join(OUT, "stills", `f${String(f).padStart(5, "0")}.png`), await grab(f));
} else {
  const N = 30, chunks = Math.ceil(info.frames / N), t0 = Date.now();
  for (let c = 0; c < chunks; c++) {
    const name = join(CH, `c${String(c).padStart(4, "0")}.mp4`);
    if (existsSync(name)) continue;
    const tmp = name.replace(".mp4", ".part.mp4");
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "png", "-i", "-",
      "-c:v", "libx264", "-preset", "slow", "-crf", "10", "-pix_fmt", "yuv420p", "-r", "30", tmp], { stdio: ["pipe", "inherit", "inherit"] });
    for (let f = c * N; f < Math.min(info.frames, (c + 1) * N); f++) {
      const buf = await grab(f);
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    }
    ff.stdin.end(); await new Promise((r) => ff.on("close", r));
    renameSync(tmp, name);
    console.log(`chunk ${c + 1}/${chunks} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  const list = readdirSync(CH).filter((f) => /^c\d{4}\.mp4$/.test(f)).sort();
  writeFileSync(join(OUT, "chunks.txt"), list.map((f) => `file 'chunks/${f}'`).join("\n"));
  spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(OUT, "chunks.txt"), "-c", "copy", join(OUT, "video.mp4")], { stdio: "inherit" });
  console.log("video", join(OUT, "video.mp4"));
}
await browser.close(); server.close();
