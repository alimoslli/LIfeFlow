"use strict";
// "Fix screen permission" (owner's yes, 2026-12-03): the menu item, the reset, the ask, the pane and the note, with every outside piece faked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createFixPermission, FIX_NOTE, FIX_LABEL, PANE, BUNDLE_ID } = require("../../src/fix-permission.cjs");

const make = (platform = "darwin") => {
  const log = [];
  const fix = createFixPermission({
    platform,
    execFile: (cmd, args, cb) => (log.push(["exec", cmd, args]), cb(null)),
    desktopCapturer: { getSources: async (o) => (log.push(["capture", o.types]), []) },
    shell: { openExternal: async (u) => void log.push(["open", u]) },
    say: (n) => log.push(["say", n]),
  });
  return { fix, log };
};

test("resets the entry with fixed arguments, asks again, opens the pane, then says what to do, in that order", async () => {
  const { fix, log } = make();
  assert.equal(await fix(), true);
  assert.deepEqual(log, [
    ["exec", "/usr/bin/tccutil", ["reset", "ScreenCapture", "com.lifeflow.desktop"]],
    ["capture", ["screen"]],
    ["open", "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture"],
    ["say", "Turn LifeFlow on in the list, then quit and reopen LifeFlow."],
  ]);
  assert.equal(BUNDLE_ID, "com.lifeflow.desktop");
  assert.equal(PANE.startsWith("x-apple.systempreferences:"), true);
  assert.equal(FIX_NOTE, "Turn LifeFlow on in the list, then quit and reopen LifeFlow.");
});

test("does nothing off a Mac", async () => {
  const { fix, log } = make("linux");
  assert.equal(await fix(), false);
  assert.deepEqual(log, []);
});

test("the menu has the item wired to the fix, and a failed look offers it", () => {
  const main = fs.readFileSync(path.join(__dirname, "../../src/main.cjs"), "utf8");
  const look = fs.readFileSync(path.join(__dirname, "../../src/look.cjs"), "utf8");
  assert.equal(FIX_LABEL, "Fix screen permission");
  assert.match(main, /label: FIX_LABEL[^\n]*look\.fixScreenPermission\(\)/);
  assert.match(look, /buttons: \[FIX_LABEL, "OK"\]/);
  assert.doesNotMatch(main + look + FIX_NOTE, /\bassistant\b/i);
});
