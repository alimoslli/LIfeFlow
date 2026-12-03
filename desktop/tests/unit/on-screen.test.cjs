"use strict";
// The skyling can never be lost off the screen (owner's bug, 2026-12-03). Pure geometry plus windows.cjs with a mocked electron and a fake screen.
const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const g = require("../../src/geometry.cjs");

const AREA = { x: 0, y: 25, width: 1440, height: 805 };
const SIZE = { width: 380, height: 560 };
const fpOf = (b, o = g.ORIENT_DEFAULT) => g.skylingFootprint(b, o);

test("mid-drag: the character is held inside the work area, in every direction, and reaches every corner", () => {
  const start = g.defaultSkylingPlace(AREA, SIZE).bounds;
  for (const [dx, dy] of [
    [5000, 5000],
    [-5000, -5000],
    [5000, -5000],
    [-5000, 5000],
  ]) {
    const o = g.ORIENT_DEFAULT;
    const next = g.carrySkyling(start, o, dx, dy, [AREA]);
    assert.ok(g.rectInside(fpOf(next, o), AREA), `character inside after ${dx},${dy}: ${JSON.stringify(fpOf(next, o))}`);
  }
  // the top left corner is reachable exactly
  const tl = g.carrySkyling(start, g.ORIENT_DEFAULT, -5000, -5000, [AREA]);
  assert.deepEqual({ x: fpOf(tl).x, y: fpOf(tl).y }, { x: AREA.x, y: AREA.y });
  // a small step is not changed
  const small = g.carrySkyling(start, g.ORIENT_DEFAULT, -10, -10, [AREA]);
  assert.equal(small.x, start.x - 10);
  // the bubble room may hang off: the window itself can sit partly outside while the character is in
  const br = g.carrySkyling(start, g.ORIENT_DEFAULT, 5000, 5000, [AREA]);
  assert.ok(br.x + br.width <= AREA.x + AREA.width + 12 && br.y + br.height <= AREA.y + AREA.height + 12);
});

test("mid-drag with two displays: the character stays on the nearer one", () => {
  const right = { x: 1440, y: 0, width: 1920, height: 1080 };
  const start = { x: 1300, y: 300, ...SIZE };
  const next = g.carrySkyling(start, g.ORIENT_DEFAULT, 4000, 0, [AREA, right]);
  assert.ok(g.rectInside(fpOf(next), right));
  assert.ok(!g.insideSomeArea({ x: 5000, y: 5000, width: 124, height: 124 }, [AREA, right]));
});

// ---- windows.cjs with a fake electron ----
function setup({ displays, prefsFile }) {
  const written = {};
  const wins = [];
  const handlers = {};
  class FakeWindow {
    constructor(o) {
      this.b = { x: o.x, y: o.y, width: o.width, height: o.height };
      this.visible = false;
      this.sent = [];
      this.listeners = {};
      this.webContents = { send: (...a) => this.sent.push(a), on() {}, setWindowOpenHandler() {}, reloadIgnoringCache() {}, isLoading: () => false };
      this.moveOnSet = null; // simulates the system moving a window again after it is set
      wins.push(this);
    }
    getBounds() {
      return { ...this.b };
    }
    setBounds(b) {
      this.b = this.moveOnSet ? this.moveOnSet(b) : { ...b };
    }
    isVisible() {
      return this.visible;
    }
    showInactive() {
      this.visible = true;
    }
    isDestroyed() {
      return !!this.dead;
    }
    close() {
      this.dead = true;
    }
    on(ev, fn) {
      this.listeners[ev] = fn;
    }
    once() {}
    setAlwaysOnTop() {}
    setVisibleOnAllWorkspaces() {}
    setContentProtection() {}
    setIgnoreMouseEvents() {}
    invalidateShadow() {}
    loadURL() {}
  }
  const screen = {
    displays,
    getAllDisplays: () => screen.displays,
    getPrimaryDisplay: () => screen.displays[0],
    getDisplayMatching: (r) =>
      g.nearestArea(
        r,
        screen.displays.map((d) => d.workArea),
      ) &&
      screen.displays.find(
        (d) =>
          d.workArea ===
          g.nearestArea(
            r,
            screen.displays.map((x) => x.workArea),
          ),
      ),
  };
  const fake = {
    app: { isPackaged: false, getPath: () => prefsFile },
    BrowserWindow: Object.assign(FakeWindow, { fromWebContents: (wc) => wins.find((w) => w.webContents === wc) }),
    screen,
    session: { fromPartition: () => ({ setPermissionRequestHandler() {}, setPermissionCheckHandler() {} }) },
    shell: {},
    ipcMain: { on: (n, f) => (handlers[n] = f), handle: (n, f) => (handlers[n] = f) },
    systemPreferences: {},
  };
  const load = Module._load;
  Module._load = (request, ...rest) => (request === "electron" ? fake : load(request, ...rest));
  const files = ["windows", "prefs", "config", "calm", "desktop-level", "mic"].map((n) => require.resolve(`../../src/${n}.cjs`));
  files.forEach((f) => delete require.cache[f]);
  const windows = require("../../src/windows.cjs");
  const prefs = require("../../src/prefs.cjs");
  windows.registerIpc();
  const sender = (w) => ({ sender: w.webContents, senderFrame: { url: "" } });
  const done = () => {
    Module._load = load;
    files.forEach((f) => delete require.cache[f]);
  };
  return { windows, prefs, screen, handlers, sender, wins, written, done };
}

