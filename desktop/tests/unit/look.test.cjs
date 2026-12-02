"use strict";
// The skyling sees your screen (owner's yes, 2026-12-02): the state machine and the pixel arithmetic, with no Electron and no screen.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { REST, step } = require("../../src/look-state.cjs");
const crop = require("../../src/look-crop.cjs");

const run = (events) => {
  let state = REST;
  const log = [];
  for (const e of events) {
    const r = step(state, e);
    state = r.state;
    log.push(...r.effects);
  }
  return { state, log };
};

test("nothing happens from rest except a call: no capture, no overlay, no call", () => {
  for (const e of ["lassoDone", "lassoCancel", "readDone", "cardClosed", "voiceEnded", "escape", "unknown"]) {
    const r = step(REST, e);
    assert.deepEqual(r.state, REST, e);
    assert.deepEqual(r.effects, [], e);
  }
});

test("⌥ Z calls it: one capture first, then the overlay, the glow and the note, then the call", () => {
  const r = step(REST, "call");
  assert.deepEqual(r.state, { voice: true, stage: "note" });
  assert.deepEqual(r.effects, ["capture", "overlay:open", "overlay:stage:note", "voice:start"]);
  assert.equal(r.effects.filter((e) => e === "capture").length, 1);
});

test("⌥ Z again ends it, and the picture is dropped with it", () => {
  const { state, log } = run(["call", "call"]);
  assert.deepEqual(state, REST);
  assert.deepEqual(log.slice(-3), ["voice:stop", "drop", "overlay:close"]);
});

test("Esc ends a look from anywhere, with the picture dropped and the overlay gone", () => {
  for (const before of [["call"], ["call", "circle"], ["call", "circle", "lassoDone"], ["circle"], ["call", "circle", "lassoDone", "readDone"]]) {
    const { state, log } = run([...before, "escape"]);
    assert.deepEqual(state, REST, before.join());
    assert.ok(log.includes("drop") && log.includes("overlay:close"), before.join());
  }
});

test("the call ending takes the glow and the note away at once, and the picture with them", () => {
  const { state, log } = run(["call", "voiceEnded"]);
  assert.deepEqual(state, REST);
  assert.deepEqual(log.slice(-2), ["drop", "overlay:close"]);
});

test("a lasso or a card in view outlives the call, and the picture is dropped only when the look is over", () => {
  let r = run(["call", "circle", "voiceEnded"]);
  assert.deepEqual(r.state, { voice: false, stage: "circling" });
  assert.ok(!r.log.includes("drop"));
  r = run(["call", "circle", "lassoDone", "readDone", "voiceEnded"]);
  assert.deepEqual(r.state, { voice: false, stage: "card" });
  assert.ok(!r.log.includes("drop"));
  r = run(["call", "circle", "lassoDone", "readDone", "voiceEnded", "cardClosed"]);
  assert.deepEqual(r.state, REST);
  assert.deepEqual(r.log.slice(-2), ["drop", "overlay:close"]);
});

test("circling from the menu starts a look with no call at all", () => {
  const r = step(REST, "circle");
  assert.deepEqual(r.state, { voice: false, stage: "circling" });
  assert.deepEqual(r.effects, ["capture", "overlay:open", "overlay:stage:circling"]);
  assert.ok(!r.effects.includes("voice:start"));
  // cancelling the loop with no call ends the look
  assert.deepEqual(run(["circle", "lassoCancel"]).state, REST);
});

test("cancelling a loop during a call goes back to the note; one card at a time", () => {
  assert.deepEqual(run(["call", "circle", "lassoCancel"]).state, { voice: true, stage: "note" });
  // a card is closed back to the note while the call is open; a new circle replaces a card
  const { state } = run(["call", "circle", "lassoDone", "readDone", "circle"]);
  assert.deepEqual(state, { voice: true, stage: "circling" });
  assert.deepEqual(run(["call", "circle", "lassoDone", "readDone", "cardClosed"]).state, { voice: true, stage: "note" });
});

test("a new call while a card is up (no call open) replaces the card instead of stacking", () => {
  const { state, log } = run(["circle", "lassoDone", "readDone", "call"]);
  assert.deepEqual(state, { voice: true, stage: "note" });
  assert.ok(log.slice(-5).includes("overlay:reset"));
  assert.equal(log.slice(log.lastIndexOf("overlay:reset")).filter((e) => e === "overlay:open").length, 0);
});

test("a loop is only drawn while circling", () => {
  assert.deepEqual(step({ voice: true, stage: "note" }, "lassoDone").effects, []);
  assert.deepEqual(step({ voice: true, stage: "note" }, "readDone").effects, []);
});

// ---- pixels

