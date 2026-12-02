"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { make, wanted, BEHAVIOR, FALLBACK_ICON_LEVEL, RECHECK_MS } = require("../../src/desktop-level.cjs");

/** A fake Objective-C layer that records the calls in order. */
function fakeLayer({ level = 0, window = { id: "nswindow" }, iconLevel = -2147483603, throwAt } = {}) {
  const calls = [];
  let current = level;
  const step =
    (name, f) =>
    (...a) => {
      calls.push([name, ...a]);
      if (throwAt === name) throw new Error(`${name} failed`);
      return f?.(...a);
    };
  return {
    calls,
    reset: () => (current = 0),
    layer: {
      viewOf: step("viewOf", (h) => ({ view: h })),
      window: step("window", () => window),
      getLevel: step("getLevel", () => current),
      setLevel: step("setLevel", (_w, n) => (current = n)),
      setBehavior: step("setBehavior"),
      iconLevel: step("iconLevel", () => iconLevel),
    },
  };
}
function fakeWin() {
  const handlers = {};
  return {
    destroyed: false,
    isDestroyed() {
      return this.destroyed;
    },
    getNativeWindowHandle: () => "handle",
    on: (e, f) => (handlers[e] = [...(handlers[e] ?? []), f]),
    once: (e, f) => (handlers[e] = [...(handlers[e] ?? []), f]),
    emit: (e) => (handlers[e] ?? []).forEach((f) => f()),
  };
}

test("the box goes one above the desktop icons, in a fixed call order, and joins every Space", () => {
  const { layer, calls } = fakeLayer();
  const lv = make({ platform: "darwin", layer });
  assert.equal(lv.apply(fakeWin()), true);
  assert.deepEqual(
    calls.map((c) => c[0]),
    ["iconLevel", "viewOf", "window", "getLevel", "setLevel", "setBehavior"],
  );
  assert.equal(calls.find((c) => c[0] === "setLevel")[2], -2147483603 + 1);
  assert.equal(calls.find((c) => c[0] === "setBehavior")[2], BEHAVIOR);
  assert.equal(BEHAVIOR, 1 | 16 | 64, "canJoinAllSpaces | stationary | ignoresCycle");
});

test("when the level is already right it is not set again (the timer costs one read)", () => {
  const { layer, calls } = fakeLayer({ level: -2147483602 });
  make({ platform: "darwin", layer }).apply(fakeWin());
  assert.equal(calls.filter((c) => c[0] === "setLevel").length, 0);
});

test("it is applied again after show, focus and a reset by the system, and by the timer", () => {
  const f = fakeLayer();
  const { layer, calls } = f;
  const win = fakeWin();
  const realSet = global.setInterval;
  let tick;
  global.setInterval = (fn, ms) => {
    assert.equal(ms, RECHECK_MS);
    tick = fn;
    return { unref() {} };
  };
  try {
    make({ platform: "darwin", layer }).attach(win);
  } finally {
    global.setInterval = realSet;
  }
  const sets = () => calls.filter((c) => c[0] === "setLevel").length;
  assert.equal(sets(), 1, "on attach");
  for (const [name, fire] of [
    ["focus", () => win.emit("focus")],
    ["show", () => win.emit("show")],
    ["a Space change, on the timer", () => tick()],
  ]) {
    f.reset(); // macOS resets the level
    calls.length = 0;
    fire();
    assert.equal(sets(), 1, `after ${name}`);
  }
});

test("off a Mac it does nothing at all", () => {
  const { layer, calls } = fakeLayer();
  const lv = make({ platform: "linux", layer });
  const win = fakeWin();
  assert.equal(lv.apply(win), false);
  lv.attach(win);
  assert.equal(calls.length, 0);
});

test("a failing call falls back to the normal level, logs once and stops trying", () => {
  const { layer, calls } = fakeLayer({ throwAt: "setLevel" });
  const logs = [];
  const lv = make({ platform: "darwin", layer, log: (m) => logs.push(m) });
  assert.equal(lv.apply(fakeWin()), false);
  assert.equal(lv.apply(fakeWin()), false);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /normal window level/);
  const before = calls.length;
  lv.apply(fakeWin());
  assert.equal(calls.length, before, "no more calls after a failure");
});

test("no native window yet is a failure, not a crash; a destroyed window is skipped", () => {
  const logs = [];
  const none = fakeLayer({ window: null });
  assert.equal(make({ platform: "darwin", layer: none.layer, log: (m) => logs.push(m) }).apply(fakeWin()), false);
  assert.equal(logs.length, 1);
  const w = fakeWin();
  w.destroyed = true;
  const ok = fakeLayer();
  assert.equal(make({ platform: "darwin", layer: ok.layer }).apply(w), false);
  assert.equal(ok.calls.length, 0);
});

test("the icon level comes from the system, with the known number as fallback", () => {
  assert.equal(wanted(fakeLayer({ iconLevel: -100 }).layer).level, -99);
  assert.equal(wanted(fakeLayer({ throwAt: "iconLevel" }).layer).level, FALLBACK_ICON_LEVEL + 1);
});