const display = (id, workArea) => ({ id, workArea });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "lf-onscreen-"));

test("the drag watchdog: no move for a moment ends the drag, places and remembers the skyling", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = setup({ displays: [display(1, AREA)], prefsFile: tmp() });
  t.after(s.done);
  const w = s.windows.create("skyling");
  w.showInactive();
  s.handlers["lf:move-by"](s.sender(w), -300, -200);
  assert.equal(w.__dragging, true);
  s.handlers["lf:move-by"](s.sender(w), -300, -200);
  t.mock.timers.tick(s.windows.DRAG_IDLE_MS - 1);
  assert.equal(w.__dragging, true, "still carried while moves keep coming");
  t.mock.timers.tick(s.windows.DRAG_IDLE_MS);
  assert.equal(w.__dragging, false, "the shell ended the drag itself");
  assert.ok(s.prefs.read().places?.["1"], "the place was remembered");
  assert.ok(g.rectInside(fpOf(w.getBounds(), w.__orient), AREA));
});

test("a drag also ends when the pointer leaves (interactive false) or the window loses focus", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = setup({ displays: [display(1, AREA)], prefsFile: tmp() });
  t.after(s.done);
  const w = s.windows.create("skyling");
  w.showInactive();
  s.handlers["lf:move-by"](s.sender(w), -50, -50);
  s.handlers["lf:interactive"](s.sender(w), false);
  assert.equal(w.__dragging, false);
  s.handlers["lf:move-by"](s.sender(w), -50, -50);
  assert.equal(w.__dragging, true);
  w.listeners.blur();
  assert.equal(w.__dragging, false);
});

test("a huge mid-drag move through the shell never takes the character off the screen", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = setup({ displays: [display(1, AREA)], prefsFile: tmp() });
  t.after(s.done);
  const w = s.windows.create("skyling");
  w.showInactive();
  for (const [dx, dy] of [
    [9000, 9000],
    [-9000, -9000],
  ]) {
    s.handlers["lf:move-by"](s.sender(w), dx, dy);
    assert.ok(g.rectInside(fpOf(w.getBounds(), w.__orient), AREA), `${dx},${dy}`);
  }
});

