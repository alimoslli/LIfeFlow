"use strict";
const path = require("node:path");
const { BrowserWindow, screen, session, shell, ipcMain, systemPreferences } = require("electron");
const { ORIGIN, PARTITION, isWindowUrl, appUrl, TEST } = require("./config.cjs");
const {
  clampToWorkArea,
  cornerOf,
  WIDGET_SIZES,
  snap,
  settle,
  ORIENT_DEFAULT,
  skylingFootprint,
  skylingWindow,
  orientFor,
  placeSkyling,
  carrySkyling,
  insideSomeArea,
  defaultSkylingPlace,
} = require("./geometry.cjs");
const { windowSetup } = require("./calm.cjs");
const desktopLevel = require("./desktop-level.cjs").make();
const { createMicGate } = require("./mic.cjs");
const prefs = require("./prefs.cjs");

/**
 * The two windows. The skyling has room for its bubble and stays on top (unless the person turns that off); the day box is ONE
 * size, macOS's large widget (364 x 382 pt), the wheel that opens into the timeline, and sits like a widget at an ordinary level,
 * so other apps cover it (calm.cjs). Both are on every desktop.
 */
const KINDS = {
  skyling: { path: "/desktop/skyling", size: { width: 380, height: 560 }, corner: "bottom-right", clickThrough: true },
  box: { path: "/desktop/box", size: WIDGET_SIZES.large, corner: "top-left", clickThrough: false },
};

/** No move for this long while carrying the skyling: the drag is over (its pointer-up never came). */
const DRAG_IDLE_MS = 400;

const open = new Map(); // kind -> BrowserWindow
let onSignedOut = () => {};

const workAreas = () => screen.getAllDisplays().map((d) => d.workArea);
const primaryArea = () => screen.getPrimaryDisplay().workArea;

const sizeOf = (kind) => KINDS[kind].size;
const urlOf = (kind) => `${ORIGIN}${KINDS[kind].path}`;

/** The part of a window that counts as "there" for overlap: all of a widget, only the character of the skyling (its window is mostly bubble room). */
function footprint(kind, b, orient) {
  return kind === "skyling" ? skylingFootprint(b, orient ?? ORIENT_DEFAULT) : b;
}
const othersOf = (kind) => [...open.entries()].filter(([k, w]) => k !== kind && !w.isDestroyed()).map(([k, w]) => footprint(k, w.getBounds(), w.__orient));

/** The work area of the display a rectangle mostly sits on (the primary one when it sits on none). */
function areaOf(rect) {
  const d = screen.getDisplayMatching({
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
  });
  return (d ?? screen.getPrimaryDisplay()).workArea;
}

/**
 * The skyling is moved anywhere (owner, 2026-12-02): kept only inside the work area, clear of the box, with its orientation decided on the drop
 * (geometry.cjs placeSkyling). Each display remembers its own place (prefs `places`), and the orientation goes with it.
 */
function dropSkyling(win, b) {
  const placed = placeSkyling(b, win.__orient ?? ORIENT_DEFAULT, areaOf(skylingFootprint(b, win.__orient)), othersOf("skyling"), sizeOf("skyling"));
  return placed;
}
function rememberSkyling(win, placed) {
  const display = screen.getDisplayMatching(placed.footprint) ?? screen.getPrimaryDisplay();
  const place = { ...placed.bounds, side: placed.orient.side, vertical: placed.orient.vertical };
  prefs.write({
    bounds: { ...prefs.read().bounds, skyling: placed.bounds },
    places: { ...(prefs.read().places ?? {}), [String(display.id)]: place },
    lastDisplay: String(display.id),
  });
}
/** Saved places only for displays that are connected now (a display that is gone takes its place with it). */
function pruneGonePlaces() {
  const p = prefs.read();
  const ids = new Set(screen.getAllDisplays().map((d) => String(d.id)));
  const places = Object.fromEntries(Object.entries(p.places ?? {}).filter(([id]) => ids.has(id)));
  const lastDisplay = ids.has(p.lastDisplay) ? p.lastDisplay : undefined;
  if (Object.keys(places).length !== Object.keys(p.places ?? {}).length || lastDisplay !== p.lastDisplay) prefs.write({ places, lastDisplay });
}

