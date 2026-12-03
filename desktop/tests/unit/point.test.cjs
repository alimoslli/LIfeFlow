"use strict";
// Pointing and look now (owner's yes, 2026-12-03): the mapping of a point to the screen, the pointer's glide, and the look-now state, with no Electron.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { REST, step } = require("../../src/look-state.cjs");
const { createPointer, mapPoint, frameOf, cropFrame, footprintBeside } = require("../../src/point.cjs");
const { skylingFootprint, insideSomeArea, ORIENT_DEFAULT } = require("../../src/geometry.cjs");

const DISPLAY = { x: 0, y: 0, width: 1440, height: 900 };

test("a point on the whole screen lands at that fraction of the display, offset by where the display is", () => {
  assert.deepEqual(mapPoint(frameOf(DISPLAY), { x: 0.5, y: 0.5 }), { x: 720, y: 450 });
  assert.deepEqual(mapPoint(frameOf({ x: 1440, y: -200, width: 1000, height: 800 }), { x: 0.25, y: 0.5 }), { x: 1690, y: 200 });
});

test("a point in a circled part goes back through the part's box", () => {
  // the part is the 720 x 450 box at (360, 225) of a 1440 x 900 picture
  const crop = cropFrame(DISPLAY, { x: 360, y: 225, width: 720, height: 450 }, { width: 1440, height: 900 });
  assert.deepEqual(mapPoint(crop, { x: 0, y: 0 }), { x: 360, y: 225 });
  assert.deepEqual(mapPoint(crop, { x: 1, y: 1 }), { x: 1080, y: 675 });
  assert.deepEqual(mapPoint(crop, { x: 0.5, y: 0.5 }), { x: 720, y: 450 });
  // a retina picture is twice the points: the same fractions
  const retina = cropFrame(DISPLAY, { x: 720, y: 450, width: 1440, height: 900 }, { width: 2880, height: 1800 });
  assert.deepEqual(mapPoint(retina, { x: 0.5, y: 0.5 }), { x: 720, y: 450 });
});

test("a point outside the picture, or not a number, is dropped: never clamped into place, never a guess", () => {
  const f = frameOf(DISPLAY);
  for (const p of [
    { x: 1.01, y: 0.5 },
    { x: -0.01, y: 0.5 },
    { x: 0.5, y: 2 },
    { x: NaN, y: 0.5 },
    { x: "0.5", y: 0.5 },
    { x: 0.5 },
    null,
    undefined,
    { x: Infinity, y: 0 },
  ])
    assert.equal(mapPoint(f, p), null, JSON.stringify(p));
  assert.equal(mapPoint(null, { x: 0.5, y: 0.5 }), null, "no picture, no point");
});

test("a point right at the edge is kept just inside the display so the ring is whole", () => {
  const f = frameOf(DISPLAY);
  assert.deepEqual(mapPoint(f, { x: 0, y: 0 }), { x: 6, y: 6 });
  assert.deepEqual(mapPoint(f, { x: 1, y: 1 }), { x: 1434, y: 894 });
});

test("the skyling stands beside the spot, wholly inside the usable area, and clear of the day box", () => {
  const area = { x: 0, y: 25, width: 1440, height: 800 };
  const spot = { x: 700, y: 400 };
  const right = footprintBeside(spot, area, []);
  assert.ok(right.x > spot.x && right.y < spot.y && right.y + right.height > spot.y, "to the right of the spot, at its height");
  // the day box on its right: it goes to the left instead
  const left = footprintBeside(spot, area, [{ x: 720, y: 300, width: 364, height: 382 }]);
  assert.ok(left.x + left.width < spot.x);
  // every place, including the corners and the edges, keeps the whole character on the screen and off the spot
  for (const x of [6, 300, 720, 1434]) {
    for (const y of [31, 400, 819]) {
      const fp = footprintBeside({ x, y }, area, []);
      assert.ok(insideSomeArea(fp, [area]), `inside at ${x},${y}`);
      const covers = x >= fp.x && x <= fp.x + fp.width && y >= fp.y && y <= fp.y + fp.height;
      assert.equal(covers, false, `never on the spot at ${x},${y}`);
    }
  }
});

