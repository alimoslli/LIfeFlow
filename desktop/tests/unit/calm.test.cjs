"use strict";
// LifeFlow for Mac's calm rules (calm.cjs), without a screen: what shows by default, how each window sits, what a link may say.
const test = require("node:test");
const assert = require("node:assert/strict");
const { CALM_VERSION, firstRunPatch, calmPatch, startupPatch, windowSetup, parseShowLink, HIDDEN_NOTE } = require("../../src/calm.cjs");

test("a new install shows the skyling alone: no wheel, no timeline, no box; kept on top, starting at login, with the one hint", () => {
  const p = firstRunPatch({});
  assert.equal(p.skyling, true);
  assert.equal(p.box, false);
  assert.equal(p.keepOnTop, true);
  assert.equal(p.wantLogin, true, "start at login is on by default for a new install");
  assert.equal(p.hintPending, true);
  assert.equal(p.wheel, undefined);
  assert.equal(p.timeline, undefined);
  assert.equal(firstRunPatch({ introduced: true }), null, "a first run happens once");
});

test("an install that turned the wheel and the timeline on by itself has them turned off once, and the skyling stays", () => {
  const old = { introduced: true, skyling: true, wheel: true, timeline: true, hintPending: false };
  const p = startupPatch(old);
  assert.deepEqual(p, { calm: CALM_VERSION, wheel: false, timeline: false, box: false, keepOnTop: true });
  assert.equal(startupPatch({ ...old, ...p }), null, "only once: a box the person turns on afterwards stays");
  assert.equal(calmPatch({}), null, "a new install is handled by the first run");
  // a person who had already turned keep-on-top off keeps that
  assert.equal(calmPatch({ introduced: true, keepOnTop: false }).keepOnTop, false);
});

test("the skyling floats above other apps by default; the box is not on top (its desktop level is desktop-level.cjs); both follow the person to every desktop", () => {
  assert.deepEqual(windowSetup("skyling", {}), { alwaysOnTop: true, level: "floating", allWorkspaces: true, overFullScreen: true });
  const box = windowSetup("box", {});
  assert.equal(box.alwaysOnTop, false, "other apps cover the box");
  assert.equal(box.level, null);
  assert.equal(box.allWorkspaces, true, "visible on every desktop");
  assert.equal(box.overFullScreen, false);
  assert.equal(windowSetup("box", { keepOnTop: true }).alwaysOnTop, false, "keep-on-top is the skyling's switch only");
});

test('"Keep <name> on top" off lets other apps cover the skyling, and it stays on every desktop', () => {
  const s = windowSetup("skyling", { keepOnTop: false });
  assert.equal(s.alwaysOnTop, false);
  assert.equal(s.level, null);
  assert.equal(s.allWorkspaces, true);
  assert.equal(s.overFullScreen, false);
});

test("a show link: only the exact host, the three known names, each once, with exactly 1 or 0", () => {
  assert.deepEqual(parseShowLink("lifeflow://show?skyling=1&box=1"), { skyling: true, box: true });
  assert.deepEqual(parseShowLink("lifeflow://show?skyling=0"), { skyling: false });
  assert.deepEqual(parseShowLink("lifeflow://show?top=1&box=0"), { keepOnTop: true, box: false });
  // unknown names are ignored, known ones still count
  assert.deepEqual(parseShowLink("lifeflow://show?skyling=1&url=https://evil.example&page=/login"), { skyling: true });
  // values must be exact
  assert.equal(parseShowLink("lifeflow://show?skyling=true"), null);
  assert.equal(parseShowLink("lifeflow://show?skyling=2"), null);
  assert.equal(parseShowLink("lifeflow://show?skyling="), null);
  assert.equal(parseShowLink("lifeflow://show?skyling=1&skyling=0"), null, "a name twice is not guessed at");
  assert.deepEqual(parseShowLink("lifeflow://show?skyling=yes&box=1"), { box: true });
  // not the host, the scheme, a path, or credentials
  assert.equal(parseShowLink("lifeflow://auth?skyling=1"), null);
  assert.equal(parseShowLink("lifeflow://show/evil?skyling=1"), null);
  assert.equal(parseShowLink("https://show?skyling=1"), null);
  assert.equal(parseShowLink("lifeflow://user:pw@show?skyling=1"), null);
  assert.equal(parseShowLink("lifeflow://show"), null);
  assert.equal(parseShowLink("not a url"), null);
  assert.equal(parseShowLink(undefined), null);
});

test("a show link carries nothing that could open or navigate: its answer holds only the three booleans", () => {
  const got = parseShowLink("lifeflow://show?skyling=1&box=1&top=1&next=https://x.example&open=/jarvis");
  assert.deepEqual(Object.keys(got).sort(), ["box", "keepOnTop", "skyling"]);
  for (const v of Object.values(got)) assert.equal(typeof v, "boolean");
});

test("the once-only words say how a hidden window comes back, in plain words", () => {
  assert.match(HIDDEN_NOTE, /Open LifeFlow again/);
  assert.match(HIDDEN_NOTE, /Settings/);
  assert.match(HIDDEN_NOTE, /On your Mac/);
  assert.match(HIDDEN_NOTE, /right-click the skyling/);
});