const bgra = (w, h, fill) => {
  const b = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    b[i * 4] = fill[0];
    b[i * 4 + 1] = fill[1];
    b[i * 4 + 2] = fill[2];
    b[i * 4 + 3] = 255;
  }
  return b;
};
const px = (b, w, x, y) => [...b.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)];

test("the long side is at most 1280 and a picture is never made larger", () => {
  assert.deepEqual(crop.fitLongSide(2880, 1800), { width: 1280, height: 800 });
  assert.deepEqual(crop.fitLongSide(1000, 500), { width: 1000, height: 500 });
  assert.deepEqual(crop.fitLongSide(0, 0), { width: 0, height: 0 });
});

test("everything outside the loop is plain white; inside is untouched", () => {
  const w = 100;
  const h = 80;
  const b = bgra(w, h, [10, 20, 30]);
  // a triangle
  const loop = [
    { x: 50, y: 10 },
    { x: 90, y: 70 },
    { x: 10, y: 70 },
  ];
  crop.whiteOutside(b, w, h, loop);
  // far corners and the strip above the triangle's tip are white
  for (const [x, y] of [
    [0, 0],
    [99, 0],
    [0, 79],
    [99, 79],
    [50, 5],
    [5, 60],
    [95, 60],
  ])
    assert.deepEqual(px(b, w, x, y), [255, 255, 255, 255], `outside ${x},${y}`);
  // the middle of the triangle keeps its colour
  for (const [x, y] of [
    [50, 40],
    [50, 60],
    [30, 65],
    [70, 65],
  ])
    assert.deepEqual(px(b, w, x, y), [10, 20, 30, 255], `inside ${x},${y}`);
});

test("a loop with a bite out of it (two stretches inside on one row) whites the bite", () => {
  const w = 60;
  const h = 40;
  const b = bgra(w, h, [1, 2, 3]);
  // a U shape: the gap between its arms is outside
  const loop = [
    { x: 5, y: 5 },
    { x: 20, y: 5 },
    { x: 20, y: 25 },
    { x: 40, y: 25 },
    { x: 40, y: 5 },
    { x: 55, y: 5 },
    { x: 55, y: 35 },
    { x: 5, y: 35 },
  ];
  crop.whiteOutside(b, w, h, loop);
  assert.deepEqual(px(b, w, 30, 15), [255, 255, 255, 255]); // the bite
  assert.deepEqual(px(b, w, 10, 15), [1, 2, 3, 255]); // the left arm
  assert.deepEqual(px(b, w, 48, 15), [1, 2, 3, 255]); // the right arm
  assert.deepEqual(px(b, w, 30, 30), [1, 2, 3, 255]); // the base
});

test("the box of a loop stays inside the picture, and a click or a line is no loop", () => {
  assert.deepEqual(
    crop.loopRect(
      [
        { x: -20, y: 10 },
        { x: 50, y: 10 },
        { x: 30, y: 400 },
      ],
      100,
      80,
    ),
    { x: 0, y: 10, width: 50, height: 70 },
  );
  assert.equal(crop.loopRect([{ x: 1, y: 1 }], 100, 80), null);
  assert.equal(
    crop.loopRect(
      [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 80, y: 0 },
      ],
      100,
      80,
    ),
    null,
  );
});

test("points from a page are numbers inside sane bounds or refused", () => {
  assert.equal(crop.cleanLoop([{ x: 1, y: 2 }]), null);
  assert.equal(
    crop.cleanLoop([
      { x: 1, y: 2 },
      { x: "3", y: 4 },
      { x: 5, y: 6 },
    ]),
    null,
  );
  assert.equal(crop.cleanLoop(new Array(5000).fill({ x: 1, y: 1 })), null);
  assert.equal(crop.cleanLoop("x"), null);
  assert.equal(
    crop.cleanLoop([
      { x: 1, y: 2 },
      { x: 3, y: 4 },
      { x: 5, y: 6 },
    ]).length,
    3,
  );
});

test("the picture is never written: the shell's look code never touches the file system", () => {
  for (const f of ["look.cjs", "look-state.cjs", "look-crop.cjs"]) {
    const src = fs.readFileSync(path.join(__dirname, "../../src", f), "utf8");
    assert.ok(
      !/require\(["'](node:)?fs["']\)|writeFile|createWriteStream|\.writeFileSync|tmpdir|savePage|toPNG\(\)\.toString\(\)/.test(src),
      `${f} must not write files`,
    );
  }
});

test("while no look is open there is nothing running: no interval, no polling, no capture loop in the look code", () => {
  const src = fs.readFileSync(path.join(__dirname, "../../src/look.cjs"), "utf8");
  assert.equal((src.match(/setInterval|requestAnimationFrame/g) ?? []).length, 0);
});
