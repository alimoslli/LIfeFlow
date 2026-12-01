"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { makePkce, parseDeepLink } = require("../../src/pkce.cjs");
const { clampToWorkArea, cornerOf, WIDGET_SIZES, overlaps, snap, settle } = require("../../src/geometry.cjs");

test("PKCE: the challenge is the S256 hash of the verifier, and every start is new", () => {
  const a = makePkce();
  assert.equal(a.challenge, createHash("sha256").update(a.verifier).digest("base64url"));
  assert.match(a.challenge, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a.verifier, makePkce().verifier);
});

test("deep link: only lifeflow://auth with a code and a state", () => {
  assert.deepEqual(parseDeepLink("lifeflow://auth?code=abc&state=xyz"), { code: "abc", state: "xyz" });
  assert.equal(parseDeepLink("lifeflow://other?code=abc&state=xyz"), null);
  assert.equal(parseDeepLink("https://auth?code=abc&state=xyz"), null);
  assert.equal(parseDeepLink("lifeflow://auth?code=abc"), null);
  assert.equal(parseDeepLink("lifeflow://auth?code=" + "a".repeat(101) + "&state=x"), null);
  assert.equal(parseDeepLink("not a url"), null);
});

const screen = { x: 0, y: 25, width: 1440, height: 800 }; // below a 25 px menu bar
test("a window is kept inside the work area (never under the menu bar or the Dock)", () => {
  assert.deepEqual(clampToWorkArea({ x: 100, y: 0, width: 380, height: 560 }, [screen]), { x: 100, y: 25, width: 380, height: 560 });
  assert.deepEqual(clampToWorkArea({ x: 1300, y: 600, width: 380, height: 560 }, [screen]), { x: 1060, y: 265, width: 380, height: 560 });
  assert.deepEqual(clampToWorkArea({ x: -500, y: 100, width: 380, height: 560 }, [screen]), { x: 0, y: 100, width: 380, height: 560 });
});

test("it follows the display the window is mostly on, and a vanished display brings it back", () => {
  const second = { x: 1440, y: 0, width: 1920, height: 1080 };
  assert.equal(clampToWorkArea({ x: 1600, y: 100, width: 380, height: 560 }, [screen, second]).x, 1600);
  assert.equal(clampToWorkArea({ x: 1600, y: 100, width: 380, height: 560 }, [screen]).x, 1060);
});

test("a first window opens in a corner of the work area", () => {
  assert.deepEqual(cornerOf(screen, { width: 380, height: 560 }, "bottom-right"), { x: 1044, y: 249, width: 380, height: 560 });
  assert.deepEqual(cornerOf(screen, { width: 400, height: 640 }, "top-left"), { x: 16, y: 41, width: 400, height: 640 });
});

test("a packaged build ignores the address override and test mode", () => {
  const Module = require("node:module");
  const load = Module._load;
  const file = require.resolve("../../src/config.cjs");
  const withApp = (isPackaged) => {
    Module._load = (request, ...rest) => (request === "electron" ? { app: { isPackaged } } : load(request, ...rest));
    process.env.LIFEFLOW_URL = "http://evil.example";
    process.env.LIFEFLOW_TEST = "1";
    delete require.cache[file];
    try {
      return require(file);
    } finally {
      Module._load = load;
      delete require.cache[file];
    }
  };
  const packaged = withApp(true);
  assert.equal(packaged.ORIGIN, "https://lifeflowweb.com");
  assert.equal(packaged.TEST, false);
  const dev = withApp(false);
  assert.equal(dev.ORIGIN, "http://evil.example");
  assert.equal(dev.TEST, true);
});

test("widget sizes are the macOS ones", () => {
  assert.deepEqual(WIDGET_SIZES, { small: { width: 170, height: 170 }, medium: { width: 364, height: 170 }, large: { width: 364, height: 382 } });
});

test("a widget snaps to the edge margin when near it, and to the grid elsewhere", () => {
  const w = { x: 0, y: 25, width: 1440, height: 800 };
  const r = (x, y) => ({ x, y, width: 364, height: 170 });
  assert.deepEqual(snap(r(30, 60), w), { ...r(16, 41) }); // within the pull of the left and top margins
  assert.deepEqual(snap(r(1070, 625), w), r(1060, 639)); // right and bottom margins
  assert.deepEqual(snap(r(203, 307), w), r(200, 305)); // the middle: the 8 px grid from the corner
});

test("a widget never overlaps another: it steps to the nearest free side, inside the work area", () => {
  const w = { x: 0, y: 25, width: 1440, height: 800 };
  const wheel = { x: 16, y: 41, width: 364, height: 382 };
  const moved = settle({ x: 100, y: 100, width: 364, height: 170 }, [wheel], w);
  assert.equal(overlaps(moved, wheel, 12), false);
  assert.ok(moved.x >= 0 && moved.x + moved.width <= 1440 && moved.y >= 25 && moved.y + moved.height <= 825);
  // already free: unchanged
  assert.deepEqual(settle({ x: 600, y: 100, width: 364, height: 170 }, [wheel], w), { x: 600, y: 100, width: 364, height: 170 });
  // two others: clear of both
  const line = { x: 392, y: 41, width: 364, height: 170 };
  const third = settle({ x: 50, y: 50, width: 170, height: 170 }, [wheel, line], w);
  assert.equal(overlaps(third, wheel, 12) || overlaps(third, line, 12), false);
});
