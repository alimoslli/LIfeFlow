"use strict";
const path = require("node:path");
const { BrowserWindow, screen, session, shell, ipcMain } = require("electron");
const { ORIGIN, PARTITION, isWindowUrl, appUrl, TEST } = require("./config.cjs");
const { clampToWorkArea, cornerOf } = require("./geometry.cjs");
const prefs = require("./prefs.cjs");

const KINDS = {
  skyling: { path: "/desktop/skyling", size: { width: 380, height: 560 }, corner: "bottom-right", level: "floating", clickThrough: true },
  wheel: { path: "/desktop/wheel", size: { width: 400, height: 640 }, corner: "top-left", level: "floating", clickThrough: false },
  timeline: { path: "/desktop/timeline", size: { width: 720, height: 440 }, corner: "top-left", afterX: 416, level: "floating", clickThrough: false },
};

const open = new Map(); // kind -> BrowserWindow
let onSignedOut = () => {};

const workAreas = () => screen.getAllDisplays().map((d) => d.workArea);

function startBounds(kind) {
  const k = KINDS[kind];
  const saved = prefs.read().bounds[kind];
  const base = saved ? { ...saved, width: k.size.width, height: k.size.height } : cornerOf(screen.getPrimaryDisplay().workArea, k.size, k.corner);
  if (!saved && k.afterX) base.x += k.afterX; // first time: beside the wheel, never over it
  return clampToWorkArea(base, workAreas());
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
    hasShadow: false,
    resizable: kind !== "skyling",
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
  const remember = () => {
    if (win.isDestroyed()) return;
    const bounds = win.getBounds();
    const fixed = clampToWorkArea(bounds, workAreas());
    if (fixed.x !== bounds.x || fixed.y !== bounds.y) win.setBounds(fixed);
    const all = { ...prefs.read().bounds, [kind]: { x: fixed.x, y: fixed.y, width: fixed.width, height: fixed.height } };
    prefs.write({ bounds: all });
  };
  win.on("moved", remember);
  win.on("resized", remember);
  win.on("closed", () => open.delete(kind));
  void win.loadURL(ORIGIN + k.path);
  open.set(kind, win);
  return win;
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
  if (w) w.close();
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

/** The windows ask for nothing: camera, microphone, location, notifications and the rest are all refused. */
function lockPermissions() {
  const ses = session.fromPartition(PARTITION);
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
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
    const b = clampToWorkArea(w.getBounds(), workAreas());
    w.setBounds(b);
    const kind = [...open.entries()].find(([, v]) => v === w)?.[0];
    if (kind) prefs.write({ bounds: { ...prefs.read().bounds, [kind]: b } });
  });
  ipcMain.on("lf:open", (_e, p) => {
    const url = appUrl(p);
    if (url) void shell.openExternal(url);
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

module.exports = { create, show, hide, isShown, get, closeAll, restore, reloadAll, registerIpc, setSignedOutHandler, KINDS };
