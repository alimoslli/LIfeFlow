// The skyling can be moved anywhere and its bubble opens toward the side with room (owner, 2026-12-02), under a 2880 x 1800 virtual display (2x):
//   LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... xvfb-run -a -s "-screen 0 2880x1800x24" node --test desktop/tests/e2e/flip.test.mjs
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { seed, startConnected, until, windowAt } from "../harness.mjs";

let app;
let browser;
let sky;

before(async () => {
  ({ app, browser } = await startConnected(seed("fliptest")));
  sky = await windowAt(app, "/desktop/skyling");
  await sky.getByTestId("desktop-character").waitFor();
  // the one first-time hint (the bubble open for a few seconds) is over before the tests start
  await sky
    .getByTestId("desktop-hint")
    .waitFor({ timeout: 10_000 })
    .catch(() => {});
  await until(async () => (await sky.getByTestId("desktop-hint").count()) === 0, 20_000, "the hint to go");
  await sky.waitForTimeout(500);
  if (await sky.getByTestId("desktop-bubble").count()) await sky.getByTestId("desktop-character").click();
  await sky.waitForTimeout(500);
});
after(async () => {
  await app?.close();
  await browser?.close();
});

const area = () => app.evaluate(({ screen }) => screen.getPrimaryDisplay().workArea);
const bounds = () => app.evaluate(() => globalThis.__lifeflow.windows.get("skyling").getBounds());
const orientOf = () =>
  sky.evaluate(() => ({
    side: document.querySelector("[data-testid=desktop-skyling]").dataset.side,
    vertical: document.querySelector("[data-testid=desktop-skyling]").dataset.vertical,
  }));
const inside = (r, a) => r.x >= a.x - 0.5 && r.y >= a.y - 0.5 && r.x + r.width <= a.x + a.width + 0.5 && r.y + r.height <= a.y + a.height + 0.5;
const over = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Carries the skyling by (dx, dy) in small steps the way a drag does, and lets go. Returns what the page showed during the carry. */
async function carry(dx, dy) {
  const seen = new Set();
  const steps = 12;
  for (let i = 0; i < steps; i++) {
    await sky.evaluate(([x, y]) => window.lifeflowDesktop.moveBy(x, y), [dx / steps, dy / steps]);
    seen.add(JSON.stringify(await orientOf()));
    await sky.waitForTimeout(40);
  }
  await sky.evaluate(() => window.lifeflowDesktop.dragEnd());
  return seen;
}
/** Screen rectangles of the character and of the open bubble. */
async function rects() {
  const w = await bounds();
  const r = await sky.evaluate(() => {
    const box = (el) => {
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, width: b.width, height: b.height };
    };
    return {
      char: box(document.querySelector("[data-testid=desktop-character]")),
      bubble: document.querySelector("[data-testid=desktop-bubble]") ? box(document.querySelector("[data-testid=desktop-bubble]")) : null,
    };
  });
  const at = (b) => (b ? { x: b.x + w.x, y: b.y + w.y, width: b.width, height: b.height } : null);
  return { char: at(r.char), bubble: at(r.bubble), window: w };
}
const openBubble = async () => {
  if (!(await sky.getByTestId("desktop-bubble").count())) await sky.getByTestId("desktop-character").click();
  await sky.getByTestId("desktop-bubble").waitFor();
  await sky.waitForTimeout(300);
};
const closeBubble = async () => {
  for (let i = 0; i < 4 && (await sky.getByTestId("desktop-bubble").count()); i++) {
    await sky.getByTestId("desktop-character").click();
    await sky.waitForTimeout(600);
  }
  await until(async () => (await sky.getByTestId("desktop-bubble").count()) === 0, 5000, "bubble closed");
};
const settleFlip = () => sky.waitForTimeout(500);

