// Key frames of a reel edit as PNGs, to check a cut without rendering it all:
//   node reel/stills.mjs <project> <edit-id> <outdir> <t1> [t2 ...]     (times in seconds on the edit timeline)
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { STUDIO, webpackOverride } from "../webpack-override.mjs";

const [proj, id, outDir, ...times] = process.argv.slice(2);
if (!proj || !id || !outDir || !times.length) throw new Error("Usage: node reel/stills.mjs <project> <edit-id> <outdir> <t1> [t2 ...]");
const BROWSER = process.env.REMOTION_BROWSER ?? "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell";
const edit = JSON.parse(readFileSync(join(STUDIO, "public/reel", proj, `${id}.edit.json`), "utf8"));
const serveUrl = await bundle({ entryPoint: join(STUDIO, "src/index.ts"), webpackOverride, publicDir: join(STUDIO, "public"), enableCaching: false });
process.on("exit", () => rmSync(serveUrl, { recursive: true, force: true }));
const inputProps = { edit };
const composition = await selectComposition({ serveUrl, id: "reel", inputProps, browserExecutable: BROWSER });
mkdirSync(outDir, { recursive: true });
for (const t of times) {
  const frame = Math.min(composition.durationInFrames - 1, Math.round(Number(t) * composition.fps));
  await renderStill({ serveUrl, composition, inputProps, frame, output: join(outDir, `${id}_${Number(t).toFixed(2)}.png`), browserExecutable: BROWSER, scale: 0.5 });
  process.stdout.write(`${t} `);
}
console.log();