/** The drag ends: the drop (grid, clear of the box, which way the bubble opens) and the remembered place. Safe to call twice. */
function endSkylingDrag(w) {
  if (!w || w.isDestroyed()) return;
  // a point moves the window to a spot and home again (point.cjs): that is not a drop, and it never changes the remembered place
  if (w.__pointing) return;
  clearTimeout(w.__dragTimer);
  w.__dragTimer = undefined;
  w.__dragging = false;
  const placed = dropSkyling(w, w.getBounds());
  w.setBounds(placed.bounds);
  setOrient(w, placed.orient);
  rememberSkyling(w, placed);
}

/** The skyling goes to the default corner of the main display, is shown and remembered (the way back from anywhere). */
function placeSkylingAtDefault(w) {
  clearTimeout(w.__dragTimer);
  w.__dragging = false;
  const placed = defaultSkylingPlace(primaryArea(), sizeOf("skyling"), othersOf("skyling"));
  w.setBounds(placed.bounds);
  setOrient(w, placed.orient);
  if (!w.isVisible()) w.showInactive();
  rememberSkyling(w, placed);
  return placed;
}

/**
 * Reads the window's REAL bounds back (the system may have moved it) and, when the character is not wholly inside a connected display's work area,
 * puts the skyling at the default corner. Returns true when it had to be brought back.
 */
function rescueSkyling() {
  const w = open.get("skyling");
  if (!w || w.isDestroyed()) return false;
  pruneGonePlaces();
  const fp = skylingFootprint(w.getBounds(), w.__orient ?? ORIENT_DEFAULT);
  if (insideSomeArea(fp, workAreas())) return false;
  placeSkylingAtDefault(w);
  // the system may move a window again after it is set: read it back once more
  const again = skylingFootprint(w.getBounds(), w.__orient ?? ORIENT_DEFAULT);
  if (!insideSomeArea(again, workAreas())) placeSkylingAtDefault(w);
  return true;
}

/** "Bring <name> back": forgets every saved place, then the skyling is shown at the default corner. */
function bringSkylingBack() {
  forgetPlaces();
  const w = show("skyling");
  placeSkylingAtDefault(w);
  return w;
}

/** Applies an orientation to the window's page (it fades the change in after the drop) and remembers it for the others' footprints. */
function setOrient(win, orient) {
  const changed = !win.__orient || win.__orient.side !== orient.side || win.__orient.vertical !== orient.vertical;
  win.__orient = orient;
  if (changed && !win.isDestroyed()) win.webContents.send("lf:orient", orient);
}

/** Snaps to the tidy grid and edge margin, then steps clear of the other windows. The window is moved by what its footprint moved. */
function tidy(kind, b) {
  const area = primaryArea();
  const fp = footprint(kind, b);
  const place = settle(kind === "skyling" ? fp : snap(fp, area), othersOf(kind), area);
  return clampToWorkArea({ ...b, x: b.x + (place.x - fp.x), y: b.y + (place.y - fp.y) }, workAreas());
}

function startBounds(kind) {
  if (kind === "skyling") {
    // the place this display last had (or the one it was last on), else a corner of the main display
    pruneGonePlaces();
    const p = prefs.read();
    const displays = screen.getAllDisplays();
    const want = displays.find((d) => String(d.id) === p.lastDisplay) ?? screen.getPrimaryDisplay();
    const saved = p.places?.[String(want.id)];
    const size = sizeOf(kind);
    const orient = saved?.side ? { side: saved.side, vertical: saved.vertical ?? "up" } : ORIENT_DEFAULT;
    const base = saved ? { x: saved.x, y: saved.y, ...size } : cornerOf(want.workArea, size, "bottom-right");
    const placed = placeSkyling(base, saved ? orient : ORIENT_DEFAULT, want.workArea, othersOf(kind), size);
    return { ...placed.bounds, __orient: placed.orient };
  }
  const k = KINDS[kind];
  const saved = prefs.read().bounds[kind];
  const size = sizeOf(kind);
  const base = saved ? { ...saved, ...size } : cornerOf(primaryArea(), size, k.corner);
  return tidy(kind, clampToWorkArea(base, workAreas()));
}

