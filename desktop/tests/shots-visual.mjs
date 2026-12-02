// The day box at 2x for every skyling moment and 0, 1, 3 and 12 things: closed, open, a stop's card and a tick.
//   LABEL=after SHOTS_DIR=... ZONES="Etc/GMT-1:dawn,..." COUNTS="0,1,3,12" LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... xvfb-run -a -s "-screen 0 2880x1800x24" node desktop/tests/shots-visual.mjs
import { mkdirSync } from "node:fs";
import path from "node:path";
import { seed, startConnected, showBox } from "./harness.mjs";

const OUT = process.env.SHOTS_DIR ?? "/tmp/lifeflow-box-shots";
const LABEL = process.env.LABEL ?? "after";
const ZONES = (process.env.ZONES ?? "Etc/GMT-1:dawn,Etc/GMT-6:ray,Etc/GMT-10:goldie,Etc/GMT-12:twinkle,Etc/GMT+8:dreamy").split(",").map((z) => z.split(":"));
const COUNTS = (process.env.COUNTS ?? "0,1,3,12").split(",");
const FULL = process.env.FULL === "1";
mkdirSync(OUT, { recursive: true });

for (const [tz, name] of ZONES) {
  for (const n of COUNTS) {
    process.env.DESKTOP_TZ = tz;
    process.env.DESKTOP_ITEMS = n;
    process.env.DESKTOP_COMPANION = "sky";
    let started;
    for (let attempt = 0; attempt < 3 && !started; attempt++)
      started = await startConnected(seed("vis")).catch((e) => (console.log("retry", String(e).slice(0, 80)), null));
    if (!started) continue;
    const { app, browser } = started;
    try {
      const w = await showBox(app);
      await w.mouse.move(180, 400);
      const who = await w.evaluate(() => document.querySelector(".dc")?.dataset.skylingNow ?? "?");
      const shot = (k) => w.screenshot({ path: path.join(OUT, `${LABEL}-${name}-${n}-${k}.png`), omitBackground: true });
      console.log(tz, name, n, "->", who);
      await shot("1-closed");
      if (FULL || n === "3") {
        await w.locator("[data-dc=hit]").click({ position: { x: 180, y: 140 } });
        await w.waitForSelector(".dc[data-state=timeline]", { timeout: 15_000 });
        await w.waitForTimeout(1600);
        await shot("2-open");
        const node = w.locator(".dc-node").first();
        if (await node.count()) {
          await node.click();
          await w.waitForTimeout(700);
          await shot("3-card");
          await w.keyboard.press("Escape");
          await w.waitForTimeout(500);
        }
        await w.getByRole("button", { name: "Back to the wheel" }).click();
        await w.waitForTimeout(1600);
        const tick = w.locator("button.lf-desk-tick").first();
        if (await tick.count()) {
          await tick.click();
          await w.waitForTimeout(500);
          await shot("4-tick");
        }
      }
    } catch (e) {
      console.log("failed", tz, n, String(e).slice(0, 200));
    } finally {
      await app.close();
      await browser.close();
    }
  }
}
