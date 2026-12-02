// Drive film/film.html in headless Chromium.
//   node film/render_film.mjs textures [shot ...] [--scale 0.5]  -> out/film/tex/<shot>/f0000.png ... (laptop screen for 3D shots)
//   node film/render_film.mjs stills                             -> out/film/stills/<shot>.png (the frame at each shot's key moment)
//   node film/render_film.mjs video [from] [to]                  -> out/film/video.mp4 (3D shots read out/film/3d/<shot>/fNNNN.png)
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire("/home/user/LIfeFlow/marketing/studio/package.json");
const { chromium } = require("playwright");
const HERE = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = join(HERE, "..");
const OUT = join(HERE, "out", "film");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".json": "application/json" };
const server = createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!p.startsWith(ROOT) || !existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream", "cache-control": "no-store" }); res.end(readFileSync(p));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.error("page error:", e.message));
await page.goto(`${base}/flockmind-3d/film/film.html`);
await page.waitForFunction(() => window.FILMAPI);
const info = await page.evaluate(() => window.FILMAPI.ready());
const [mode, ...rest] = process.argv.slice(2);
const flag = (k, d) => { const i = rest.indexOf(k); return i >= 0 ? rest.splice(i, 2)[1] : d; };
const save = (path, url) => writeFileSync(path, Buffer.from(url.split(",")[1], "base64"));
const t0 = Date.now();
const shotOf = (n) => { const T = n / 30; for (const s of info.shots) if (T < info.start[s.id] + s.dur) return s; return info.shots.at(-1); };
const bgFor = (n) => { const s = shotOf(n); if (s.kind !== "3d") return null; const lf = n - Math.round(info.start[s.id] * 30); const p = `flockmind-3d/out/film/3d/${s.id}/f${String(lf).padStart(4, "0")}.png`; return existsSync(join(ROOT, p)) ? `${base}/${p}` : null; };
if (mode === "textures") {
  const scale = Number(flag("--scale", "0.5"));
  const ids = rest.length ? rest : info.shots.filter((s) => s.kind === "3d").map((s) => s.id);
  for (const id of ids) {
    const s = info.shots.find((x) => x.id === id), dir = join(OUT, "tex", id); mkdirSync(dir, { recursive: true });
    const n = Math.round(s.dur * 30);
    for (let lf = 0; lf <= n; lf++) save(join(dir, `f${String(lf).padStart(4, "0")}.png`), await page.evaluate(([id, lf, sc]) => window.FILMAPI.texture(id, lf, sc), [id, lf, scale]));
    console.log(`textures ${id}: ${n + 1} frames`);
  }
} else if (mode === "stills") {
  const dir = join(OUT, "stills"); mkdirSync(dir, { recursive: true });
  const key = JSON.parse(readFileSync(join(HERE, "film", "keyframes.json"), "utf8"));
  for (const s of info.shots) {
    const n = Math.round((info.start[s.id] + (key[s.id] ?? s.dur * 0.6)) * 30);
    save(join(dir, `${s.id}.png`), await page.evaluate(([n, bg]) => window.FILMAPI.frame(n, bg), [n, bgFor(n)]));
  }
} else if (mode === "video") {
  const from = Number(rest[0] ?? 0), to = Number(rest[1] ?? info.frames - 1);
  mkdirSync(OUT, { recursive: true });
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "png", "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "30", join(OUT, "video.mp4")], { stdio: ["pipe", "inherit", "inherit"] });
  for (let n = from; n <= to; n++) {
    const buf = Buffer.from((await page.evaluate(([n, bg]) => window.FILMAPI.frame(n, bg), [n, bgFor(n)])).split(",")[1], "base64");
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if (n % 300 === 0) console.log(`frame ${n}/${to} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end(); await new Promise((r) => ff.on("close", r));
}
writeFileSync(join(OUT, "timeline.json"), JSON.stringify({ start: info.start, total: info.total, frames: info.frames }, null, 1));
console.log(`${mode} done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
await browser.close(); server.close();
