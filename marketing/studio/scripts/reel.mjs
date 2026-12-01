// Render a reel from real footage: npm run reel -- <project> <edit-id> [--preview]
// Reads public/reel/<project>/<edit-id>.edit.json (made by reel/cut.py), renders 1080x1920, then sets loudness for
// TikTok/Reels (-14 LUFS, true peak -1.5 dB). Output: reel/projects/<project>/renders/<edit-id>[_preview].mp4
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { STUDIO, webpackOverride } from "../webpack-override.mjs";

const [proj, id] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const preview = process.argv.includes("--preview");
if (!proj || !id) throw new Error("Usage: npm run reel -- <project> <edit-id> [--preview]");
const BROWSER = process.env.REMOTION_BROWSER ?? "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell";
const edit = JSON.parse(readFileSync(join(STUDIO, "public/reel", proj, `${id}.edit.json`), "utf8"));

const serveUrl = await bundle({ entryPoint: join(STUDIO, "src/index.ts"), webpackOverride, publicDir: join(STUDIO, "public"), enableCaching: false });
process.on("exit", () => rmSync(serveUrl, { recursive: true, force: true }));
const inputProps = { edit };
const composition = await selectComposition({ serveUrl, id: "reel", inputProps, browserExecutable: BROWSER });
const outDir = join(STUDIO, "reel/projects", proj, "renders");
mkdirSync(outDir, { recursive: true });
const raw = join(outDir, `${id}${preview ? "_preview" : ""}_raw.mp4`);
const out = join(outDir, `${id}${preview ? "_preview" : ""}.mp4`);
const t0 = Date.now();
await renderMedia({
  serveUrl,
  composition,
  inputProps,
  codec: "h264",
  outputLocation: raw,
  browserExecutable: BROWSER,
  concurrency: Math.max(1, Math.min(cpus().length - 1, 6)),
  scale: preview ? 0.5 : 1,
  crf: preview ? 28 : 16,
  audioBitrate: "192k",
  onProgress: ({ progress }) => process.stdout.write(`\rrendering ${Math.round(progress * 100)}%`),
});
console.log(`\nrendered in ${Math.round((Date.now() - t0) / 1000)}s; setting loudness`);
execFileSync("ffmpeg", [
  "-v",
  "error",
  "-y",
  "-i",
  raw,
  "-c:v",
  "copy",
  "-af",
  "loudnorm=I=-14:TP=-1.5:LRA=11",
  "-ar",
  "48000",
  "-c:a",
  "aac",
  "-b:a",
  "192k",
  "-movflags",
  "+faststart",
  out,
]);
rmSync(raw);
console.log(out);
