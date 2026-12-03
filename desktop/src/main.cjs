"use strict";
const path = require("node:path");
const { app, BrowserWindow, Menu, Tray, nativeImage, ipcMain, shell, globalShortcut, dialog, screen } = require("electron");
const { APP_URL, ORIGIN, TEST, appUrl } = require("./config.cjs");
const auth = require("./auth.cjs");
const windows = require("./windows.cjs");
const prefs = require("./prefs.cjs");
const calm = require("./calm.cjs");
const { createLook } = require("./look.cjs");
const { FIX_LABEL } = require("./fix-permission.cjs");
const { createUpdater, CHECK_EVERY_MS } = require("./updater.cjs");

/**
 * LifeFlow for Mac (ADR 0036). A menu bar app: no Dock icon, no window of its own. The skyling and the day box (the wheel that opens into the timeline) are
 * LifeFlow's own /desktop pages in small windows (the skyling above other apps, the box an ordinary window); this file only opens them, keeps the session and the menu.
 */
let tray = null;
let connectWin = null;
let signedIn = false;
let lastMenu = null;
let appReady = false;

/** The skyling sees your screen (look.cjs): ⌥ Z or a press on the skyling, only when asked. */
const look = createLook({ windows, isSignedIn: () => signedIn, showConnect: () => showConnect() });
look.setEnabled(() => prefs.read().look !== false);

/** Updates itself in one click (updater.cjs): checks at start and every 6 hours, and the menu says when a new version is ready. */
const updater = createUpdater({
  version: app.getVersion(),
  origin: ORIGIN,
  execPath: process.execPath,
  dataDir: app.getPath("userData"),
  relaunch: () => {
    app.relaunch();
    app.exit(0);
  },
  onState: () => {
    buildMenu();
    const sky = windows.get("skyling");
    if (updater.state.available && sky && !sky.isDestroyed()) sky.webContents.send("lf:update-ready");
  },
  onProblem: (message) => {
    if (TEST) {
      globalThis.__updateProblems = [...(globalThis.__updateProblems ?? []), message];
      return;
    }
    // can't update itself here (or it failed): say so plainly and open the download page
    void dialog.showMessageBox({ type: "info", message: "LifeFlow couldn't update itself", detail: message, buttons: ["Open the download page"] }).then(() => {
      const url = appUrl("/settings/mac");
      if (url) void shell.openExternal(url);
    });
  },
});

function trayIcon() {
  const img = nativeImage.createFromPath(path.join(__dirname, "..", "assets", "icon.png"));
  return img.resize({ width: 18, height: 18 });
}

