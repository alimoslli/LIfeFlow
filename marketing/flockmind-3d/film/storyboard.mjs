// The storyboard: one still per shot with what the viewer sees, learns, where the eye goes, the camera, words, sound and VO.
//   node film/storyboard.mjs <out.png> <out.md>   (stills from out/film/stills/<shot>.png, made by `render_film.mjs stills`)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire("/home/user/LIfeFlow/marketing/studio/package.json");
const { chromium } = require("playwright");
const HERE = join(dirname(fileURLToPath(import.meta.url)), "..");
const fj = JSON.parse(readFileSync(join(HERE, "film", "film.json"), "utf8"));
const [outPng, outMd] = process.argv.slice(2);
const font = readFileSync(join(HERE, "..", "flockagents", "fonts", "Inter-400.woff2")).toString("base64");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
let t = 0;
const rows = fj.shots.map((s, i) => {
  const a = t; t += s.dur;
  const img = join(HERE, "out", "film", "stills", `${s.id}.png`);
  const src = existsSync(img) ? `data:image/png;base64,${readFileSync(img).toString("base64")}` : "";
  return { ...s, n: i + 1, a, b: t, src };
});
const words = (s) => s.words.map((w) => `“${w[2]}”`).join(" ") || "none (the app's own words are the read)";
const vo = (s) => s.vo.map((v) => `“${v[2]}”`).join(" ") || "none";
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${font}) format('woff2')}
body{margin:0;background:#0d1020;color:#e8ecf6;font:15px/1.38 Inter,sans-serif;width:2200px}
header{padding:36px 44px 10px} h1{font-size:44px;margin:0 0 6px;font-weight:800} .s{color:#aab3cc;font-size:19px;max-width:1900px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:22px;padding:22px 44px 44px}
.shot{display:grid;grid-template-columns:270px 1fr;gap:20px;background:#161a2e;border:1px solid #262c47;border-radius:16px;padding:16px}
.shot img{width:270px;height:480px;border-radius:10px;object-fit:cover;background:#000}
.h{display:flex;gap:12px;align-items:baseline;margin-bottom:6px}.n{background:#e3b04b;color:#14182a;font-weight:800;border-radius:20px;padding:1px 11px;font-size:16px}
.id{font-weight:800;font-size:22px}.tm{color:#8f98b5}.k{display:inline-block;border:1px solid #39406a;border-radius:6px;padding:0 6px;margin-left:6px;color:#aab3cc;font-size:13px}
dl{margin:0;display:grid;grid-template-columns:88px 1fr;gap:5px 10px} dt{color:#8f98b5;font-weight:700;font-size:13px;text-transform:uppercase;letter-spacing:.04em;padding-top:2px} dd{margin:0}
</style></head><body><header><h1>Flockmind · storyboard (${fmt(t)})</h1>
<div class="s">The one sentence: <b>${esc(fj.sentence)}</b> · One new idea per shot. The screen is the hero: anything the viewer must read is big, centred and held. 3D (${rows.filter((r) => r.kind === "3d").reduce((x, r) => x + r.dur, 0).toFixed(1)} s) is for what only 3D can do: him looking away, the call pulling him back, diving into the screen and pulling back out.</div></header>
<div class="grid">${rows.map((s) => `<div class="shot"><img src="${s.src}"><div>
<div class="h"><span class="n">${s.n}</span><span class="id">${esc(s.id)}</span><span class="tm">${fmt(s.a)}–${fmt(s.b)} (${s.dur.toFixed(1)} s)</span><span class="k">${s.kind === "3d" ? "3D room" : "inside the screen (2D, app code)"}</span></div>
<dl><dt>Sees</dt><dd>${esc(s.sees)}</dd><dt>Learns</dt><dd>${esc(s.learns)}</dd><dt>Eye</dt><dd>${esc(s.eye)}</dd><dt>Camera</dt><dd>${esc(s.camera)}</dd>
<dt>Words</dt><dd>${esc(words(s))}</dd><dt>Sound</dt><dd>${esc(s.sound)}</dd><dt>VO</dt><dd>${esc(vo(s))}</dd></dl></div></div>`).join("")}</div></body></html>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2200, height: 1000 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: outPng, fullPage: true });
await browser.close();
const md = [`# Flockmind film: storyboard and voiceover (${fmt(t)}, 9:16, 30 fps)`, "",
  `**The one sentence the viewer leaves with:** ${fj.sentence}`, "",
  "Rules this board follows: one new idea per shot; the screen is the hero (anything to read is big, centred, held at least 1.5 s, and the camera is already there); one focal point per frame, the rest dimmed or out of focus; 3D only for what only 3D can do; 3 to 6 big words in one typeface (Inter); captions carry the voiceover; every bird is drawn by the app's own code and stays on the screen.", "",
  "| # | Shot | Time | Kind | What the viewer sees | What they learn | Where the eye goes | Camera | Words on screen | Sound | Voiceover |", "|---|---|---|---|---|---|---|---|---|---|---|",
  ...rows.map((s) => `| ${s.n} | ${s.id} | ${fmt(s.a)}–${fmt(s.b)} | ${s.kind === "3d" ? "3D room" : "inside the screen"} | ${s.sees} | ${s.learns} | ${s.eye} | ${s.camera} | ${words(s)} | ${s.sound} | ${vo(s)} |`),
  "", "## The voiceover, as one script (for Ali to record)", "", ...rows.filter((s) => s.vo.length).map((s) => `- ${fmt(s.a)} (${s.id}): ${s.vo.map((v) => v[2]).join(" ")}`), ""];
writeFileSync(outMd, md.join("\n"));
console.log("storyboard written");
