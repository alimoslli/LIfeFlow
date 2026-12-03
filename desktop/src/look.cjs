"use strict";
const { desktopCapturer, ipcMain, nativeImage, screen, shell, dialog, systemPreferences, globalShortcut } = require("electron");
const { ORIGIN, TEST } = require("./config.cjs");
const { step, REST } = require("./look-state.cjs");
const crop = require("./look-crop.cjs");
const { createPointer, frameOf, cropFrame } = require("./point.cjs");
const { skylingFootprint } = require("./geometry.cjs");
const prefs = require("./prefs.cjs");
const { createFixPermission, FIX_LABEL } = require("./fix-permission.cjs");
const { execFile } = require("node:child_process");

/**
 * The skyling sees your screen (owner's yes, 2026-12-02). ⌥ Z (a global shortcut: no Input Monitoring) or pressing and holding the
 * skyling calls it: one picture of the screen under the pointer is taken and held in memory only, an overlay exists for the look (a thin
 * edge glow, a small note, the lasso, one card beside the circled area), and the live call starts with the picture. Everything the shell
 * may be doing is decided by look-state.cjs; this file only carries the effects out. Nothing runs from the rest state: no capture, no
 * overlay, no timer. The picture is never written to a file, and it is dropped the moment the look is over.
 */
const SHORTCUT = "Alt+Z";
/** ⌥ ⇧ Z starts the circle directly (a second chord rather than a double tap: no timing to learn, no clash with ⌥ Z ending a look). */
const CIRCLE_SHORTCUT = "Alt+Shift+Z";
const SCREEN_WORDS =
  "To look, LifeFlow needs your Mac's OK to record the screen. Nothing is recorded or kept. Open System Settings, tick LifeFlow, then reopen LifeFlow: a Mac asks for that once. If it still says no after an update, choose Fix screen permission.";

