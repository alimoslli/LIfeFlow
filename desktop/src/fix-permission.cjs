"use strict";
/**
 * "Fix screen permission" (owner's yes, 2026-12-03). A new unsigned build has a new identity to macOS, so the Screen Recording tick no
 * longer matches. This clears LifeFlow's old entry (fixed command, fixed arguments, no shell), asks again so macOS lists LifeFlow and
 * shows its prompt, opens the pane where the tick is, and says what to do next. Everything it touches is passed in, so a test can fake it.
 */
const BUNDLE_ID = "com.lifeflow.desktop";
const PANE = "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture";
const FIX_NOTE = "Turn LifeFlow on in the list, then quit and reopen LifeFlow.";
const FIX_LABEL = "Fix screen permission";

function createFixPermission({ execFile, desktopCapturer, shell, say, platform = process.platform }) {
  let running = false;
  return async function fix() {
    if (platform !== "darwin" || running) return false;
    running = true;
    try {
      // the reset can fail when there was no entry yet: the ask below still works, so go on
      await new Promise((resolve) => execFile("/usr/bin/tccutil", ["reset", "ScreenCapture", BUNDLE_ID], () => resolve()));
      await Promise.resolve(desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 1, height: 1 } })).catch(() => []);
      await Promise.resolve(shell.openExternal(PANE)).catch(() => {});
      say(FIX_NOTE);
      return true;
    } finally {
      running = false;
    }
  };
}

module.exports = { createFixPermission, BUNDLE_ID, PANE, FIX_NOTE, FIX_LABEL };
