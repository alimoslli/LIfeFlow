"use strict";
const path = require("node:path");
const { app, BrowserWindow, Menu, Tray, nativeImage, ipcMain, shell } = require("electron");
const { APP_URL, ORIGIN, TEST, appUrl } = require("./config.cjs");
const auth = require("./auth.cjs");
const windows = require("./windows.cjs");
const prefs = require("./prefs.cjs");

/**
 * LifeFlow for Mac (ADR 0036). A menu bar app: no Dock icon, no window of its own. The skyling, the wheel and the timeline are
 * LifeFlow's own /desktop pages in transparent always-on-top windows; this file only opens them, keeps the session and the menu.
 */
let tray = null;
let connectWin = null;
let signedIn = false;
let lastMenu = null;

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

async function afterSignIn() {
  signedIn = true;
  if (connectWin && !connectWin.isDestroyed()) connectWin.close();
  const p = prefs.read();
  // first time in: the skyling appears; later, whatever was open last time
  if (!p.skyling && !p.wheel && !p.timeline) prefs.write({ skyling: true });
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
      windows.isShown(kind) ? windows.hide(kind) : windows.show(kind);
      buildMenu();
    },
  });
  // a widget: off, or shown at one of its sizes
  const cap = (t) => t[0].toUpperCase() + t.slice(1);
  const widget = (kind, label) => ({
    label,
    enabled: signedIn,
    submenu: [
      {
        label: "Off",
        type: "radio",
        checked: !windows.isShown(kind),
        click: () => {
          windows.hide(kind);
          buildMenu();
        },
      },
      ...windows.KINDS[kind].sizes.map((size) => ({
        label: cap(size),
        type: "radio",
        checked: windows.isShown(kind) && windows.sizeNameOf(kind) === size,
        click: () => {
          windows.setSize(kind, size);
          windows.show(kind);
          buildMenu();
        },
      })),
    ],
  });
  const login = app.getLoginItemSettings().openAtLogin;
  lastMenu = Menu.buildFromTemplate([
    toggle("skyling", "Show skyling"),
    { label: `Talk to ${prefs.read().skylingName || "your skyling"}`, enabled: signedIn, click: () => void windows.talk() },
    widget("wheel", "Wheel"),
    widget("timeline", "Timeline"),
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
    { label: "Quit LifeFlow", role: "quit" },
  ]);
  tray.setContextMenu(lastMenu);
}

async function onLink(url) {
  const ok = await auth.handleDeepLink(url);
  if (connectWin && !connectWin.isDestroyed()) connectWin.webContents.send("lf:connect-result", ok);
  if (ok) await afterSignIn();
}

// one copy of the app; a lifeflow:// link opened while it runs reaches that copy
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", (_e, argv) => {
  const link = argv.find((a) => a.startsWith("lifeflow://"));
  if (link) void onLink(link);
});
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
  windows.setSignedOutHandler(() => {
    // a page found the session gone (signed out elsewhere, expired): back to Connect
    signedIn = false;
    showConnect();
    buildMenu();
  });
  ipcMain.on("lf:connect", () => auth.startConnect());
  tray = new Tray(trayIcon());
  tray.setToolTip("LifeFlow");
  signedIn = await auth.isSignedIn();
  buildMenu();
  if (signedIn) windows.restore();
  else showConnect();
  if (TEST) {
    // tests have no browser and no operating system to hand over a link: they read the address and deliver the link themselves
    globalThis.__lifeflow = { menu: () => lastMenu, auth, windows, onLink, afterSignIn, signOut, state: () => ({ signedIn, ORIGIN, APP_URL }), showConnect };
  }
  // opened by a lifeflow:// link on the very first start (Windows and Linux put it in argv)
  const link = process.argv.find((a) => a.startsWith("lifeflow://"));
  if (link) void onLink(link);
});

// the menu bar keeps it alive with no windows
app.on("window-all-closed", () => {});
