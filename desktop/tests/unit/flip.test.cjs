"use strict";
// Where the skyling stands and which way its bubble opens (owner, 2026-12-02): pure geometry, no screen.
const test = require("node:test");
const assert = require("node:assert/strict");
const g = require("../../src/geometry.cjs");

const AREA = { x: 0, y: 25, width: 1440, height: 800 };
const SIZE = { width: 380, height: 560 };
const R = { side: "right", vertical: "up" };
const inside = (r, a) => r.x >= a.x && r.y >= a.y && r.x + r.width <= a.x + a.width && r.y + r.height <= a.y + a.height;

test("the character stays exactly where it was when the window flips, so a flip can never flip back", () => {
  // dropped with its character at x 100, y 500: left half, lower half
  const start = g.skylingWindow({ x: 100, y: 500, width: 124, height: 124 }, R, SIZE);
  const placed = g.placeSkyling(start, R, AREA, [], SIZE);
  assert.deepEqual(placed.orient, { side: "left", vertical: "up" });
  assert.deepEqual(placed.footprint, { x: 100, y: 500, width: 124, height: 124 });
  // dropping it again where it stands changes nothing
  const again = g.placeSkyling(placed.bounds, placed.orient, AREA, [], SIZE);
  assert.deepEqual(again.orient, placed.orient);
  assert.deepEqual(again.bounds, placed.bounds);
});

test("left half: the bubble opens to its right; right half: to its left; top: below it; bottom: above it", () => {
  const at = (x, y) => g.placeSkyling(g.skylingWindow({ x, y, width: 124, height: 124 }, R, SIZE), R, AREA, [], SIZE).orient;
  assert.deepEqual(at(60, 600), { side: "left", vertical: "up" });
  assert.deepEqual(at(1200, 600), { side: "right", vertical: "up" });
  assert.deepEqual(at(60, 40), { side: "left", vertical: "down" });
  assert.deepEqual(at(1200, 40), { side: "right", vertical: "down" });
});

test("it reaches every corner and the top, and the whole window (so the bubble) stays inside the work area", () => {
  for (const [x, y] of [
    [0, 25],
    [1316, 25],
    [0, 701],
    [1316, 701],
    [700, 25],
    [-300, -300],
    [3000, 3000],
  ]) {
    const p = g.placeSkyling(g.skylingWindow({ x, y, width: 124, height: 124 }, R, SIZE), R, AREA, [], SIZE);
    assert.ok(inside(p.bounds, AREA), `window inside at ${x},${y}: ${JSON.stringify(p.bounds)}`);
    assert.ok(inside(p.footprint, AREA), `character inside at ${x},${y}`);
  }
  // at the top it stands at the window's top, so the character itself touches the top margin
  const top = g.placeSkyling(g.skylingWindow({ x: 700, y: 25, width: 124, height: 124 }, R, SIZE), R, AREA, [], SIZE);
  assert.equal(top.orient.vertical, "down");
  assert.equal(top.footprint.y, AREA.y + g.SKYLING_MARGIN);
});

test("the bubble's room (the window minus the character's box) is on the open side and inside the screen", () => {
  for (const orient of [
    { side: "left", vertical: "down" },
    { side: "right", vertical: "up" },
  ]) {
    const fp = { x: orient.side === "left" ? 20 : 1296, y: orient.vertical === "down" ? 40 : 640, width: 124, height: 124 };
    const p = g.placeSkyling(g.skylingWindow(fp, orient, SIZE), orient, AREA, [], SIZE);
    const w = p.bounds;
    const f = p.footprint;
    // the bubble sits in the window on the side away from the character's edge: below it when it stands at the top, above it when it stands at the bottom
    const bubble =
      p.orient.vertical === "down"
        ? { x: w.x, y: f.y + f.height, width: w.width, height: w.y + w.height - (f.y + f.height) }
        : { x: w.x, y: w.y, width: w.width, height: f.y - w.y };
    assert.ok(inside(bubble, AREA));
    assert.ok(bubble.height > 300, "room for an answer");
    assert.ok(
      !(bubble.x < f.x + f.width && f.x < bubble.x + bubble.width && bubble.y < f.y + f.height && f.y < bubble.y + bubble.height),
      "never over the character",
    );
  }
});

test("it keeps clear of the day box", () => {
  const box = { x: 16, y: 41, width: 364, height: 382 };
  const p = g.placeSkyling(g.skylingWindow({ x: 100, y: 100, width: 124, height: 124 }, R, SIZE), R, AREA, [box], SIZE);
  const f = p.footprint;
  assert.ok(!(f.x < box.x + box.width && box.x < f.x + f.width && f.y < box.y + box.height && box.y < f.y + f.height));
});
