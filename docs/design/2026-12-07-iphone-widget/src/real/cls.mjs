import { chromium } from "/workspace/LIfeFlow/node_modules/playwright/index.mjs";
const D = "/tmp/claude-0/s/952659258577/scratchpad/real";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
for (const open of [false, true]) {
  const p = await b.newPage({ viewport: { width: 336, height: 220 }, reducedMotion: "reduce" });
  await p.clock.install({ time: new Date("2026-12-08T10:20:00-05:00") });
  await p.goto(`file://${D}/h.html?w=316&h=200`);
  await p.clock.resume?.(); await p.waitForTimeout(500);
  if (open) { await p.evaluate(() => window.__handle.setOpen(true)); await p.waitForTimeout(900); }
  console.log(open, await p.evaluate(() => [...document.querySelectorAll("#root *")].filter((e) => e.children.length === 0 && (e.textContent || "").trim() && !/^(SCRIPT|STYLE)$/.test(e.tagName)).map((e) => e.tagName + "." + (e.getAttribute("class") || "") + ":" + e.textContent.trim().slice(0, 20)).join(" | ")));
  await p.close();
}
await b.close();
