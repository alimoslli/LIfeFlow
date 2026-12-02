"use strict";
// Live voice and the widget shape, without a screen or a microphone.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createMicGate } = require("../../src/mic.cjs");
const { WIDGET_RADIUS } = require("../../src/geometry.cjs");

const ORIGIN = "https://lifeflowweb.com";
const ask = (g, over = {}, page = `${ORIGIN}/desktop/skyling`) =>
  g.request("media", { mediaTypes: ["audio"], requestingUrl: `${ORIGIN}/desktop/skyling`, ...over }, page);

test("the microphone is refused until the person taps the mic, then allowed once, for audio only", () => {
  let t = 1000;
  const g = createMicGate({ origin: ORIGIN, now: () => t });
  assert.equal(ask(g), false, "no tap, no microphone");
  g.arm();
  assert.equal(ask(g, { mediaTypes: ["audio", "video"] }), false, "never the camera");
  assert.equal(ask(g, { mediaTypes: ["video"] }), false);
  assert.equal(ask(g, {}, `${ORIGIN}/desktop/wheel`), false, "only the skyling's own window");
  assert.equal(ask(g, { requestingUrl: "https://evil.example/desktop/skyling" }, "https://evil.example/desktop/skyling"), false, "only the pinned origin");
  assert.equal(ask(g), true, "after the tap, audio for the skyling's window");
  assert.equal(ask(g), false, "once per tap");
  g.arm();
  t += 16_000;
  assert.equal(ask(g), false, "a tap is good for 15 seconds");
});

test("a call hanging up ends its own grant, but never one armed for the next look and not used yet (a quick second ⌥ Z)", () => {
  const g = createMicGate({ origin: ORIGIN, now: () => 1000 });
  g.arm();
  assert.equal(ask(g), true);
  g.release(); // the call that used it hangs up
  assert.equal(ask(g), false);
  assert.equal(g.isArmed(), false, "its grant is over");
  // the next look arms; the first call's hang-up arrives a moment later
  g.arm();
  g.release();
  assert.equal(g.isArmed(), true, "the new look's grant survives the old call's hang-up");
  assert.equal(ask(g), true);
});

test("every other permission stays refused, tap or not", () => {
  const g = createMicGate({ origin: ORIGIN });
  g.arm();
  for (const p of ["geolocation", "notifications", "clipboard-read", "display-capture", "midi", "camera", "openExternal", "fullscreen"])
    assert.equal(g.request(p, { mediaTypes: ["audio"], requestingUrl: `${ORIGIN}/desktop/skyling` }, `${ORIGIN}/desktop/skyling`), false, p);
  assert.equal(g.check("geolocation", ORIGIN, {}), false);
  assert.equal(g.check("media", ORIGIN, { mediaType: "video" }), false);
  assert.equal(g.check("media", "https://evil.example", { mediaType: "audio" }), false);
  assert.equal(g.check("media", ORIGIN, { mediaType: "audio" }, `${ORIGIN}/desktop/skyling`), true, "audio device checks pass only while armed");
  g.disarm();
  assert.equal(g.check("media", ORIGIN, { mediaType: "audio" }), false);
});

test("the build says why it wants the microphone, in plain words, and is entitled to it", () => {
  const pkg = require("../../package.json");
  const why = pkg.build.mac.extendInfo.NSMicrophoneUsageDescription;
  assert.match(why, /microphone/i);
  assert.doesNotMatch(why, /[\u2014\u2013]/);
  const plist = fs.readFileSync(path.join(__dirname, "../../build/entitlements.mac.plist"), "utf8");
  assert.match(plist, /com\.apple\.security\.device\.audio-input/);
  assert.equal(pkg.build.mac.entitlements, "build/entitlements.mac.plist");
});

test("one corner radius: the window's CSS and the shell agree, and no inset frame is drawn inside a widget", () => {
  const css = fs.readFileSync(path.join(__dirname, "../../../src/components/desktop/desktop.css"), "utf8");
  assert.match(css, new RegExp(`--lf-widget-r:\\s*${WIDGET_RADIUS}px`));
  assert.doesNotMatch(css, /\.lf-desk-window\s*\{[^}]*box-shadow/, "the window itself carries no frame; the edge is one hairline over the content");
  assert.equal((css.match(/border-radius:\s*\d+px/g) ?? []).filter((r) => !/(2px|4px|12px)/.test(r)).length, 0, "no second window radius");
});
