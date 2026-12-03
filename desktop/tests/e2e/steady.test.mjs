// The day box's wheel keeps its size and its horizon while it turns, whatever the list under it holds (0, 1 or 3 rows).
// The list always has the room of its three rows, so the sky above it is the same size at every hour and in every state.
//   LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... xvfb-run -a -s "-screen 0 2880x1800x24" node --test desktop/tests/e2e/steady.test.mjs
import { mkdirSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { seed, showBox, startConnected } from "../harness.mjs";

const OUT = process.env.SHOTS_DIR;
if (OUT) mkdirSync(OUT, { recursive: true });
const measure = (w) =>
  w.evaluate(() => {
    const root = document.querySelector(".dc");
    const hor = document.querySelector("[data-horizon]").getBoundingClientRect();
    const list = document.querySelector(".lf-desk-list").getBoundingClientRect();
    return {
      r: Number(root.dataset.wheelR),
      hor: hor.top + hor.height / 2,
      list: list.height,
      rows: document.querySelectorAll("[data-testid=desktop-todo]").length,
    };
  });

const seen = [];
describe("the wheel's size and the horizon stay put while it turns", () => {
  for (const n of ["0", "1", "3"])
    it(`${n} things: turning through the day moves neither the wheel nor the horizon (within 1 px), and every list has the same height`, async () => {
      process.env.DESKTOP_ITEMS = n;
      process.env.DESKTOP_COMPANION = "sky";
      const user = seed(`steady-${n}`);
      const { app, browser } = await startConnected(user);
      try {
        const w = await showBox(app);
        const first = await measure(w);
        seen.push(first);
        await w.locator(".lf-desk-list-tag").click(); // arms the box
        for (const key of ["ArrowRight", "ArrowLeft"])
          for (let i = 0; i < 8; i++) {
            await w.keyboard.press(key);
            await w.waitForTimeout(450);
            const m = await measure(w);
            assert.ok(Math.abs(m.r - first.r) <= 1, `${n}: radius ${m.r} vs ${first.r}`);
            assert.ok(Math.abs(m.hor - first.hor) <= 1, `${n}: horizon ${m.hor} vs ${first.hor}`);
            assert.ok(Math.abs(m.list - first.list) <= 1, `${n}: list ${m.list} vs ${first.list}`);
          }
        if (OUT) {
          for (const theme of ["day", "night"]) {
            await w.evaluate((t) => (document.documentElement.dataset.theme = t === "night" ? "dark" : "light"), theme);
            await w.waitForTimeout(600);
            await w.screenshot({ path: path.join(OUT, `${n}-rows-${theme}.png`), omitBackground: true });
          }
        }
      } finally {
        await app.close();
        await browser.close();
      }
    });
  it("0, 1 and 3 rows give the same wheel, horizon and list height", () => {
    assert.equal(seen.length, 3);
    for (const m of seen) {
      assert.ok(Math.abs(m.r - seen[0].r) <= 1, JSON.stringify(seen));
      assert.ok(Math.abs(m.hor - seen[0].hor) <= 1, JSON.stringify(seen));
      assert.ok(Math.abs(m.list - seen[0].list) <= 1, JSON.stringify(seen));
    }
  });
});

// Turning the wheel into the night (the moon is drawn bigger) must not shrink it: one radius and one horizon from noon to midnight and back.
const sameAs = (m, first, what) => {
  assert.ok(Math.abs(m.r - first.r) <= 1, `${what}: radius ${m.r} vs ${first.r}`);
  assert.ok(Math.abs(m.hor - first.hor) <= 1, `${what}: horizon ${m.hor} vs ${first.hor}`);
};
describe("the wheel keeps one size through day, dusk and night", () => {
  for (const companion of ["sky", "moon"])
    for (const [pace, gap] of [
      ["fast", 0],
      ["slow", 250],
    ])
      it(`${companion}, ${pace}: a full turn forward and back (24 hours each way) keeps the radius and the horizon within 1 px`, async () => {
        process.env.DESKTOP_ITEMS = "3";
        process.env.DESKTOP_COMPANION = companion;
        const user = seed(`steady-night-${companion}-${pace}`);
        const { app, browser } = await startConnected(user);
        try {
          const w = await showBox(app);
          const first = await measure(w);
          await w.locator(".lf-desk-list-tag").click();
          let night = false;
          for (const key of ["ArrowRight", "ArrowLeft"])
            for (let i = 0; i < 24; i++) {
              await w.keyboard.press(key);
              if (gap) {
                await w.waitForTimeout(gap);
                sameAs(await measure(w), first, `${companion} ${pace} step ${i}`);
                night ||= await w.evaluate(() => document.querySelector(".dc").dataset.sky === "night");
              } else if (i % 4 === 3) {
                await w.waitForTimeout(30); // bursts of events in quick succession
                sameAs(await measure(w), first, `${companion} ${pace} burst ${i}`);
              }
            }
          await w.waitForTimeout(900);
          sameAs(await measure(w), first, `${companion} ${pace} at rest`);
          if (gap) assert.ok(night, "the turn went through the night");
        } finally {
          await app.close();
          await browser.close();
        }
      });
  it("fast wheel events (a trackpad flick) through the night keep the radius and the horizon", async () => {
    process.env.DESKTOP_ITEMS = "3";
    process.env.DESKTOP_COMPANION = "sky";
    const user = seed("steady-flick");
    const { app, browser } = await startConnected(user);
    try {
      const w = await showBox(app);
      const first = await measure(w);
      await w.locator(".lf-desk-list-tag").click();
      for (const dir of [1, -1, 1, -1]) {
        for (let i = 0; i < 60; i++) {
          await w.mouse.wheel(40 * dir, 0);
          if (i % 6 === 0) sameAs(await measure(w), first, `flick ${dir} ${i}`);
        }
        await w.waitForTimeout(150);
        sameAs(await measure(w), first, `flick ${dir} end`);
      }
    } finally {
      await app.close();
      await browser.close();
    }
  });
});
