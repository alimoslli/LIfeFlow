// Looks at the /desktop pages in a plain browser (no Electron): node desktop/tests/web-shots.mjs <email> <outDir>
import { chromium } from "@playwright/test";

const [email, out] = process.argv.slice(2);
const base = process.env.LIFEFLOW_URL ?? "http://localhost:3100";
const browser = await chromium.launch();
const sizes = { skyling: [380, 560], wheel: [400, 640], timeline: [720, 440] };
const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1200, height: 800 } });
const page = await ctx.newPage();
await page.goto(`${base}/login`);
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill("correct horse battery");
await page.locator("form button[type=submit]").first().click();
await page.waitForURL((u) => u.pathname === "/");
for (const [name, [w, h]] of Object.entries(sizes)) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(`${base}/desktop/${name}`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/web-${name}.png`, omitBackground: true });
}
await browser.close();
