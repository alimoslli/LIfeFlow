// Pictures of the day box at 2x: the closed wheel, the open timeline, a stop's card (and, after the polish, the arrows, the back button and a tick).
//   LABEL=before SHOTS_DIR=... LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... xvfb-run -a -s "-screen 0 2880x1800x24" node desktop/tests/shots-box.mjs
import { mkdirSync } from "node:fs";
import path from "node:path";
import { seed, startConnected, showBox } from "./harness.mjs";

const OUT = process.env.SHOTS_DIR ?? "/tmp/lifeflow-box-shots";
const LABEL = process.env.LABEL ?? "after";
mkdirSync(OUT, { recursive: true });
const shot = (w, name) => w.screenshot({ path: path.join(OUT, `${LABEL}-${name}.png`), omitBackground: true });

const user = seed("shots");
const { app, browser } = await startConnected(user);
try {
  const w = await showBox(app);
  await w.mouse.move(180, 190);
  await shot(w, "1-closed-wheel");
  await w.locator("[data-dc=hit]").click({ position: { x: 180, y: 120 } });
  await w.waitForSelector(".dc[data-state=timeline]", { timeout: 15_000 });
  await w.waitForTimeout(1500);
  await shot(w, "2-open-timeline");
  await w.locator(".dc-node", { hasText: "Stats" }).first().click();
  await w.locator(".dc-detail .dc-d-open").first().waitFor({ timeout: 10_000 });
  await w.waitForTimeout(600);
  await shot(w, "3-stop-card");
  if (process.env.AFTER === "1") {
    await w.keyboard.press("Escape"); // card
    await w.waitForTimeout(500);
    await shot(w, "4-card-closed");
    await w.getByRole("button", { name: "Next day" }).click();
    await w.waitForTimeout(1200);
    await shot(w, "5-later-day");
    await w.getByRole("button", { name: "Back to the wheel" }).click();
    await w.waitForTimeout(1500);
    await shot(w, "6-back-folded");
    await w.mouse.move(180, 190);
    const tick = w.locator("button.lf-desk-tick").first();
    if (await tick.count()) {
      await tick.click();
      await w.waitForTimeout(450);
      await shot(w, "7-tick-star");
      await w.waitForTimeout(1500);
      await shot(w, "8-tick-undo");
      await w.getByTestId("desktop-undo").click();
      await w.waitForTimeout(800);
    }
    // a to-do's card, with Done
    await w.locator(".lf-desk-rowtext", { hasText: "Lab report" }).click();
    await w.locator(".dc-detail .dc-d-done").waitFor({ timeout: 10_000 });
    await w.waitForTimeout(700);
    await shot(w, "9-todo-card-done");
    // dark mode
    await w.evaluate(() => (document.documentElement.dataset.theme = "dark"));
    await w.waitForTimeout(500);
    await shot(w, "10-dark-card");
    await w.keyboard.press("Escape");
    await w.waitForTimeout(500);
    await shot(w, "11-dark-open");
    await w.getByRole("button", { name: "Back to the wheel" }).click();
    await w.waitForTimeout(1500);
    await shot(w, "12-dark-closed");
  }
  console.log("done", OUT);
} finally {
  await app.close();
  await browser.close();
}
