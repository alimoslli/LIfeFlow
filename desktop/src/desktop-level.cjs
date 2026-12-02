"use strict";
/**
 * The day box lives on the desktop like a widget (owner, 2026-12-02: "my day and wheels also covering my apps ... staying in the
 * background"): above the wallpaper and the desktop icons, BEHIND every app window (even after a click), still clickable, on every Space.
 *
 * Electron can't do that on its own: setAlwaysOnTop only goes up from the normal level, and `type: "desktop"` gets no mouse events. So the
 * NSWindow's level is set directly, through the Objective-C runtime, from Node with no compile step (koffi, which ships prebuilt macOS
 * binaries for arm64 and x64):
 *     [[view window] setLevel: kCGDesktopIconWindowLevel + 1]
 *     [window setCollectionBehavior: canJoinAllSpaces | stationary | ignoresCycle]
 * The view is Electron's getNativeWindowHandle() (an NSView pointer).
 *
 * Sources: Electron's BrowserWindow docs (getNativeWindowHandle, setAlwaysOnTop levels, the "desktop" type's lack of mouse events);
 * Ubersicht (github.com/felixhageloh/uebersicht), which puts its widgets at kCGDesktopWindowLevel + 1 .. kCGDesktopIconWindowLevel with
 * canJoinAllSpaces | stationary | ignoresCycle; and the Electron issues about setLevel being reset after show or Space changes (so the level is
 * applied again after show, focus and on a short timer).
 *
 * It does nothing off a Mac, and if any call fails the box simply stays at the normal level it already has; that is logged once.
 */

const KEY_DESKTOP_ICON = 18; // kCGDesktopIconWindowLevelKey, for CGWindowLevelForKey
const FALLBACK_ICON_LEVEL = -2147483603; // CGWindowLevelForKey(kCGDesktopIconWindowLevelKey) on every macOS to date
const CAN_JOIN_ALL_SPACES = 1 << 0;
const STATIONARY = 1 << 4;
const IGNORES_CYCLE = 1 << 6;
const BEHAVIOR = CAN_JOIN_ALL_SPACES | STATIONARY | IGNORES_CYCLE;
const RECHECK_MS = 4000;

/**
 * The real Objective-C layer. send(target, selector, ...) calls objc_msgSend; the three shapes the file needs are an object back, a number
 * in, and a number back. Throws when koffi or the runtime is missing.
 */
function realLayer() {
  const koffi = require("koffi");
  const objc = koffi.load("/usr/lib/libobjc.A.dylib");
  const cg = koffi.load("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics");
  const sel = objc.func("void *sel_registerName(const char *name)");
  const objOf = objc.func("objc_msgSend", "void *", ["void *", "void *"]);
  const setInt = objc.func("objc_msgSend", "void", ["void *", "void *", "int64"]);
  const setUint = objc.func("objc_msgSend", "void", ["void *", "void *", "uint64"]);
  const getInt = objc.func("objc_msgSend", "int64", ["void *", "void *"]);
  const levelForKey = cg.func("int32 CGWindowLevelForKey(int32 key)");
  const sels = new Map();
  const s = (name) => {
    if (!sels.has(name)) sels.set(name, sel(name));
    return sels.get(name);
  };
  return {
    viewOf: (handle) => koffi.decode(handle, "void *"),
    window: (view) => objOf(view, s("window")),
    setLevel: (win, n) => setInt(win, s("setLevel:"), n),
    getLevel: (win) => Number(getInt(win, s("level"))),
    setBehavior: (win, n) => setUint(win, s("setCollectionBehavior:"), n),
    iconLevel: () => levelForKey(KEY_DESKTOP_ICON),
  };
}

/** The level and behaviour wanted, from an Objective-C layer. */
function wanted(layer) {
  let base = FALLBACK_ICON_LEVEL;
  try {
    const n = Number(layer.iconLevel());
    if (Number.isFinite(n) && n < 0) base = n;
  } catch {
    // the constant above is the same number
  }
  return { level: base + 1, behavior: BEHAVIOR };
}

/**
 * make({ platform, layer, log }) -> { apply(win), attach(win) }. `layer` is injectable for tests; left out it is the real one, loaded on first
 * use. After one failure it stops trying (the box stays at its normal level) and has logged once.
 */
function make({ platform = process.platform, layer, log = (m) => console.warn(m) } = {}) {
  let failed = false;
  let real = layer ?? null;
  let want = null;
  const fail = (e) => {
    if (failed) return;
    failed = true;
    log(`LifeFlow: the day box stays at the normal window level (${e && e.message ? e.message : e})`);
  };

  /** Puts the window at the widget level. True when it is there. */
  function apply(win) {
    if (platform !== "darwin" || failed || !win || win.isDestroyed()) return false;
    try {
      real ??= realLayer();
      want ??= wanted(real);
      const view = real.viewOf(win.getNativeWindowHandle());
      const nswin = real.window(view);
      if (!nswin) throw new Error("no native window yet");
      // only when macOS (or Electron's own setVisibleOnAllWorkspaces / setAlwaysOnTop) has changed it, so the timer costs one read
      if (real.getLevel(nswin) !== want.level) real.setLevel(nswin, want.level);
      real.setBehavior(nswin, want.behavior);
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  }

  /** Applies now and again after anything that can reset it: show, focus, blur, a move, and a short timer for a change of Space. */
  function attach(win) {
    if (platform !== "darwin" || !win) return () => {};
    const again = () => apply(win);
    const events = ["show", "focus", "blur", "restore", "moved", "always-on-top-changed"];
    for (const e of events) win.on(e, again);
    const timer = setInterval(again, RECHECK_MS);
    timer.unref?.();
    const stop = () => clearInterval(timer);
    win.once("closed", stop);
    again();
    return stop;
  }

  return { apply, attach };
}

module.exports = { make, wanted, BEHAVIOR, FALLBACK_ICON_LEVEL, KEY_DESKTOP_ICON, RECHECK_MS };
