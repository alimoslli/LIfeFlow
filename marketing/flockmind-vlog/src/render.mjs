// Render a synthetic screen timeline (2940x1912, 30 fps) through headless Chromium.
//   node src/render.mjs <tl> stills <t...>      -> <W>/syn/<tl>/stills/t<sec>.png
//   node src/render.mjs <tl> video [from to]    -> <W>/syn/<tl>/chunks/cNNNN.mp4 (resumable, 30-frame chunks) + <tl>.mp4
// <W> is the scratch work dir (env VLOG_WORK). Plates are served from <W>/plates as /w/plates/...
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, readdirSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire("/home/user/LIfeFlow/marketing/studio/package.json");
const { chromium } = require("playwright");
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WORK = process.env.VLOG_WORK ?? "/tmp/claude-0/-home-user/77458121-78bd-5404-8e7b-4f5218da6002/scratchpad/vw";
const TL = process.argv[2] ?? "calib", MODE = process.argv[3] ?? "video";
const OUT = join(WORK, "syn", TL), CH = join(OUT, "chunks");
mkdirSync(CH, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json" };
const server = createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  const p = u.startsWith("/w/") ? join(WORK, u.slice(3)) : join(ROOT, u);
  if (!(p.startsWith(ROOT) || p.startsWith(WORK)) || !existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); res.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({ args: ["--font-render-hinting=none", "--disable-lcd-text"] });
const page = await browser.newPage({ viewport: { width: 2940, height: 1912 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.error("page error:", e.message));
page.on("console", (m) => { if (m.type() === "error" || m.type() === "log") console.error("console:", m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/src/page.html?tl=${TL}`);
await page.waitForFunction(() => window.FILM);
const info = await page.evaluate(() => window.FILM.ready());
writeFileSync(join(OUT, "meta.json"), JSON.stringify(info, null, 1));
const grab = async (f, type) => Buffer.from((await page.evaluate(([f, t]) => FILM.frame(f, t), [f, type])).split(",")[1], "base64");
if (MODE === "stills") {
  mkdirSync(join(OUT, "stills"), { recursive: true });
  for (const t of process.argv.slice(4).map(Number)) writeFileSync(join(OUT, "stills", `t${t.toFixed(2)}.png`), await grab(Math.round(t * 30), "png"));
} else {
  const N = 30, chunks = Math.ceil(info.frames / N), t0 = Date.now();
  const c0 = Number(process.argv[4] ?? 0), c1 = Number(process.argv[5] ?? chunks);
  for (let c = c0; c < Math.min(c1, chunks); c++) {
    const name = join(CH, `c${String(c).padStart(4, "0")}.mp4`);
    if (existsSync(name)) continue;
    const tmp = name.replace(".mp4", ".part.mp4");
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-",
      "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-r", "30", tmp], { stdio: ["pipe", "inherit", "inherit"] });
    for (let f = c * N; f < Math.min(info.frames, (c + 1) * N); f++) {
      const buf = await grab(f, "jpeg");
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    }
    ff.stdin.end(); await new Promise((r) => ff.on("close", r));
    renameSync(tmp, name);
    console.log(`${TL} chunk ${c + 1}/${chunks} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  const list = readdirSync(CH).filter((f) => /^c\d{4}\.mp4$/.test(f)).sort();
  if (list.length === chunks) {
    writeFileSync(join(OUT, "chunks.txt"), list.map((f) => `file 'chunks/${f}'`).join("\n"));
    spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(OUT, "chunks.txt"), "-c", "copy", join(OUT, TL + ".mp4")], { stdio: "inherit" });
    console.log("video", join(OUT, TL + ".mp4"));
  }
}
await browser.close(); server.close();