describe("the skyling goes anywhere and its bubble opens toward the room", () => {
  it("starts bottom right as before: it stands on the right, the bubble opens above it toward the left", async () => {
    assert.deepEqual(await orientOf(), { side: "right", vertical: "up" });
    await openBubble();
    const a = await area();
    const { char, bubble } = await rects();
    assert.ok(inside(bubble, a) && inside(char, a));
    assert.equal(over(char, bubble), false);
    assert.ok(bubble.y + bubble.height <= char.y + 1, "the bubble is above the character");
    await closeBubble();
  });

  it("dropped on the left half it flips once, after the drop: it stands on the left and the bubble opens to its right, inside the work area and not over it", async () => {
    const before = (await rects()).char;
    const during = await carry(-1000, 0);
    // nothing changed while it was carried: no layout jump mid-drag
    assert.deepEqual([...during], [JSON.stringify({ side: "right", vertical: "up" })]);
    await until(async () => (await orientOf()).side === "left", 5000, "flipped after the drop");
    await settleFlip();
    assert.deepEqual(await orientOf(), { side: "left", vertical: "up" });
    await openBubble();
    const a = await area();
    const { char, bubble, window } = await rects();
    assert.ok(inside(window, a), "the whole window is inside the work area");
    assert.ok(inside(bubble, a) && inside(char, a), "bubble and character inside the work area");
    assert.equal(over(char, bubble), false, "the bubble is not over the character");
    assert.ok(char.x < a.x + a.width / 2, "the character is on the left half");
    assert.ok(bubble.x + bubble.width / 2 > char.x, "the bubble opens toward the right");
    assert.ok(Math.abs(char.y - before.y) < 2, "it stayed at the height it was dropped at");
    await closeBubble();
  });

  it("the character is where it was dropped when the window flips (a mirror, not a move)", async () => {
    const a = await area();
    // bring it back to the right half, then compare the character's screen position before and after the flip settles
    await carry(1100, 0);
    await until(async () => (await orientOf()).side === "right", 5000, "right again");
    await settleFlip();
    const b1 = (await rects()).char;
    await carry(-200, 0); // still on the right half
    await settleFlip();
    assert.deepEqual(await orientOf(), { side: "right", vertical: "up" });
    const b2 = (await rects()).char;
    assert.ok(Math.abs(b2.x - (b1.x - 200)) < 12 && Math.abs(b2.y - b1.y) < 3, "a drop that stays on its side only moves it by what was carried");
    assert.ok(inside(b2, a));
  });

  it("dropped at the top it stands at the top and the bubble opens downward, never off-screen", async () => {
    const a = await area();
    await carry(0, -2000);
    await until(async () => (await orientOf()).vertical === "down", 5000, "flipped to open downward");
    await settleFlip();
    await openBubble();
    const { char, bubble, window } = await rects();
    assert.ok(inside(window, a) && inside(bubble, a) && inside(char, a));
    assert.ok(char.y <= a.y + 16, "the character reaches the top of the work area");
    assert.ok(bubble.y >= char.y + char.height - 1, "the bubble is below the character");
    assert.equal(over(char, bubble), false);
    await closeBubble();
  });

  it("every corner and edge is reachable, and the bubble opens inside the screen from each", async () => {
    const a = await area();
    for (const [dx, dy, side, vertical] of [
      [-3000, 0, "left", "down"],
      [3000, 0, "right", "down"],
      [0, 3000, "right", "up"],
      [-3000, 0, "left", "up"],
    ]) {
      await carry(dx, dy);
      await settleFlip();
      assert.deepEqual(await orientOf(), { side, vertical }, `${dx},${dy}`);
      await openBubble();
      const { char, bubble, window } = await rects();
      assert.ok(inside(window, a) && inside(bubble, a) && inside(char, a), `inside the work area at ${side} ${vertical}`);
      assert.equal(over(char, bubble), false, `bubble clear of the character at ${side} ${vertical}`);
      await closeBubble();
    }
  });

  it("remembers its place per display: the place and the way it stands are saved", async () => {
    const saved = await app.evaluate(() => globalThis.__lifeflow.prefs.read());
    const ids = Object.keys(saved.places ?? {});
    assert.equal(ids.length, 1);
    assert.equal(saved.lastDisplay, ids[0]);
    assert.match(saved.places[ids[0]].side, /^(left|right)$/);
    assert.match(saved.places[ids[0]].vertical, /^(up|down)$/);
  });
});
