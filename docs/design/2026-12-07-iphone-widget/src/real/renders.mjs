// Renders the REAL engine (see build.mjs) for every widget picture: closed wheel and open line, day and night, at the widget's size
// (at 2x CSS size where the wheel needs more room than the widget has: shown at half size, so each skyling pixel is a whole point at 2x).
import { chromium } from "/workspace/LIfeFlow/node_modules/playwright/index.mjs";
import { writeFileSync } from "fs";
import { shoot } from "./shoot.mjs";
const D = "/tmp/claude-0/s/952659258577/scratchpad/real";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const J = {};
async function r(name, o) {
  const out = `${D}/r-${name}.png`;
  await shoot(b, { dsf: 1, ...o, out });
  J[name] = { w: o.w, h: o.h };
}
const dark = (t) => t >= "20:00" || t < "06:00";
const SM = [["m1", "09:36"], ["m2", "10:20"], ["m3", "21:05"], ["m4", "23:45"]];
for (const [n, t] of SM) {
  await r(`s-${n}-wheel`, { w: 316, h: 200, time: t, dark: dark(t), hide: true });
  await r(`s-${n}-line`, { w: 316, h: 200, time: t, dark: dark(t), open: true, hide: true });
}
await r("s-look-chem", { w: 316, h: 200, time: "11:00", open: true, hide: true, js: "window.__handle.look('chem')" });
await r("s-look-shift", { w: 316, h: 200, time: "11:00", open: true, hide: true, js: "window.__handle.look('shift')" });
await r("s-now11-line", { w: 316, h: 200, time: "11:00", open: true, hide: true });
await r("s-now11-wheel", { w: 316, h: 200, time: "11:00", hide: true });
await r("m-day", { dsf: 2, w: 140, h: 158, time: "10:20", hide: true });
await r("m-night", { dsf: 2, w: 140, h: 158, time: "21:05", dark: true, hide: true });
for (const [n, t] of [["now", "12:10"], ["shift", "13:00"], ["lab", "23:30"]]) await r(`l-${n}`, { dsf: 2, w: 338, h: 176, time: t, dark: t > "20" });
await r("l-line", { dsf: 2, w: 338, h: 176, time: "12:10", open: true });
await r("l-clash", { dsf: 2, w: 338, h: 176, time: "12:10", clash: true });
await r("l-clash-line", { dsf: 2, w: 338, h: 176, time: "12:10", clash: true, open: true });
writeFileSync(`${D}/manifest.json`, JSON.stringify(J, null, 1));
await b.close();
console.log(Object.keys(J).length, "renders");