// a fake window and overlay, to watch what the pointer does to them
function fakeWindow(bounds) {
  const w = {
    bounds: { ...bounds },
    sent: [],
    opacity: 1,
    steps: [],
    destroyed: false,
    __orient: { ...ORIENT_DEFAULT },
    isDestroyed: () => w.destroyed,
    getBounds: () => ({ ...w.bounds }),
    setBounds: (b) => ((w.bounds = { ...w.bounds, ...b }), w.steps.push({ ...b })),
    setOpacity: (o) => (w.opacity = o),
    webContents: { send: (channel, payload) => w.sent.push([channel, payload]) },
  };
  return w;
}
const FAST = { holdMs: 60, glideMs: 48, stepMs: 8, fadeMs: 16, releaseMs: 5 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function rig(extra = {}) {
  const sky = fakeWindow({ x: 1040, y: 255, width: 380, height: 560 });
  const overlay = fakeWindow({ x: 0, y: 0, ...DISPLAY });
  const area = { x: 0, y: 25, width: 1440, height: 875 };
  let frame = frameOf(DISPLAY);
  const pointer = createPointer({ sky: () => sky, overlay: () => overlay, frame: () => frame, areaOf: () => area, othersOf: () => [] }, { ...FAST, ...extra });
  return { sky, overlay, pointer, setFrame: (f) => (frame = f) };
}

test("a point rings the spot, gives the pose, glides the window in a straight line, holds, then goes home to exactly where it was", async () => {
  const { sky, overlay, pointer } = rig();
  const home = sky.getBounds();
  const r = pointer.point({ x: 0.25, y: 0.5, label: "Submit", reduced: false });
  assert.equal(r.ok, true);
  const standing = overlay.sent[0][1].skyling;
  assert.deepEqual(overlay.sent[0], ["lf:point", { x: 360, y: 450, label: "Submit", reduced: false, skyling: standing }]);
  assert.ok(standing.x > 360, "where it stands is sent, so the words keep clear of it");
  // the spot is to its left, so it points left
  assert.deepEqual(sky.sent[0], ["lf:point-pose", { on: true, toward: "left" }]);
  assert.equal(sky.__pointing, true, "marked, so a drop or a remembered place never sees this move");
  await wait(40);
  // a glide: several steps, each on the straight line between home and the target, never a jump (and the size never changes)
  assert.ok(sky.steps.length >= 3, `glided in steps: ${sky.steps.length}`);
  const last = sky.steps.at(-1);
  const first = sky.steps[0];
  const t = (s) => (s.x - home.x) / (last.x - home.x);
  const line = (s) => home.y + (last.y - home.y) * t(s);
  for (const s of sky.steps) assert.ok(Math.abs(s.y - line(s)) <= 2, "on a straight line");
  assert.ok(first.x !== home.x || first.y !== home.y);
  assert.equal(sky.bounds.width, home.width);
  await wait(120);
  // after the hold it went home, the ring went, the pose ended, and it is exactly where it was
  assert.deepEqual(sky.getBounds(), home);
  assert.deepEqual(overlay.sent.at(-1), ["lf:point", null]);
  assert.deepEqual(sky.sent.at(-1), ["lf:point-pose", { on: false }]);
  assert.equal(pointer.isPointing(), false);
  await wait(30);
  assert.equal(sky.__pointing, false);
});

test("every place it stands keeps the character wholly on the screen, at any spot", async () => {
  const area = { x: 0, y: 25, width: 1440, height: 875 };
  for (const [x, y] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
    [0.5, 0.5],
  ]) {
    const { sky, pointer } = rig();
    assert.equal(pointer.point({ x, y, reduced: false }).ok, true);
    await wait(80);
    assert.ok(insideSomeArea(skylingFootprint(sky.getBounds(), sky.__orient), [area]), `inside for ${x},${y}`);
    pointer.end({ instant: true });
  }
});