function createLook({ windows, isSignedIn, showConnect, onChange }) {
  let state = REST;
  let shot = null; // { image: NativeImage, display }
  let overlay = null;
  let glow = null;
  let glowReady = false;
  let overlayStage = "none";
  let ready = false;
  let queue = Promise.resolve();
  // which call is the look's own: a call that ended late (the last look's, hung up a moment ago) never ends a newer look
  let voiceId = 0;
  // the newest picture sent into the call (the whole screen or the circled part), for mapping a point back to the screen; dropped with the look
  let frame = null;
  // a look asked for in a call that is going on could not take its picture (the old one is then dropped, never offered as "right now")
  let lookNowFailed = false;
  let keyOn = false;
  let keyTaken = false;
  let circleKeyOn = false;
  const stats = { pulses: 0, captures: 0, overlays: 0, glows: 0, glowLog: [], order: [], calls: 0, dialogs: [] };

  const sky = () => {
    const w = windows.get("skyling");
    return w && !w.isDestroyed() ? w : null;
  };
  // pointing (point.cjs): one ring in the overlay and the skyling beside the spot, then home
  const pointer = createPointer({
    sky,
    overlay: () => (overlay && !overlay.isDestroyed() && ready ? overlay : null),
    frame: () => frame,
    areaOf: (b) => screen.getDisplayMatching(b).workArea,
    othersOf: () => {
      const box = windows.get("box");
      return box && !box.isDestroyed() && box.isVisible() ? [box.getBounds()] : [];
    },
  });
  const say = (note) => {
    if (TEST) stats.dialogs.push(note);
    else void dialog.showMessageBox({ type: "info", message: "LifeFlow can't look yet", detail: note, buttons: ["OK"] });
  };
  const fixScreenPermission = createFixPermission({ execFile, desktopCapturer, shell, say });
  /** The same fix, offered in the message when a look fails for want of the permission. */
  const sayWithFix = async (note) => {
    if (TEST) return stats.dialogs.push(note);
    const r = await dialog.showMessageBox({
      type: "info",
      message: "LifeFlow can't look yet",
      detail: note,
      buttons: [FIX_LABEL, "OK"],
      defaultId: 0,
      cancelId: 1,
    });
    if (r.response === 0) await fixScreenPermission();
  };

  /** One picture of the display under the pointer, at its full native pixel size (held in memory while the look lasts, then dropped). */
  async function capture(same) {
    stats.captures++;
    // a new picture during a look is of the display the look is on (its lasso and card are drawn there), never wherever the pointer went
    const display = same ?? screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    if (TEST && globalThis.__fakeShot) return { image: nativeImage.createFromBuffer(globalThis.__fakeShot), display };
    if (TEST && globalThis.__screenPermission && globalThis.__screenPermission !== "granted") throw new Error("permission");
    // the display's own pixels (bounds x scale factor): never a smaller picture that is drawn larger later
    const px = { width: Math.round(display.size.width * display.scaleFactor), height: Math.round(display.size.height * display.scaleFactor) };
    if (process.platform === "darwin" && !TEST && systemPreferences.getMediaAccessStatus("screen") !== "granted") {
      // the first ask makes macOS show its own prompt (and list LifeFlow in the Screen Recording pane); the app needs a reopen after it is ticked
      await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 1, height: 1 } }).catch(() => []);
      throw new Error("permission");
    }
    const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: px });
    const src = sources.find((s) => s.display_id === String(display.id)) ?? sources[0];
    if (!src || src.thumbnail.isEmpty()) throw new Error("permission");
    return { image: src.thumbnail, display };
  }

  /** Draws a picture at a size and encodes it (PNG, and JPEG at the asked quality, 92 first): `pickEncoding` takes the smaller that fits. */
  const encoder = (img) => {
    let last = null; // the picture at the last size asked for, and its PNG (the same for every quality)
    return (w, h, quality = crop.JPEG_QUALITY) => {
      if (!last || last.w !== w || last.h !== h) {
        const size = img.getSize();
        const v = w === size.width && h === size.height ? img : img.resize({ width: w, height: h, quality: "best" });
        last = { w, h, v, png: v.toPNG() };
      }
      return { png: last.png, jpeg: last.v.toJPEG(quality) };
    };
  };
  const note = (kind, e, native) => {
    if (TEST) stats[kind] = { width: e.width, height: e.height, mime: e.mime, bytes: e.buffer.length, native, shrunk: e.shrunk };
  };

  /** Its picture, as the call will see it: the whole screen at up to 2048 on the long side, the smaller of PNG and JPEG 92 that fits one message. */
  function wholeScreen() {
    const size = shot.image.getSize();
    const e = crop.pickEncoding(size.width, size.height, encoder(shot.image), crop.CALL_BUDGET_BYTES);
    note("lastWhole", e, size);
    return crop.dataUrl(e);
  }

  function pulseGlow() {
    stats.pulses++;
    if (glow && !glow.isDestroyed() && glowReady) glow.webContents.send("lf:glow-pulse");
  }
  const glowStage = () => ({ stage: overlayStage, voice: state.voice, name: prefs.read().skylingName || "Your skyling" });
  function sendGlow() {
    if (glow && !glow.isDestroyed() && glowReady) glow.webContents.send("lf:glow-stage", glowStage());
  }

  function sendStage(extra = {}) {
    if (overlay && !overlay.isDestroyed() && ready) overlay.webContents.send("lf:look-stage", { stage: overlayStage, ...extra });
    sendGlow();
  }

  function openOverlay() {
    if (overlay && !overlay.isDestroyed()) return;
    stats.overlays++;
    const b = shot.display.bounds;
    // the glow and the note are a window of their own (a file of ours, no network), made for every look and destroyed after it
    stats.glows++;
    glowReady = false;
    glow = windows.createGlowWindow(b);
    stats.order.push(`glow:${stats.captures}`);
    const mine = glow;
    mine.once(
      "ready-to-show",
      () => TEST && stats.glowLog.push({ onTop: mine.isAlwaysOnTop(), visible: mine.isVisible(), protected: !!mine.__protected, id: mine.id }),
    );
    mine.on("closed", () => {
      if (glow === mine) {
        glow = null;
        glowReady = false;
      }
    });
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
    // a look that is over takes any point with it: home at once, the ring gone, the picture's frame forgotten
    pointer.end({ instant: true });
    frame = null;
    // a look is over: the call it had is no longer anyone's, so its end (which reaches us a moment later from the skyling's page) can never
    // close the NEXT look, whose own number is only given when its call starts
    voiceId++;
    try {
      globalShortcut.unregister("Escape");
    } catch {
      /* nothing to do */
    }
    overlayStage = "none";
    if (glow && !glow.isDestroyed()) glow.destroy();
    glow = null;
    glowReady = false;
    if (overlay && !overlay.isDestroyed()) overlay.destroy();
    overlay = null;
    ready = false;
  }

  async function run(effect) {
    if (effect === "overlay:reset") closeOverlay();
    else if (effect === "capture") {
      shot = await capture(overlay && !overlay.isDestroyed() && shot ? shot.display : undefined);
      stats.order.push(`capture:${stats.captures}`);
    } else if (effect === "overlay:open") openOverlay();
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

  async function startVoice(image) {
    const w = windows.show("skyling");
    const armed = await windows.armMic();
    if (!armed.ok) {
      say(armed.reason || "LifeFlow needs the microphone to hear you.");
      return queueEvent("voiceEnded");
    }
    const id = ++voiceId;
    // the picture this call starts with is the whole screen, or the circled part whose frame the circle already set
    if (!image && shot) frame = frameOf(shot.display.bounds);
    const send = () => !w.isDestroyed() && w.webContents.send("lf:look-start", { image: image ?? wholeScreen(), id });
    if (w.webContents.isLoading()) w.webContents.once("did-finish-load", () => setTimeout(send, 400));
    else send();
  }

  function dispatch(event) {
    if (TEST) (stats.events ??= []).push(event);
    queue = queue.then(async () => {
      const before = state;
      const r = step(state, event);
      state = r.state;
      if (TEST) (stats.trace ??= []).push(`${event} -> ${JSON.stringify(r.state)} [${r.effects.join(",")}]`);
      if (event === "call" && r.state.voice) stats.calls++;
      try {
        for (const effect of r.effects) await run(effect);
      } catch (e) {
        // no permission (or nothing to capture): the look never started, so nothing is left open
        if (TEST) stats.errors = [...(stats.errors ?? []), String(e && e.stack ? e.stack : e).slice(0, 400)];
        if (event === "lookNow") {
          // a look asked for in a call that is going on: the call carries on (it is told, in words, that no picture came); only what this look opened closes
          state = before;
          lookNowFailed = true;
          // the picture held from the earlier look is NOT the screen right now: it is dropped, and no point is mapped through it
          shot = null;
          frame = null;
          if (before.stage === "none") closeOverlay();
        } else {
          state = REST;
          shot = null;
          closeOverlay();
          sky()?.webContents.send("lf:look-stop");
        }
        if (e instanceof Error && e.message === "permission") void sayWithFix(SCREEN_WORDS);
        else say("LifeFlow couldn't look at your screen just now. Try again in a moment.");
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
  /** ⌥ ⇧ Z: the circle, straight away (from rest it starts a look with no call; during a look it opens the lasso). */
  function onCircleKey() {
    if (!isSignedIn()) return showConnect();
    if (!on()) return;
    void dispatch("circle");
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
    try {
      circleKeyOn = globalShortcut.register(CIRCLE_SHORTCUT, onCircleKey);
    } catch {
      circleKeyOn = false;
    }
  }
  function unregisterKey() {
    try {
      globalShortcut.unregister(CIRCLE_SHORTCUT);
    } catch {
      /* nothing to do */
    }
    circleKeyOn = false;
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

  const fromGlow = (e) => {
    try {
      const u = new URL(e.senderFrame?.url ?? "");
      return u.protocol === "file:" && u.pathname.endsWith("/look-glow.html") && !!glow && e.sender === glow.webContents;
    } catch {
      return false;
    }
  };

  function registerIpc() {
    // the skyling: pressed and held (the backup when ⌥ Z is taken) and the call ended
    ipcMain.on("lf:look-call", (e) => fromPage(e, "/desktop/skyling") && isSignedIn() && on() && void dispatch(state.voice ? "noop" : "call"));
    ipcMain.on("lf:look-ended", (e, id) => fromPage(e, "/desktop/skyling") && id === voiceId && void dispatch("voiceEnded"));
    // the call asked to look (their words, never on its own): one fresh picture of the screen, handed over once and kept only in memory
    ipcMain.handle("lf:look-now", async (e) => {
      if (!fromPage(e, "/desktop/skyling")) return { ok: false, reason: "Not available here." };
      if (!isSignedIn()) return { ok: false, reason: "LifeFlow isn't connected." };
      if (!on()) return { ok: false, reason: 'Looking is turned off. They can turn on "Look when I ask" in the menu bar.' };
      const mine = state.voice;
      const wasOpen = !!(overlay && !overlay.isDestroyed());
      lookNowFailed = false;
      await dispatch("lookNow");
      if (lookNowFailed || !shot || !state.voice) return { ok: false, reason: "I couldn't look at their screen just now, so nothing was looked at." };
      frame = frameOf(shot.display.bounds);
      // the glow is clearly seen on EVERY look: a look made while one is already open pulses it once
      if (wasOpen) pulseGlow();
      // a look that began with the call has its number; one made in a plain call gets its own, so its end (the call's) closes it
      return { ok: true, image: wholeScreen(), id: mine ? voiceId : ++voiceId };
    });
    // show where: x and y in the newest picture. Answered at once; the ring and the glide go on by themselves and end by themselves
    ipcMain.handle("lf:point", (e, raw) => {
      if (!fromPage(e, "/desktop/skyling")) return { ok: false, reason: "Not available here." };
      const x = Number(raw?.x);
      const y = Number(raw?.y);
      return pointer.point({ x, y, label: typeof raw?.label === "string" ? raw.label.slice(0, 40) : undefined, reduced: !!raw?.reduced });
    });
    ipcMain.on("lf:point-end", (e) => fromPage(e, "/desktop/skyling") && pointer.end());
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
    ipcMain.on("lf:look-circle", (e) => (fromPage(e, "/desktop/look") || fromPage(e, "/desktop/skyling")) && on() && isSignedIn() && void dispatch("circle"));
    // the glow window (a file of ours): ready, its buttons, and the mouse over its note
    ipcMain.on("lf:glow-ready", (e) => {
      if (!fromGlow(e)) return;
      glowReady = true;
      sendGlow();
    });
    ipcMain.on("lf:glow-circle", (e) => fromGlow(e) && void dispatch("circle"));
    ipcMain.on("lf:glow-end", (e) => fromGlow(e) && void dispatch("escape"));
    ipcMain.on("lf:glow-interactive", (e, on) => fromGlow(e) && glow && !glow.isDestroyed() && glow.setIgnoreMouseEvents(!on, { forward: true }));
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
      const part = shot.image.crop(rect); // the circled box at the screen's own pixels, cut from the full-size picture
      const bitmap = Buffer.from(part.toBitmap());
      crop.whiteOutside(
        bitmap,
        rect.width,
        rect.height,
        px.map((p) => ({ x: p.x - rect.x, y: p.y - rect.y })),
      );
      // toBitmap and createFromBitmap agree on byte order (BGRA on a little-endian machine), so the white stays white
      const painted = nativeImage.createFromBitmap(bitmap, { width: rect.width, height: rect.height });
      // the crop at its own pixels (long side at most 2048, never larger): the smaller of PNG and JPEG 92. One for the live call (one data-channel
      // message), one for the schedule reader (a web request); the same picture when the first already fits.
      const enc = encoder(painted);
      const forCall = crop.pickEncoding(rect.width, rect.height, enc, crop.CALL_BUDGET_BYTES);
      const forRead = forCall.shrunk ? crop.pickEncoding(rect.width, rect.height, enc, crop.READ_BUDGET_BYTES) : forCall;
      if (TEST) {
        // what was sent, in numbers only (never the picture): its sizes, and a pixel at the box's corner (outside the loop) and at its middle (inside it)
        const at = (x, y) => [...bitmap.subarray((y * rect.width + x) * 4, (y * rect.width + x) * 4 + 4)];
        note("lastCrop", forCall, { width: rect.width, height: rect.height });
        stats.lastCrop.corner = at(0, 0);
        stats.lastCrop.middle = at(Math.floor(rect.width / 2), Math.floor(rect.height / 2));
        stats.lastCrop.read = { width: forRead.width, height: forRead.height, mime: forRead.mime, bytes: forRead.buffer.length };
      }
      // the circled part is now the newest picture: a point is mapped through its box
      frame = cropFrame(shot.display.bounds, rect, size);
      // a circle during a call goes INTO the call; with no call open, it starts one with the circled part as its picture
      let call = state.voice;
      if (call) sky()?.webContents.send("lf:look-circled", { image: crop.dataUrl(forCall), id: voiceId });
      else {
        await dispatch("voiceOn");
        call = true;
        void startVoice(crop.dataUrl(forCall));
      }
      return {
        image: crop.dataUrl(forRead),
        call,
        // the circled box in the overlay's own pixels, for the card to sit beside
        area: { x: rect.x / k, y: rect.y / k, width: rect.width / k, height: rect.height / k },
      };
    });
  }

  return {
    SHORTCUT,
    CIRCLE_SHORTCUT,
    SCREEN_WORDS,
    fixScreenPermission,
    pressCircleKey: onCircleKey,
    circleKeyOn: () => circleKeyOn,
    glow: () => glow,
    pointer,
    frame: () => frame,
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

module.exports = { createLook, SHORTCUT, CIRCLE_SHORTCUT, SCREEN_WORDS };