/** Every window is one of LifeFlow's own /desktop pages. Anything else (a link, a stop, the chat) opens in the person's browser. */
function lockNavigation(win) {
  const parse = (raw) => {
    try {
      return new URL(raw);
    } catch {
      return null;
    }
  };
  // only LifeFlow's own address or another https page opens (in the person's browser); anything else (file:, lifeflow:, javascript:) is dropped
  const out = (raw) => {
    const u = parse(raw);
    if (!u) return;
    if (u.origin === ORIGIN || u.protocol === "https:") void shell.openExternal(u.href);
  };
  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    out(url);
    return { action: "deny" };
  });
  // the main frame and every subframe: nothing but LifeFlow's own /desktop pages ever loads in a window
  const guard = (e, url) => {
    if (isWindowUrl(url)) return;
    e.preventDefault();
    // a subframe is only stopped: it never signs the app out or opens anything
    if (e.isMainFrame === false) return;
    if (parse(url)?.pathname === "/login") return onSignedOut();
    if (!TEST) out(url);
  };
  wc.on("will-navigate", guard);
  wc.on("will-frame-navigate", guard);
  wc.on("will-redirect", (e, url) => {
    if (isWindowUrl(url)) return;
    e.preventDefault();
    if (parse(url)?.pathname === "/login") onSignedOut();
  });
  wc.on("will-attach-webview", (e) => e.preventDefault());
}

/** The skyling floats above other apps (and full-screen ones); the box is an ordinary window. Both follow the person to every desktop. */
function applySetup(win, setup) {
  if (win.isDestroyed()) return;
  if (setup.alwaysOnTop) win.setAlwaysOnTop(true, setup.level);
  else win.setAlwaysOnTop(false);
  win.setVisibleOnAllWorkspaces(setup.allWorkspaces, { visibleOnFullScreen: setup.overFullScreen, skipTransformProcessType: true });
}

/** "Keep <name> on top": on, the skyling floats over other apps; off, other apps cover it like any window. Remembered. */
function setKeepOnTop(on) {
  prefs.write({ keepOnTop: !!on });
  const w = open.get("skyling");
  if (w && !w.isDestroyed()) applySetup(w, windowSetup("skyling", prefs.read()));
}

function create(kind) {
  if (open.has(kind)) return open.get(kind);
  const k = KINDS[kind];
  const start = startBounds(kind);
  const startOrient = start.__orient;
  const { __orient: _o, ...b } = start;
  const setup = windowSetup(kind, prefs.read());
  const win = new BrowserWindow({
    ...b,
    transparent: true,
    frame: false,
    // a widget has the system's own shadow, which macOS draws from the shape of what is painted (the page's rounded window), so
    // the edge and the shadow always match; the skyling is a character on the desktop and has none
    hasShadow: !k.clickThrough,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: setup.alwaysOnTop,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      partition: PARTITION,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      additionalArguments: [`--lf-kind=${kind}`],
    },
  });
  applySetup(win, setup);
  // the box is a desktop widget: above the wallpaper and icons, behind every app window, even after a click (desktop-level.cjs; a Mac only)
  if (kind === "box") desktopLevel.attach(win);
  if (startOrient) win.__orient = startOrient;
  // LifeFlow's own windows are left out of a look at the screen (look.cjs), as the screen is read for the person, not for the skyling's own picture
  win.setContentProtection(true);
  win.__clickThrough = k.clickThrough;
  if (k.clickThrough) win.setIgnoreMouseEvents(true, { forward: true });
  lockNavigation(win);
  win.once("ready-to-show", () => {
    win.showInactive();
    if (kind === "skyling") rescueSkyling();
  });
  // a drag is over when the window loses the pointer's attention
  if (kind === "skyling") win.on("blur", () => win.__dragging && endSkylingDrag(win));
  // the shadow follows the painted shape: draw it again when the page has painted or the window changed size
  const reshadow = () => !win.isDestroyed() && win.invalidateShadow?.();
  win.webContents.on("did-finish-load", () => setTimeout(reshadow, 300));
  win.on("resize", reshadow);
  // the skyling's drag (the page moves it) ends on the grid, clear of the others, and the place is remembered. The box is moved by
  // the system itself (a native drag region on its frame, no JS in the loop); macOS says "moved" all through such a drag, so
  // nothing may move it back under the hand: its place is only remembered once it has rested, and tidied the next time it opens.
  let settling;
  const remember = () => {
    clearTimeout(settling);
    settling = setTimeout(
      () => {
        if (win.isDestroyed()) return;
        if (kind === "box") {
          const b = win.getBounds();
          prefs.write({ bounds: { ...prefs.read().bounds, [kind]: { x: b.x, y: b.y, width: b.width, height: b.height } } });
          return;
        }
        // never while it is being carried: the flip happens after the drop, never mid-drag; never while it points
        if (kind === "skyling" && (win.__dragging || win.__pointing)) return;
        if (kind === "skyling") return endSkylingDrag(win);
        const fixed = tidy(kind, win.getBounds());
        win.setBounds(fixed);
        prefs.write({ bounds: { ...prefs.read().bounds, [kind]: { x: fixed.x, y: fixed.y, width: fixed.width, height: fixed.height } } });
      },
      kind === "box" ? 500 : 120,
    );
  };
  win.on("moved", remember);
  win.on("closed", () => {
    clearTimeout(settling);
    if (open.get(kind) === win) open.delete(kind);
  });
  void win.loadURL(urlOf(kind) + (startOrient ? `?side=${startOrient.side}&vert=${startOrient.vertical}` : ""));
  open.set(kind, win);
  return win;
}

