// Looks at the /desktop widget pages in a plain browser (no Electron): node desktop/tests/web-shots.mjs <email> <outDir> [dark]
import { chromium } from "@playwright/test";

const [email, out, dark] = process.argv.slice(2);
const base = process.env.LIFEFLOW_URL ?? "http://localhost:3190";
const browser = await chromium.launch();
const shots = [
  ["skyling", "", 380, 560],
  ["wheel-small", "wheel?size=small", 170, 170],
  ["wheel-large", "wheel?size=large", 364, 382],
  ["timeline-medium", "timeline?size=medium", 364, 170],
  ["timeline-large", "timeline?size=large", 364, 382],
];
const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1200, height: 800 }, colorScheme: dark ? "dark" : "light" });
const page = await ctx.newPage();
await page.goto(`${base}/login`);
await page.getByLabel("Email").fill(email);
await page.getByLabel("Password").fill("correct horse battery");
await page.locator("form button[type=submit]").first().click();
await page.waitForURL((u) => u.pathname === "/");
for (const [name, p, w, h] of shots) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(`${base}/desktop/${p || "skyling"}`);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${out}/web-${name}.png`, omitBackground: true });
}
await browser.close();
