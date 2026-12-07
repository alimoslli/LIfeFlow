// Photographs the REAL day-clock engine (sky.ts + engine.ts, bundled by build.mjs) at a widget size, at a set time, closed wheel or open line.
import { chromium } from "/workspace/LIfeFlow/node_modules/playwright/index.mjs";
const D = "/tmp/claude-0/s/952659258577/scratchpad/real";
export async function shoot(b, o) {
  const p = await b.newPage({ viewport: { width: o.w + 20, height: o.h + 20 }, deviceScaleFactor: o.dsf ?? 2, reducedMotion: "reduce", colorScheme: o.dark ? "dark" : "light" });
  await p.clock.install({ time: new Date(`2026-12-08T${o.time}:00-05:00`) });
  await p.goto(`file://${D}/h.html?w=${o.w}&h=${o.h}&clash=${o.clash ? 1 : 0}&c=${o.c ?? "sky"}`);
  await p.clock.resume?.();
  if (!o.chrome) await p.addStyleTag({ content: (o.hide ? ".dc-n-t,.dc-n-n,.dc-now-t,.dc-w-tag,.dc-rim-t,.dc-dome text:not(.dc-badge-t){display:none!important}" : "") + ".dc-sub,.dc-hit,.dc-tiles,.dc-pinbar,.dc-hint,.dc-foot,.dc-hap,.dc-back{display:none!important}" });
  await p.waitForTimeout(600);
  if (o.open) { await p.evaluate(() => window.__handle?.setOpen(true)); await p.waitForTimeout(900); }
  if (o.js) { await p.evaluate(o.js); await p.waitForTimeout(700); }
  await p.locator("#root").screenshot({ path: o.out });
  await p.close();
}
if (process.argv[2] === "sizes") {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  for (const [n, w, h] of [["s", 158, 120], ["m", 140, 140], ["l", 306, 150], ["xl", 338, 158]]) {
    await shoot(b, { w, h, time: "10:20", out: `${D}/z-${n}-day.png` });
    await shoot(b, { w, h, time: "21:05", dark: true, out: `${D}/z-${n}-night.png` });
    await shoot(b, { w, h, time: "10:20", open: true, out: `${D}/z-${n}-open.png` });
  }
  await b.close();
}
if (process.argv[2] === "test") {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  await shoot(b, { w: 364, h: 382, time: "10:20", out: D + "/t-closed.png" });
  await shoot(b, { w: 364, h: 382, time: "10:20", open: true, out: D + "/t-open.png" });
  await shoot(b, { w: 364, h: 382, time: "21:05", out: D + "/t-night.png" });
  await b.close();
}
