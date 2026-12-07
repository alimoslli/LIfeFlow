// Each widget alone at 3x, for a close look (written to a scratch folder, not the deliverables).
import { chromium } from "/workspace/LIfeFlow/node_modules/playwright/index.mjs";
import { readdirSync, mkdirSync } from "fs";
const [dir, out, only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
for (const f of readdirSync(dir).filter((x) => x.endsWith(".html") && (!only || x.startsWith(only)))) {
  const p = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 3 });
  await p.goto("file://" + dir + "/" + f);
  const els = await p.locator("[data-wd]").all();
  let i = 0;
  for (const e of els) await e.screenshot({ path: `${out}/${f.slice(0, 2)}-${String(i++).padStart(2, "0")}.png` });
  await p.close();
}
await b.close();
