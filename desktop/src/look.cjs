"use strict";
const { desktopCapturer, ipcMain, nativeImage, screen, shell, dialog, systemPreferences, globalShortcut } = require("electron");
const { ORIGIN, TEST } = require("./config.cjs");
const { step, REST } = require("./look-state.cjs");
const crop = require("./look-crop.cjs");
const { skylingFootprint } = require("./geometry.cjs");

/**
 * The skyling sees your screen (owner's yes, 2026-12-02). ⌥ Z (a global shortcut: no Input Monitoring) or pressing and holding the
 * skyling calls it: one picture of the screen under the pointer is taken and held in memory only, an overlay exists for the look (a thin
 * edge glow, a small note, the lasso, one card beside the circled area), and the live call starts with the picture. Everything the shell
 * may be doing is decided by look-state.cjs; this file only carries the effects out. Nothing runs from the rest state: no capture, no
 * overlay, no timer. The picture is never written to a file, and it is dropped the moment the look is over.
 */
const SHORTCUT = "Alt+Z";
const SCREEN_WORDS =
  "To look, LifeFlow needs your Mac's OK to record the screen. Nothing is recorded or kept. Open System Settings, tick LifeFlow, then reopen LifeFlow: a Mac asks for that once.";
const PRIVACY_PANE = "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture";