function showConnect() {
  windows.closeAll();
  if (connectWin && !connectWin.isDestroyed()) return connectWin.show();
  connectWin = new BrowserWindow({
    width: 360,
    height: 340,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    transparent: false,
    show: false,
    roundedCorners: true,
    webPreferences: { preload: path.join(__dirname, "connect-preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  connectWin.center();
  void connectWin.loadFile(path.join(__dirname, "connect.html"));
  connectWin.once("ready-to-show", () => connectWin.show());
  connectWin.on("closed", () => (connectWin = null));
}

/**
 * Calm by default (owner, 2026-12-02): the first connection shows only the skyling, kept on top, with LifeFlow starting at login
 * (a skyling that is gone after a restart would be lost) and one short hint on how to bring in the day box. An install that ran
 * before, which had turned the wheel and the timeline on by itself, has them turned off once (calm.cjs). A menu bar sun can be
 * hidden (behind the notch, a full bar), so nothing may depend on finding it.
 */
function startupDefaults() {
  const patch = calm.startupPatch(prefs.read());
  if (!patch) return;
  prefs.write(patch);
  // a new install starts at login; a development run or a test never touches the person's login items
  if (patch.wantLogin && app.isPackaged && !TEST) app.setLoginItemSettings({ openAtLogin: true });
}

/** Says once, in plain words, that a window put away is only hidden and how it comes back. */
function noteHidden() {
  if (prefs.read().hideNoted) return;
  prefs.write({ hideNoted: true });
  if (TEST) {
    globalThis.__hiddenNotes = (globalThis.__hiddenNotes ?? 0) + 1;
    return;
  }
  void dialog.showMessageBox({ type: "info", message: "Hidden, not gone", detail: calm.HIDDEN_NOTE, buttons: ["OK"] });
}

async function afterSignIn() {
  signedIn = true;
  if (connectWin && !connectWin.isDestroyed()) connectWin.close();
  startupDefaults();
  windows.restore();
  buildMenu();
}

async function signOut() {
  await auth.signOut();
  prefs.write({ skylingName: "" });
  signedIn = false;
  showConnect();
  buildMenu();
}

function buildMenu() {
  if (!tray) return;
  const toggle = (kind, label) => ({
    label,
    type: "checkbox",
    checked: windows.isShown(kind),
    enabled: signedIn,
    click: () => {
      if (windows.isShown(kind)) {
        windows.hide(kind);
        noteHidden();
      } else windows.show(kind);
      buildMenu();
    },
  });
  const login = app.getLoginItemSettings().openAtLogin;
  const up = updater.state;
  lastMenu = Menu.buildFromTemplate([
    // the first thing in the menu: circling is always one click away
    {
      label: look.circleKeyOn() ? "Circle part of the screen   ⌥ ⇧ Z" : "Circle part of the screen",
      enabled: signedIn && prefs.read().look !== false,
      click: () => void look.dispatch("circle"),
    },
    { type: "separator" },
    { label: `LifeFlow ${app.getVersion()}`, enabled: false },
    ...(up.busy
      ? [{ label: "Updating LifeFlow…", enabled: false }]
      : up.available
        ? [{ label: "Update LifeFlow (new version ready)", click: () => void updater.run() }]
        : []),
    { type: "separator" },
    toggle("skyling", "Show skyling"),
    {
      label: `Keep ${prefs.read().skylingName || "your skyling"} on top`,
      type: "checkbox",
      checked: prefs.read().keepOnTop !== false,
      enabled: signedIn,
      click: (m) => {
        windows.setKeepOnTop(m.checked);
        buildMenu();
      },
    },
    toggle("box", "Show my day box"),
    {
      label: look.keyTaken() ? "Look when I ask (⌥ Z is used by another app)" : "Look when I ask (⌥ Z)",
      type: "checkbox",
      checked: prefs.read().look !== false,
      enabled: signedIn,
      click: (m) => setLook(m.checked),
    },
    { label: "Look at my screen", enabled: signedIn && prefs.read().look !== false, click: () => void look.dispatch("call") },
    { label: FIX_LABEL, enabled: process.platform === "darwin", click: () => void look.fixScreenPermission() },
    { label: `Bring ${prefs.read().skylingName || "your skyling"} back`, enabled: signedIn, click: () => windows.bringSkylingBack() },
    { label: `Talk to ${prefs.read().skylingName || "your skyling"}`, enabled: signedIn, click: () => void windows.talk() },
    { type: "separator" },
    { label: "Open LifeFlow", click: () => void shell.openExternal(appUrl("/")) },
    {
      label: "Start at login",
      type: "checkbox",
      checked: login,
      click: (m) => {
        app.setLoginItemSettings({ openAtLogin: m.checked });
        buildMenu();
      },
    },
    { type: "separator" },
    signedIn ? { label: "Sign out", click: () => void signOut() } : { label: "Connect LifeFlow…", click: showConnect },
    { label: "Quit LifeFlow (the skyling and your day box go away until you open it again)", role: "quit" },
  ]);
  tray.setContextMenu(lastMenu);
}

/** "Look when I ask" on or off: off takes ⌥ Z away (and ends a look that is open). Remembered. */
function setLook(on) {
  prefs.write({ look: !!on });
  if (on) look.registerKey();
  else {
    look.unregisterKey();
    void look.dispatch("escape");
  }
  buildMenu();
}

/**
 * lifeflow://show?skyling=1&box=1&top=1 from the "On your Mac" door in LifeFlow's Settings: shows or hides the two windows and sets
 * "keep on top". Only exact known values count (calm.parseShowLink); only when signed in; it never opens or navigates anything.
 */
function applyShowLink(url) {
  const want = calm.parseShowLink(url);
  if (!want || !signedIn) return false;
  for (const kind of ["skyling", "box"]) {
    if (want[kind] === true) windows.show(kind);
    else if (want[kind] === false && windows.isShown(kind)) windows.hide(kind);
  }
  if (want.keepOnTop !== undefined) windows.setKeepOnTop(want.keepOnTop);
  if (want.look !== undefined) setLook(want.look);
  buildMenu();
  return true;
}

async function onLink(url) {
  if (typeof url === "string" && url.startsWith("lifeflow://show")) return applyShowLink(url);
  const ok = await auth.handleDeepLink(url);
  if (connectWin && !connectWin.isDestroyed()) connectWin.webContents.send("lf:connect-result", ok);
  if (ok) await afterSignIn();
}

// one copy of the app; a lifeflow:// link opened while it runs reaches that copy
if (!app.requestSingleInstanceLock()) app.quit();
/**
 * The menu pops next to the skyling (the menu bar's sun can be hidden behind the notch or a full bar, so nothing depends on it):
 * from a right-click on the skyling, from opening LifeFlow again, and from the global shortcut. Under test it is counted, not opened.
 */
function popMenu() {
  if (TEST) globalThis.__menuPopups = (globalThis.__menuPopups ?? 0) + 1;
  if (TEST || !lastMenu) return;
  const w = windows.get("skyling");
  if (w && !w.isDestroyed()) {
    const b = w.getBounds();
    // beside the character, in the window's bottom right corner
    lastMenu.popup({ window: w, x: Math.max(0, b.width - 150), y: Math.max(0, b.height - 120) });
  } else lastMenu.popup();
}

/** LifeFlow opened again while it runs (Applications, Spotlight, Launchpad), or the shortcut: what is set to show comes back, and the menu opens. */
function reopen() {
  if (!signedIn) return showConnect();
  // opening LifeFlow again always brings back what is set to show, and the skyling in any case, so nothing can be lost
  if (prefs.read().box && !windows.isShown("box")) windows.show("box");
  if (!windows.isShown("skyling")) windows.show("skyling");
  // a character that is partly off the screen comes back to the corner
  windows.rescueSkyling();
  buildMenu();
  popMenu();
}
const SHORTCUT = "Alt+CommandOrControl+L";
const onShortcut = () => (signedIn ? popMenu() : showConnect());

app.on("second-instance", (_e, argv) => {
  const link = argv.find((a) => a.startsWith("lifeflow://"));
  if (link) void onLink(link);
  else reopen();
});
// the Mac's "open the app again": from Applications, Spotlight or Launchpad when it is already running
app.on("activate", () => {
  if (appReady) reopen();
});
app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("open-url", (e, url) => {
  e.preventDefault();
  void onLink(url);
});
if (!app.isPackaged && process.defaultApp && process.argv[1]) app.setAsDefaultProtocolClient("lifeflow", process.execPath, [path.resolve(process.argv[1])]);
else app.setAsDefaultProtocolClient("lifeflow");

app.whenReady().then(async () => {
  if (process.platform === "darwin") app.dock?.hide();
  windows.registerIpc();
  windows.setNameHandler(buildMenu);
  windows.setMenuHandler(popMenu);
  windows.setHiddenHandler(() => {
    noteHidden();
    buildMenu();
  });
  windows.setSignedOutHandler(() => {
    // a page found the session gone (signed out elsewhere, expired): back to Connect
    signedIn = false;
    showConnect();
    buildMenu();
  });
  look.registerIpc();
  ipcMain.on("lf:connect", () => auth.startConnect());
  // the skyling says a new version is ready, once (only its own window may ask)
  ipcMain.handle("lf:update-due", (e) => windows.get("skyling")?.webContents === e.sender && updater.sayOnce());
  tray = new Tray(trayIcon());
  tray.setToolTip("LifeFlow");
  signedIn = await auth.isSignedIn();
  buildMenu();
  if (signedIn) {
    startupDefaults();
    windows.restore();
  } else showConnect();
  if (TEST) {
    // tests have no browser and no operating system to hand over a link: they read the address and deliver the link themselves
    globalThis.__lifeflow = {
      reopen,
      onShortcut,
      shortcut: SHORTCUT,
      shortcutOn: () => globalShortcut.isRegistered(SHORTCUT),
      menu: () => lastMenu,
      auth,
      windows,
      onLink,
      applyShowLink,
      prefs,
      afterSignIn,
      signOut,
      state: () => ({ signedIn, ORIGIN, APP_URL }),
      showConnect,
      updater,
      look,
      menuLabels: () => (lastMenu ? lastMenu.items.map((i) => i.label) : []),
      menuClick: (n) => lastMenu?.items[n]?.click?.(),
    };
  }
  // opened by a lifeflow:// link on the very first start (Windows and Linux put it in argv)
  appReady = true;
  // a display plugged in or out, or rearranged: the skyling is looked for again
  for (const ev of ["display-added", "display-removed", "display-metrics-changed"]) screen.on(ev, () => windows.rescueSkyling());
  // Alt+Cmd+L pops the menu from anywhere, so nothing depends on finding the menu bar's sun; if another app has the keys, it is skipped quietly
  try {
    globalShortcut.register(SHORTCUT, onShortcut);
  } catch {
    /* taken or not allowed: the right-click and opening the app again still work */
  }
  // ⌥ Z calls the skyling to look (global, so no Input Monitoring); if another app has it, it is skipped quietly and the menu says so
  if (prefs.read().look !== false) look.registerKey();
  buildMenu();
  const link = process.argv.find((a) => a.startsWith("lifeflow://"));
  if (link) void onLink(link);
  // look for a newer version now and every 6 hours
  void updater.check();
  setInterval(() => void updater.check(), CHECK_EVERY_MS).unref();
});

// the menu bar keeps it alive with no windows
app.on("window-all-closed", () => {});