test("a point outside the picture is dropped: nothing is drawn and the skyling never moves", () => {
  const { sky, overlay, pointer } = rig();
  const home = sky.getBounds();
  const r = pointer.point({ x: 1.4, y: 0.2, reduced: false });
  assert.equal(r.ok, false);
  assert.match(r.reason, /isn't on the picture/);
  assert.equal(overlay.sent.length, 0);
  assert.equal(sky.sent.length, 0);
  assert.deepEqual(sky.getBounds(), home);
  assert.equal(sky.__pointing, undefined);
  assert.equal(pointer.stats.dropped, 1);
});

test("with no picture or no look open there is nothing to point at", () => {
  const sky = fakeWindow({ x: 0, y: 0, width: 380, height: 560 });
  const none = createPointer({ sky: () => sky, overlay: () => null, frame: () => null, areaOf: () => DISPLAY, othersOf: () => [] });
  assert.equal(none.point({ x: 0.5, y: 0.5 }).ok, false);
  assert.equal(sky.sent.length, 0);
});

test("a new point replaces the old one: one ring at a time, and home stays the real home", async () => {
  const { sky, overlay, pointer } = rig({ holdMs: 400 });
  const home = sky.getBounds();
  pointer.point({ x: 0.2, y: 0.3, reduced: false });
  await wait(30);
  pointer.point({ x: 0.7, y: 0.6, label: "Here", reduced: false });
  assert.equal(overlay.sent.filter((m) => m[1]).length, 2, "each point is sent whole; the page shows only the newest ring");
  assert.deepEqual(pointer.home(), home, "home was set once, at the first point");
  pointer.end();
  await wait(100);
  assert.deepEqual(sky.getBounds(), home);
});

test("the call ending, Esc or a click ends it at once: home with no glide, the ring and the pose gone", () => {
  const { sky, overlay, pointer } = rig({ holdMs: 5000 });
  const home = sky.getBounds();
  pointer.point({ x: 0.5, y: 0.5, reduced: false });
  assert.equal(pointer.end({ instant: true }), true);
  assert.deepEqual(sky.getBounds(), home);
  assert.deepEqual(overlay.sent.at(-1), ["lf:point", null]);
  assert.deepEqual(sky.sent.at(-1), ["lf:point-pose", { on: false }]);
  assert.equal(pointer.end(), false, "ending twice is nothing");
});

test("reduced motion: it appears at the spot and back with a fade, never a glide", async () => {
  const { sky, pointer } = rig();
  const home = sky.getBounds();
  pointer.point({ x: 0.5, y: 0.5, reduced: true });
  await wait(30);
  assert.equal(pointer.stats.glides, 0);
  assert.equal(sky.steps.length, 1, "one jump, hidden by the fade");
  assert.notDeepEqual(sky.getBounds(), home);
  await wait(150);
  assert.deepEqual(sky.getBounds(), home);
  assert.equal(sky.opacity, 1);
  assert.equal(pointer.stats.glides, 0);
});

test("it never fights a hand: a point while the skyling is being carried is refused", () => {
  const { sky, pointer } = rig();
  sky.__dragging = true;
  assert.equal(pointer.point({ x: 0.5, y: 0.5 }).ok, false);
  assert.equal(sky.sent.length, 0);
});

test("a window that is gone is left alone", async () => {
  const { sky, pointer } = rig();
  pointer.point({ x: 0.5, y: 0.5, reduced: false });
  sky.destroyed = true;
  await wait(120);
  assert.doesNotThrow(() => pointer.end());
});

test("look now: from rest it opens a look (capture, then the glow and the note) that belongs to the call; in a look it is only one more picture", () => {
  const r = step(REST, "lookNow");
  assert.deepEqual(r.state, { voice: true, stage: "note" });
  assert.deepEqual(r.effects, ["capture", "overlay:open", "overlay:stage:note"]);
  for (const stage of ["note", "circling", "reading", "card"]) {
    const s = step({ voice: true, stage }, "lookNow");
    assert.deepEqual(s.state, { voice: true, stage });
    assert.deepEqual(s.effects, ["capture"], stage);
  }
  // when the call ends the glow goes with it, as for any look
  assert.deepEqual(step(r.state, "voiceEnded").effects, ["drop", "overlay:close"]);
});

test("pointing and looking write nothing and run nothing when idle: no file, no interval, no loop", () => {
  const src = fs.readFileSync(path.join(__dirname, "../../src/point.cjs"), "utf8");
  assert.ok(!/require\(["'](node:)?fs["']\)|writeFile|setInterval|requestAnimationFrame/.test(src));
  // the saved home place is never written by a point
  assert.ok(!/prefs/.test(src));
});

test("the windows keep the skyling's saved place while it points (the guards are in place)", () => {
  const w = fs.readFileSync(path.join(__dirname, "../../src/windows.cjs"), "utf8");
  assert.match(w, /if \(w\.__pointing\) return;/);
  assert.match(w, /win\.__dragging \|\| win\.__pointing/);
  assert.match(w, /w\.__pointing\) return;/);
});

test("a point made while the skyling is still gliding home keeps the TRUE home, not a place in mid-flight", async () => {
  const { sky, pointer } = rig({ holdMs: 5000, glideMs: 160 });
  const home = sky.getBounds();
  pointer.point({ x: 0.25, y: 0.5, reduced: false });
  await wait(220);
  pointer.end(); // starts the glide home (160 ms)
  await wait(50);
  assert.notDeepEqual(sky.getBounds(), home, "still on its way");
  pointer.point({ x: 0.7, y: 0.3, reduced: false });
  assert.deepEqual(pointer.home(), home, "home is the real home");
  pointer.end();
  await wait(300);
  assert.deepEqual(sky.getBounds(), home);
});

test("the same during the reduced-motion fade home", async () => {
  const { sky, pointer } = rig({ holdMs: 5000, fadeMs: 80 });
  const home = sky.getBounds();
  pointer.point({ x: 0.25, y: 0.5, reduced: true });
  await wait(150);
  pointer.end();
  await wait(20);
  pointer.point({ x: 0.6, y: 0.6, reduced: true });
  assert.deepEqual(pointer.home(), home);
  pointer.end();
  await wait(250);
  assert.deepEqual(sky.getBounds(), home);
});

test("a point is only drawn on a picture from the last two minutes", () => {
  let t = 1_000_000;
  const sky = fakeWindow({ x: 1040, y: 255, width: 380, height: 560 });
  const overlay = fakeWindow({ x: 0, y: 0, ...DISPLAY });
  const pointer = createPointer(
    { sky: () => sky, overlay: () => overlay, frame: () => frameOf(DISPLAY, undefined, 1_000_000), areaOf: () => DISPLAY, othersOf: () => [] },
    { ...FAST, now: () => t },
  );
  t = 1_000_000 + 119_000;
  assert.equal(pointer.point({ x: 0.5, y: 0.5 }).ok, true);
  pointer.end({ instant: true });
  t = 1_000_000 + 121_000;
  const old = pointer.point({ x: 0.5, y: 0.5 });
  assert.equal(old.ok, false);
  assert.match(old.reason, /too old/);
});

test("a look that cannot take its picture drops the old one and says so (source guard)", () => {
  const src = fs.readFileSync(path.join(__dirname, "../../src/look.cjs"), "utf8");
  assert.match(src, /lookNowFailed = true;\s*[\s\S]*?shot = null;/);
  assert.match(src, /if \(lookNowFailed \|\| !shot \|\| !state\.voice\)/);
  assert.match(src, /if \(wasOpen\) pulseGlow\(\)/);
});
