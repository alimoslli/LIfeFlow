"use strict";
// Where the windows land on a real Mac's screen, and the microphone's reach. Without a screen.
const test = require("node:test");
const assert = require("node:assert/strict");
const { clampToWorkArea, cornerOf, WIDGET_SIZES, overlaps, snap, settle } = require("../../src/geometry.cjs");
const { createMicGate } = require("../../src/mic.cjs");

// a MacBook's logical screen with the menu bar (25) and the Dock (about 70) taken out
const SCREENS = {
  "MacBook 1440 x 900": { x: 0, y: 25, width: 1440, height: 805 },
  "MacBook 1512 x 982": { x: 0, y: 25, width: 1512, height: 887 },
};
const SKYLING = { width: 380, height: 560 };
// the part of the skyling's window that counts as "there" (windows.cjs footprint)
const skylingFoot = (b) => ({ x: b.x + b.width - 136, y: b.y + b.height - 136, width: 124, height: 124 });

/** The first places, as windows.cjs puts them: the wheel top left, the timeline beside it, the skyling bottom right, each tidied clear of the others. */
function firstPlaces(area, wheelSize, lineSize) {
  const wheelRect = cornerOf(area, WIDGET_SIZES[wheelSize], "top-left");
  const lineRect = cornerOf(area, WIDGET_SIZES[lineSize], "top-left");
  lineRect.x += 380;
  const skyRect = cornerOf(area, SKYLING, "bottom-right");
  const foot = skylingFoot(skyRect);
  const wheel = settle(snap(wheelRect, area), [foot], area);
  const line = settle(snap(lineRect, area), [wheel, foot], area);
  return { wheel, line, foot };
}

for (const [name, area] of Object.entries(SCREENS))
  for (const [wheelSize, lineSize] of [
    ["large", "medium"],
    ["large", "large"],
    ["small", "large"],
  ])
    test(`${name}: wheel ${wheelSize}, timeline ${lineSize} and the skyling never overlap, in their first places or after a drag onto each other`, () => {
      const { wheel, line, foot } = firstPlaces(area, wheelSize, lineSize);
      for (const [a, b] of [
        [wheel, line],
        [wheel, foot],
        [line, foot],
      ])
        assert.equal(overlaps(a, b), false, JSON.stringify({ wheel, line, foot }));
      // the timeline dragged right on top of the wheel steps clear of it, inside the work area
      const dragged = { ...line, x: wheel.x + 20, y: wheel.y + 20 };
      const settled = settle(snap(dragged, area), [wheel, foot], area);
      assert.equal(overlaps(settled, wheel, 12) || overlaps(settled, foot), false);
      assert.deepEqual(clampToWorkArea(settled, [area]), settled, "and inside the work area");
    });

test("on a screen too small for two widgets side by side, the one dropped on another still doesn't sit on top of it", () => {
  const small = { x: 0, y: 25, width: 720, height: 425 };
  const wheel = { x: 16, y: 41, width: 364, height: 382 };
  const line = { x: 16, y: 41, width: 364, height: 170 };
  const placed = settle(line, [wheel], small);
  const covered =
    Math.max(0, Math.min(placed.x + placed.width, wheel.x + wheel.width) - Math.max(placed.x, wheel.x)) *
    Math.max(0, Math.min(placed.y + placed.height, wheel.y + wheel.height) - Math.max(placed.y, wheel.y));
  assert.ok(covered < line.width * line.height, "it covers less than it did on the spot");
});

// ---- the microphone's reach ----
const ORIGIN = "https://lifeflowweb.com";
test("the wheel and timeline windows can't list audio devices after a tap, only the skyling's own page can", () => {
  const g = createMicGate({ origin: ORIGIN });
  g.arm();
  assert.equal(g.check("media", ORIGIN, { mediaType: "audio" }, `${ORIGIN}/desktop/wheel?size=large`), false);
  assert.equal(g.check("media", ORIGIN, { mediaType: "audio" }, `${ORIGIN}/desktop/timeline`), false);
  assert.equal(g.check("media", ORIGIN, { mediaType: "audio" }, undefined), false, "a check with no page is refused");
  assert.equal(g.check("media", ORIGIN, { mediaType: "audio" }, "https://evil.example/desktop/skyling"), false);
  assert.equal(g.check("media", ORIGIN, { mediaType: "audio" }, `${ORIGIN}/desktop/skyling`), true);
});

test("the grant ends when the call hangs up, not only after its few seconds", () => {
  const g = createMicGate({ origin: ORIGIN });
  g.arm();
  assert.equal(g.check("media", ORIGIN, { mediaType: "audio" }, `${ORIGIN}/desktop/skyling`), true);
  g.disarm();
  assert.equal(g.isArmed(), false);
  assert.equal(g.check("media", ORIGIN, { mediaType: "audio" }, `${ORIGIN}/desktop/skyling`), false);
  assert.equal(g.request("media", { mediaTypes: ["audio"], requestingUrl: `${ORIGIN}/desktop/skyling` }, `${ORIGIN}/desktop/skyling`), false);
});
