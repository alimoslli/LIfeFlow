"use strict";
const path = require("node:path");
const { BrowserWindow, screen, session, shell, ipcMain, systemPreferences } = require("electron");
const { ORIGIN, PARTITION, isWindowUrl, appUrl, TEST } = require("./config.cjs");
const { clampToWorkArea, cornerOf, WIDGET_SIZES, snap, settle } = require("./geometry.cjs");
const { createMicGate } = require("./mic.cjs");
const prefs = require("./prefs.cjs");

/**
 * The floating windows. The skyling is its own window (with room for its bubble); the wheel and the timeline are macOS-widget
 * sized (small 170 x 170, medium 364 x 170, large 364 x 382 pt) and the person picks the size from the menu bar.
 */
const KINDS = {
  skyling: { path: "/desktop/skyling", size: { width: 380, height: 560 }, corner: "bottom-right", level: "floating", clickThrough: true },
  wheel: { path: "/desktop/wheel", sizes: ["small", "large"], fallback: "large", corner: "top-left", level: "floating", clickThrough: false },
  timeline: {
    path: "/desktop/timeline",
    sizes: ["medium", "large"],
    fallback: "medium",
    corner: "top-left",
    afterX: 380,
    level: "floating",
    clickThrough: false,
  },
};

const open = new Map(); // kind -> BrowserWindow
let onSignedOut = () => {};

const workAreas = () => screen.getAllDisplays().map((d) => d.workArea);
const primaryArea = () => screen.getPrimaryDisplay().workArea;

/** The size name a widget is at (the saved pick, or its default). */
function sizeNameOf(kind) {
  const k = KINDS[kind];
  const saved = prefs.read().sizes?.[kind];
  return k.sizes?.includes(saved) ? saved : k.fallback;
}
const sizeOf = (kind) => (KINDS[kind].size ? KINDS[kind].size : WIDGET_SIZES[sizeNameOf(kind)]);
const urlOf = (kind) => `${ORIGIN}${KINDS[kind].path}${KINDS[kind].sizes ? `?size=${sizeNameOf(kind)}` : ""}`;

/** The part of a window that counts as "there" for overlap: all of a widget, only the character of the skyling (its window is mostly bubble room). */
function footprint(kind, b) {
  if (kind !== "skyling") return b;
  const w = 124;
  return { x: b.x + b.width - w - 12, y: b.y + b.height - w - 12, width: w, height: w };
}
const othersOf = (kind) => [...open.entries()].filter(([k, w]) => k !== kind && !w.isDestroyed()).map(([k, w]) => footprint(k, w.getBounds()));

/** Snaps to the tidy grid and edge margin, then steps clear of the other windows. The window is moved by what its footprint moved. */
function tidy(kind, b) {
  const area = primaryArea();
  const fp = footprint(kind, b);
  const place = settle(kind === "skyling" ? fp : snap(fp, area), othersOf(kind), area);
  return clampToWorkArea({ ...b, x: b.x + (place.x - fp.x), y: b.y + (place.y - fp.y) }, workAreas());
}

function startBounds(kind) {
  const k = KINDS[kind];
  const saved = prefs.read().bounds[kind];
  const size = sizeOf(kind);
  const base = saved ? { ...saved, ...size } : cornerOf(primaryArea(), size, k.corner);
  if (!saved && k.afterX) base.x += k.afterX; // first time: beside where a large wheel sits, never over it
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

function create(kind) {
  if (open.has(kind)) return open.get(kind);
  const k = KINDS[kind];
  const b = startBounds(kind);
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
    alwaysOnTop: true,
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
  // above ordinary windows and over full-screen apps too, like a widget
  win.setAlwaysOnTop(true, k.level);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  win.__clickThrough = k.clickThrough;
  if (k.clickThrough) win.setIgnoreMouseEvents(true, { forward: true });
  lockNavigation(win);
  win.once("ready-to-show", () => win.showInactive());
  // the shadow follows the painted shape: draw it again when the page has painted or the window changed size
  const reshadow = () => !win.isDestroyed() && win.invalidateShadow?.();
  win.webContents.on("did-finish-load", () => setTimeout(reshadow, 300));
  win.on("resize", reshadow);
  // after a drag the window lands on the grid, clear of the others, and the place is remembered
  let settling;
  const remember = () => {
    clearTimeout(settling);
    settling = setTimeout(() => {
      if (win.isDestroyed()) return;
      const fixed = tidy(kind, win.getBounds());
      win.setBounds(fixed);
      prefs.write({ bounds: { ...prefs.read().bounds, [kind]: { x: fixed.x, y: fixed.y, width: fixed.width, height: fixed.height } } });
    }, 120);
  };
  win.on("moved", remember);
  win.on("closed", () => {
    clearTimeout(settling);
    if (open.get(kind) === win) open.delete(kind);
  });
  void win.loadURL(urlOf(kind));
  open.set(kind, win);
  return win;
}

/** Picks a widget's size: saved, and applied at once to the open window (kept where it is, then tidied). */
function setSize(kind, name) {
  const k = KINDS[kind];
  if (!k.sizes?.includes(name)) return;
  prefs.write({ sizes: { ...prefs.read().sizes, [kind]: name } });
  const w = open.get(kind);
  if (!w || w.isDestroyed()) return;
  const b = tidy(kind, { ...w.getBounds(), ...sizeOf(kind) });
  w.setBounds(b);
  prefs.write({ bounds: { ...prefs.read().bounds, [kind]: b } });
  void w.loadURL(urlOf(kind));
}

/** Forgets where the widgets were put, so they open in their first places again. */
function forgetPlaces() {
  const bounds = { ...prefs.read().bounds };
  delete bounds.wheel;
  delete bounds.timeline;
  prefs.write({ bounds });
}

function show(kind) {
  prefs.write({ [kind]: true });
  const w = create(kind);
  if (!w.isVisible()) w.showInactive();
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
    else if (w.__clickThrough) w.setIgnoreMouseEvents(true, { forward: true });
  });
  ipcMain.on("lf:move-by", (e, dx, dy) => {
    const w = kindOf(e);
    if (!w || w.isDestroyed() || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const b = w.getBounds();
    w.setBounds({ ...b, x: Math.round(b.x + dx), y: Math.round(b.y + dy) });
  });
  ipcMain.on("lf:drag-end", (e) => {
    const w = kindOf(e);
    if (!w || w.isDestroyed()) return;
    const kind = [...open.entries()].find(([, v]) => v === w)?.[0];
    if (!kind) return;
    const b = tidy(kind, w.getBounds());
    w.setBounds(b);
    prefs.write({ bounds: { ...prefs.read().bounds, [kind]: b } });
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
      if (u.origin === ORIGIN && u.pathname === "/desktop/skyling") mic.disarm();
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
    if (kind) hide(kind);
  });
}

function setSignedOutHandler(fn) {
  onSignedOut = fn;
}
let onMenu = () => {};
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
  show,
  forgetPlaces,
  setSize,
  sizeNameOf,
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