function createLook({ windows, isSignedIn, showConnect, onChange }) {
  let state = REST;
  let shot = null; // { image: NativeImage, display }
  let overlay = null;
  let overlayStage = "none";
  let ready = false;
  let queue = Promise.resolve();
  // which call is the look's own: a call that ended late (the last look's, hung up a moment ago) never ends a newer look
  let voiceId = 0;
  let keyOn = false;
  let keyTaken = false;
  const stats = { captures: 0, overlays: 0, calls: 0, dialogs: [] };

  const sky = () => {
    const w = windows.get("skyling");
    return w && !w.isDestroyed() ? w : null;
  };
  const say = (note) => {
    if (TEST) stats.dialogs.push(note);
    else void dialog.showMessageBox({ type: "info", message: "LifeFlow can't look yet", detail: note, buttons: ["OK"] });
  };

  /** One picture of the display under the pointer, at most 2560 on its long side (held while the look lasts, then dropped). */
  async function capture() {
    stats.captures++;
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    if (TEST && globalThis.__fakeShot) return { image: nativeImage.createFromBuffer(globalThis.__fakeShot), display };
    if (TEST && globalThis.__screenPermission && globalThis.__screenPermission !== "granted") throw new Error("permission");
    const px = { width: Math.round(display.size.width * display.scaleFactor), height: Math.round(display.size.height * display.scaleFactor) };
    const fit = crop.fitLongSide(px.width, px.height, 2560);
    if (process.platform === "darwin" && !TEST && systemPreferences.getMediaAccessStatus("screen") !== "granted") {
      // the first ask makes macOS show its own prompt (and list LifeFlow in the Screen Recording pane); the app needs a reopen after it is ticked
      await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 1, height: 1 } }).catch(() => []);
      throw new Error("permission");
    }
    const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: fit });
    const src = sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
    if (!src || src.thumbnail.isEmpty()) throw new Error("permission");
    return { image: src.thumbnail, display };
  }

  /** Its picture, as the call will see it: the whole screen, long side at most 1280, a JPEG at quality 80. */
  function wholeScreen() {
    const size = shot.image.getSize();
    const fit = crop.fitLongSide(size.width, size.height);
    return `data:image/jpeg;base64,${shot.image.resize({ width: fit.width, height: fit.height, quality: "good" }).toJPEG(80).toString("base64")}`;
  }

  function sendStage(extra = {}) {
    if (overlay && !overlay.isDestroyed() && ready) overlay.webContents.send("lf:look-stage", { stage: overlayStage, ...extra });
  }

  function openOverlay() {
    if (overlay && !overlay.isDestroyed()) return;
    stats.overlays++;
    const b = shot.display.bounds;
    overlay = windows.createLookWindow(b);
    ready = false;
    overlay.webContents.once("did-finish-load", () => {
      ready = true;
      sendStage();
    });
    overlay.once("ready-to-show", () => overlay.showInactive());
    // Esc ends a look from anywhere; the key is only taken while a look is open
    try {
      globalShortcut.register("Escape", () => dispatch("escape"));
    } catch {
      /* the page also listens */
    }
    overlay.on("closed", () => {
      overlay = null;
      ready = false;
    });
  }
  function closeOverlay() {
    try {
      globalShortcut.unregister("Escape");
    } catch {
      /* nothing to do */
    }
    overlayStage = "none";
    if (overlay && !overlay.isDestroyed()) overlay.destroy();
    overlay = null;
    ready = false;
  }

  async function run(effect) {
    if (effect === "capture") shot = await capture();
    else if (effect === "overlay:open") openOverlay();
    else if (effect.startsWith("overlay:stage:")) {
      overlayStage = effect.slice("overlay:stage:".length);
      if (overlay && !overlay.isDestroyed()) {
        // click-through everywhere except while the lasso is being drawn (the page opens its own card and note to the mouse)
        if (overlayStage === "circling") overlay.setIgnoreMouseEvents(false);
        else overlay.setIgnoreMouseEvents(true, { forward: true });
      }
      sendStage();
    } else if (effect === "overlay:close") closeOverlay();
    else if (effect === "drop") shot = null;
    else if (effect === "voice:start") await startVoice();
    else if (effect === "voice:stop") sky()?.webContents.send("lf:look-stop");
  }

  async function startVoice() {
    const w = windows.show("skyling");
    const armed = await windows.armMic();
    if (!armed.ok) {
      say(armed.reason || "LifeFlow needs the microphone to hear you.");
      return queueEvent("voiceEnded");
    }
    const id = ++voiceId;
    const send = () => !w.isDestroyed() && w.webContents.send("lf:look-start", { image: wholeScreen(), id });
    if (w.webContents.isLoading()) w.webContents.once("did-finish-load", () => setTimeout(send, 400));
    else send();
  }

  function dispatch(event) {
    if (TEST) (stats.events ??= []).push(event);
    queue = queue.then(async () => {
      const r = step(state, event);
      state = r.state;
      if (event === "call" && r.state.voice) stats.calls++;
      try {
        for (const effect of r.effects) await run(effect);
      } catch (e) {
        // no permission (or nothing to capture): the look never started, so nothing is left open
        if (TEST) stats.errors = [...(stats.errors ?? []), String(e && e.stack ? e.stack : e).slice(0, 400)];
        state = REST;
        shot = null;
        closeOverlay();
        sky()?.webContents.send("lf:look-stop");
        say(e instanceof Error && e.message === "permission" ? SCREEN_WORDS : "LifeFlow couldn't look at your screen just now. Try again in a moment.");
        if (e instanceof Error && e.message === "permission" && !TEST) {
          // offered once, in the same words: the pane where the tick is
          void shell.openExternal(PRIVACY_PANE);
        }
      }
    });
    return queue;
  }
  const queueEvent = (e) => void dispatch(e);

  /** ⌥ Z. Off when the person turned looking off; a signed-out app opens Connect. */
  function onKey() {
    if (!isSignedIn()) return showConnect();
    if (!on()) return;
    void dispatch("call");
  }
  let enabled = () => true;
  const on = () => enabled();

  function registerKey() {
    keyTaken = false;
    keyOn = false;
    try {
      keyOn = globalShortcut.register(SHORTCUT, onKey);
    } catch {
      keyOn = false;
    }
    keyTaken = !keyOn;
  }
  function unregisterKey() {
    try {
      globalShortcut.unregister(SHORTCUT);
    } catch {
      /* nothing to do */
    }
    keyOn = false;
  }

  const fromPage = (e, path) => {
    try {
      const u = new URL(e.senderFrame?.url ?? "");
      return u.origin === ORIGIN && u.pathname === path;
    } catch {
      return false;
    }
  };

  function registerIpc() {
    // the skyling: pressed and held (the backup when ⌥ Z is taken) and the call ended
    ipcMain.on("lf:look-call", (e) => fromPage(e, "/desktop/skyling") && isSignedIn() && on() && void dispatch(state.voice ? "noop" : "call"));
    ipcMain.on("lf:look-ended", (e, id) => fromPage(e, "/desktop/skyling") && id === voiceId && void dispatch("voiceEnded"));
    // the overlay
    ipcMain.handle("lf:look-init", (e) => {
      if (!fromPage(e, "/desktop/look") || !overlay) return null;
      const b = shot ? shot.display.bounds : overlay.getBounds();
      const s = sky();
      let skyling = null;
      if (s) {
        const sb = s.getBounds();
        // the character's own corner of its window (the rest is bubble room)
        const fp = skylingFootprint(sb, s.__orient);
        skyling = { x: fp.x - b.x, y: fp.y - b.y, width: fp.width, height: fp.height };
      }
      return { stage: overlayStage, width: b.width, height: b.height, skyling };
    });
    ipcMain.on("lf:look-circle", (e) => fromPage(e, "/desktop/look") && void dispatch("circle"));
    ipcMain.on("lf:look-cancel", (e) => fromPage(e, "/desktop/look") && void dispatch("lassoCancel"));
    ipcMain.on("lf:look-card-closed", (e) => fromPage(e, "/desktop/look") && void dispatch("cardClosed"));
    ipcMain.on("lf:look-read-done", (e) => fromPage(e, "/desktop/look") && void dispatch("readDone"));
    ipcMain.on("lf:look-end", (e) => fromPage(e, "/desktop/look") && void dispatch("escape"));
    // a saved card: the day box and the skyling hear it (the nudge carries no content)
    ipcMain.on("lf:look-saved", (e) => {
      if (!fromPage(e, "/desktop/look")) return;
      for (const kind of ["box", "skyling"]) {
        const w = windows.get(kind);
        if (w && !w.isDestroyed()) w.webContents.send("lf:changed");
      }
      sky()?.webContents.send("lf:look-cheer");
      onChange?.();
    });
    // the circled part: its points are in the overlay's own pixels. Answers the picture to read (white outside the loop, long side at most 1280) or null
    ipcMain.handle("lf:look-lasso", async (e, raw) => {
      if (!fromPage(e, "/desktop/look") || !shot) return null;
      const loop = crop.cleanLoop(raw);
      await dispatch("lassoDone");
      if (!loop || state.stage !== "reading") {
        await dispatch("lassoCancel");
        return null;
      }
      const size = shot.image.getSize();
      const k = size.width / shot.display.bounds.width; // picture pixels per overlay pixel
      const px = loop.map((p) => ({ x: p.x * k, y: p.y * k }));
      const rect = crop.loopRect(px, size.width, size.height);
      if (!rect) {
        await dispatch("cardClosed");
        return null;
      }
      const part = shot.image.crop(rect);
      const bitmap = Buffer.from(part.toBitmap());
      crop.whiteOutside(
        bitmap,
        rect.width,
        rect.height,
        px.map((p) => ({ x: p.x - rect.x, y: p.y - rect.y })),
      );
      // toBitmap and createFromBitmap agree on byte order (BGRA on a little-endian machine), so the white stays white
      const painted = nativeImage.createFromBitmap(bitmap, { width: rect.width, height: rect.height });
      const fit = crop.fitLongSide(rect.width, rect.height);
      if (TEST) {
        // what was sent, in numbers only (never the picture): its size, and a pixel at the box's corner (outside the loop) and at its middle (inside it)
        const at = (x, y) => [...bitmap.subarray((y * rect.width + x) * 4, (y * rect.width + x) * 4 + 4)];
        stats.lastCrop = { width: fit.width, height: fit.height, corner: at(0, 0), middle: at(Math.floor(rect.width / 2), Math.floor(rect.height / 2)) };
      }
      const jpeg = painted.resize({ width: fit.width, height: fit.height, quality: "good" }).toJPEG(80);
      return {
        image: `data:image/jpeg;base64,${jpeg.toString("base64")}`,
        // the circled box in the overlay's own pixels, for the card to sit beside
        area: { x: rect.x / k, y: rect.y / k, width: rect.width / k, height: rect.height / k },
      };
    });
  }

  return {
    SHORTCUT,
    SCREEN_WORDS,
    state: () => state,
    stats,
    dispatch,
    pressKey: onKey,
    registerIpc,
    registerKey,
    unregisterKey,
    keyOn: () => keyOn,
    keyTaken: () => keyTaken,
    setEnabled: (fn) => (enabled = fn),
    overlay: () => overlay,
    held: () => !!shot,
  };
}

module.exports = { createLook, SHORTCUT, SCREEN_WORDS };