/**
 * The overlay of one look (look.cjs): one transparent window over the display, click-through until the page asks for the mouse (the lasso, the
 * note's button, a card), never focused, above everything, and out of the screen's own picture. It exists only while a look is open, so it is not
 * one of the two kinds above and is never remembered. The page is LifeFlow's own /desktop/look; navigation is locked like the others.
 */
function createLookWindow(bounds) {
  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      partition: PARTITION,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      additionalArguments: ["--lf-kind=look"],
    },
  });
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  win.setAlwaysOnTop(true, "screen-saver");
  win.setContentProtection(true);
  win.__clickThrough = true;
  win.setIgnoreMouseEvents(true, { forward: true });
  lockNavigation(win);
  void win.loadURL(`${ORIGIN}/desktop/look`);
  return win;
}

/**
 * The glow of one look (look.cjs): the edge light and the one note ("looking at your screen", the Circle button, the hint while circling),
 * in a window of its own that exists for one look and is destroyed after it. It is LifeFlow's own file on disk (no network, no sign-in, no
 * server page), so it always paints at once; it is the highest kind of window ("screen-saver" level, on every Space, over full-screen apps),
 * click-through except over its buttons, never focused, and out of the screen's own picture (the picture is taken before it exists, and it
 * is content-protected for any later one). The level is set last and again after it is shown, because macOS drops it on show.
 */
function createGlowWindow(bounds) {
  const win = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    // a panel (macOS) may sit over another app's full-screen Space without taking focus
    ...(process.platform === "darwin" ? { type: "panel" } : {}),
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "look-glow-preload.cjs"),
      partition: PARTITION,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  const top = () => {
    if (win.isDestroyed()) return;
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    win.setAlwaysOnTop(true, "screen-saver", 1);
    win.moveTop?.();
  };
  top();
  win.setContentProtection(true);
  win.__protected = true;
  win.setIgnoreMouseEvents(true, { forward: true });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.once("ready-to-show", () => {
    win.showInactive();
    top();
  });
  win.on("show", () => setTimeout(top, 50));
  void win.loadFile(path.join(__dirname, "look-glow.html"));
  return win;
}

/** Forgets where the widgets were put, so they open in their first places again. */
function forgetPlaces() {
  const bounds = { ...prefs.read().bounds };
  delete bounds.box;
  delete bounds.skyling;
  prefs.write({ bounds, places: {}, lastDisplay: undefined });
}