test("a saved place on a display that is gone is dropped and the skyling opens at the main display's corner", (t) => {
  const dir = tmp();
  fs.writeFileSync(
    path.join(dir, "prefs.json"),
    JSON.stringify({
      lastDisplay: "7",
      places: {
        7: { x: 3500, y: 5000, width: 380, height: 560, side: "left", vertical: "down" },
        1: { x: 10, y: 10, width: 380, height: 560, side: "left", vertical: "down" },
      },
    }),
  );
  const s = setup({ displays: [display(1, AREA)], prefsFile: dir });
  t.after(s.done);
  const w = s.windows.create("skyling");
  assert.ok(g.rectInside(fpOf(w.getBounds(), w.__orient), AREA));
  const p = s.prefs.read();
  assert.equal(p.lastDisplay, undefined);
  assert.deepEqual(Object.keys(p.places), ["1"]);
});

test("real bounds off the screen are corrected: on start (the system moved it) and on a display change", (t) => {
  const s = setup({ displays: [display(1, AREA), display(2, { x: 1440, y: 0, width: 1920, height: 1080 })], prefsFile: tmp() });
  t.after(s.done);
  const w = s.windows.create("skyling");
  w.showInactive();
  // the system left it mostly below the screen
  w.b = { x: 900, y: 700, ...SIZE };
  assert.equal(s.windows.rescueSkyling(), true);
  assert.ok(g.rectInside(fpOf(w.getBounds(), w.__orient), AREA));
  assert.equal(s.prefs.read().lastDisplay, "1");
  // fine where it is: untouched
  const before = w.getBounds();
  assert.equal(s.windows.rescueSkyling(), false);
  assert.deepEqual(w.getBounds(), before);
  // the second display is unplugged while the skyling stands on it
  w.b = { x: 2500, y: 300, ...SIZE };
  s.screen.displays = [s.screen.displays[0]];
  assert.equal(s.windows.rescueSkyling(), true);
  assert.ok(g.rectInside(fpOf(w.getBounds(), w.__orient), AREA));
  assert.equal(s.prefs.read().places?.["2"], undefined);
});

test("when the system moves the window again after it is set, it is read back and set once more", (t) => {
  const s = setup({ displays: [display(1, AREA)], prefsFile: tmp() });
  t.after(s.done);
  const w = s.windows.create("skyling");
  w.showInactive();
  w.b = { x: 900, y: 900, ...SIZE };
  let first = true;
  w.moveOnSet = (b) => {
    if (first) {
      first = false;
      return { ...b, y: b.y + 600 };
    }
    return { ...b };
  };
  s.windows.rescueSkyling();
  assert.ok(g.rectInside(fpOf(w.getBounds(), w.__orient), AREA));
});

test("Bring back: forgets every saved place, shows the skyling at the default corner and remembers it", (t) => {
  const dir = tmp();
  fs.writeFileSync(
    path.join(dir, "prefs.json"),
    JSON.stringify({
      skyling: false,
      lastDisplay: "1",
      places: { 1: { x: 5, y: 5000, width: 380, height: 560, side: "right", vertical: "up" } },
      bounds: { skyling: { x: 5, y: 5000, width: 380, height: 560 } },
    }),
  );
  const s = setup({ displays: [display(1, AREA)], prefsFile: dir });
  t.after(s.done);
  const w = s.windows.bringSkylingBack();
  assert.equal(w.isVisible(), true);
  const want = g.defaultSkylingPlace(AREA, SIZE).bounds;
  assert.deepEqual(w.getBounds(), want);
  const p = s.prefs.read();
  assert.deepEqual(p.places, { 1: { ...want, side: "right", vertical: "up" } });
  assert.deepEqual(p.bounds.skyling, want);
  assert.equal(p.skyling, true);
});

test("forgetPlaces clears the skyling's places, last display and box", (t) => {
  const dir = tmp();
  fs.writeFileSync(
    path.join(dir, "prefs.json"),
    JSON.stringify({ lastDisplay: "1", places: { 1: { x: 1, y: 1 } }, bounds: { box: { x: 1 }, skyling: { x: 1 } } }),
  );
  const s = setup({ displays: [display(1, AREA)], prefsFile: dir });
  t.after(s.done);
  s.windows.forgetPlaces();
  const p = s.prefs.read();
  assert.deepEqual(p.places, {});
  assert.equal(p.lastDisplay, undefined);
  assert.deepEqual(p.bounds, {});
});