function show(kind) {
  prefs.write({ [kind]: true });
  const w = create(kind);
  if (!w.isVisible()) w.showInactive();
  if (kind === "skyling") rescueSkyling();
  return w;
}
function hide(kind) {
  prefs.write({ [kind]: false });
  const w = open.get(kind);
  // forgotten at once: a window that is closing must never be handed out again (a size picked right after "Off" once reloaded a destroyed one)
  open.delete(kind);
  if (w && !w.isDestroyed()) w.close();
}
const isShown = (kind) => open.has(kind) && !open.get(kind).isDestroyed();
const get = (kind) => open.get(kind);

function closeAll() {
  for (const w of [...open.values()]) w.close();
}
/** Opens again what the person had open last time. */
function restore() {
  const p = prefs.read();
  for (const kind of Object.keys(KINDS)) if (p[kind]) create(kind);
}
function reloadAll() {
  for (const w of open.values()) w.webContents.reloadIgnoringCache();
}

const mic = createMicGate({ origin: ORIGIN });

/**
 * Every permission is refused, except the microphone for the skyling's own window right after the person tapped the mic
 * (mic.cjs). The camera, location, notifications and the rest are never allowed.
 */
function lockPermissions() {
  const ses = session.fromPartition(PARTITION);
  ses.setPermissionRequestHandler((wc, permission, callback, details) => callback(mic.request(permission, details, wc.getURL())));
  ses.setPermissionCheckHandler((wc, permission, requestingOrigin, details) => mic.check(permission, requestingOrigin, details, wc?.getURL()));
}

/** The person tapped the mic (in the bubble or the menu bar): allow the microphone once, and ask macOS the first time, in plain words. */
async function armMic() {
  if (process.platform === "darwin") {
    const status = systemPreferences.getMediaAccessStatus("microphone");
    if (status === "denied" || status === "restricted")
      return { ok: false, reason: "Microphone access is off for LifeFlow. Turn it on in System Settings, Privacy and Security, Microphone." };
    if (status === "not-determined" && !(await systemPreferences.askForMediaAccess("microphone")))
      return { ok: false, reason: "LifeFlow needs the microphone to hear you. You can turn it on in System Settings, Privacy and Security, Microphone." };
  }
  mic.arm();
  return { ok: true };
}

/** "Talk to <name>" from the menu bar: shows the skyling, arms the mic and tells its window to start the call. */
async function talk() {
  const w = show("skyling");
  const armed = await armMic();
  if (!armed.ok) return;
  const start = () => !w.isDestroyed() && w.webContents.send("lf:talk");
  if (w.webContents.isLoading()) w.webContents.once("did-finish-load", () => setTimeout(start, 400));
  else start();
}

function registerIpc() {
  lockPermissions();
  const kindOf = (e) => BrowserWindow.fromWebContents(e.sender);
  ipcMain.on("lf:interactive", (e, on) => {
    const w = kindOf(e);
    if (!w || w.isDestroyed()) return;
    if (on) w.setIgnoreMouseEvents(false);
    else {
      // the pointer left: a drag that never got its end is over
      if (w.__dragging) endSkylingDrag(w);
      if (w.__clickThrough) w.setIgnoreMouseEvents(true, { forward: true });
    }
  });
  ipcMain.on("lf:move-by", (e, dx, dy) => {
    const w = kindOf(e);
    if (!w || w.isDestroyed() || !Number.isFinite(dx) || !Number.isFinite(dy) || w.__pointing) return;
    const b = w.getBounds();
    // carried: the orientation stays as it is until the drop
    if (w.__orient) {
      w.__dragging = true;
      // the page may lose its pointer-up: no move for a moment ends the drag by itself
      clearTimeout(w.__dragTimer);
      w.__dragTimer = setTimeout(() => endSkylingDrag(w), DRAG_IDLE_MS);
      w.setBounds(carrySkyling(b, w.__orient, dx, dy, workAreas()));
      return;
    }
    w.setBounds({ ...b, x: Math.round(b.x + dx), y: Math.round(b.y + dy) });
  });
  ipcMain.on("lf:drag-end", (e) => {
    const w = kindOf(e);
    if (!w || w.isDestroyed()) return;
    const kind = [...open.entries()].find(([, v]) => v === w)?.[0];
    if (!kind) return;
    if (kind === "skyling") return endSkylingDrag(w);
    const b = tidy(kind, w.getBounds());
    w.setBounds(b);
    prefs.write({ bounds: { ...prefs.read().bounds, [kind]: b } });
  });
  // something was saved in one window (the skyling's chat or voice): the other windows look again at once. No content travels, only the nudge.
  ipcMain.on("lf:changed", (e) => {
    const from = kindOf(e);
    for (const w of open.values()) if (w !== from && !w.isDestroyed()) w.webContents.send("lf:changed");
  });
  ipcMain.on("lf:open", (_e, p) => {
    const url = appUrl(p);
    if (url) void shell.openExternal(url);
  });
  // only the skyling's own page may ask for the microphone
  // the call hung up: the grant ends with it (the page has already stopped the stream)
  ipcMain.on("lf:mic-release", (e) => {
    try {
      const u = new URL(e.senderFrame?.url ?? "");
      if (u.origin === ORIGIN && u.pathname === "/desktop/skyling") mic.release();
    } catch {
      /* not a page of ours */
    }
  });
  ipcMain.handle("lf:mic-arm", (e) => {
    let path = "";
    try {
      const u = new URL(e.senderFrame?.url ?? "");
      path = u.origin === ORIGIN ? u.pathname : "";
    } catch {
      /* not a page of ours */
    }
    return path === "/desktop/skyling" ? armMic() : { ok: false, reason: "Not available here." };
  });
  // right-click on the skyling: the same menu as the sun in the menu bar
  ipcMain.on("lf:menu", () => onMenu());
  // the one short hint after the first connection, said once
  ipcMain.handle("lf:hint-due", (e) => {
    if (!isSkylingPage(e) || !prefs.read().hintPending) return false;
    prefs.write({ hintPending: false });
    return true;
  });
  // the first look says once, in the skyling's bubble, where "Circle part of the screen" is
  ipcMain.handle("lf:circle-hint-due", (e) => {
    if (!isSkylingPage(e) || prefs.read().circleHintSeen) return false;
    prefs.write({ circleHintSeen: true });
    return true;
  });
  ipcMain.on("lf:name", (e, name) => {
    const w = kindOf(e);
    if (!w || w.isDestroyed() || typeof name !== "string") return;
    const clean = name
      .replace(/[^\p{L}\p{N} '\-]/gu, "")
      .trim()
      .slice(0, 40);
    if (clean && clean !== prefs.read().skylingName) {
      prefs.write({ skylingName: clean });
      onNameChange();
    }
  });
  ipcMain.on("lf:hide-me", (e) => {
    const w = kindOf(e);
    const kind = [...open.entries()].find(([, v]) => v === w)?.[0];
    if (!kind) return;
    // the close button puts it away; the person is told once how to bring it back
    hide(kind);
    onHidden(kind);
  });
}

function setSignedOutHandler(fn) {
  onSignedOut = fn;
}
let onMenu = () => {};
let onHidden = () => {};
/** Called after a window is put away by the person (its close button), to say once how it comes back. */
function setHiddenHandler(fn) {
  onHidden = fn;
}
function setMenuHandler(fn) {
  onMenu = fn;
}
function isSkylingPage(e) {
  try {
    const u = new URL(e.senderFrame?.url ?? "");
    return u.origin === ORIGIN && u.pathname === "/desktop/skyling";
  } catch {
    return false;
  }
}
let onNameChange = () => {};
function setNameHandler(fn) {
  onNameChange = fn;
}

module.exports = {
  create,
  createLookWindow,
  createGlowWindow,
  dropSkyling,
  show,
  forgetPlaces,
  bringSkylingBack,
  rescueSkyling,
  endSkylingDrag,
  DRAG_IDLE_MS,
  setKeepOnTop,
  applySetup,
  setHiddenHandler,
  hide,
  isShown,
  get,
  closeAll,
  restore,
  reloadAll,
  registerIpc,
  setSignedOutHandler,
  setNameHandler,
  setMenuHandler,
  talk,
  armMic,
  mic,
  KINDS,
};
