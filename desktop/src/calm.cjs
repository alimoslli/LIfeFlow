"use strict";
/**
 * The calm rules of LifeFlow for Mac (owner, 2026-12-02): pure, so the shell's tests can check them without a screen.
 *  - Only the skyling shows by default. The day box (the wheel that opens into the timeline) is the person's choice.
 *  - The box sits like a desktop widget: behind every app window (windows.cjs puts it at the desktop-icon level, desktop-level.cjs), on every desktop (Space). The skyling is
 *    the companion and stays on top unless the person turns that off.
 *  - Nothing can be lost: closing says once how to bring things back, and every path back (menu, right-click, opening LifeFlow
 *    again, the "On your Mac" door in Settings) works whatever the state.
 *  - A lifeflow://show link (the Settings door) is read strictly: exact known keys with an exact "1" or "0", nothing else.
 */

/** Bump when a default changes in a way that must reach installs that already ran. */
const CALM_VERSION = 1;

/** What a first run (the first connection on a new install) writes: the skyling alone, kept on top, starting at login. */
function firstRunPatch(p) {
  if (p.introduced) return null;
  return { introduced: true, calm: CALM_VERSION, skyling: true, box: false, keepOnTop: true, hintPending: true, wantLogin: true };
}

/**
 * An install that ran before (it turned the wheel and the timeline on by itself at the first connection): they go off, once, and
 * the skyling alone stays. The old per-window keys are dropped. Nothing changes again after this.
 */
function calmPatch(p) {
  if (!p.introduced || (p.calm ?? 0) >= CALM_VERSION) return null;
  return { calm: CALM_VERSION, wheel: false, timeline: false, box: false, keepOnTop: p.keepOnTop !== false };
}

/** The one patch to apply when someone is signed in: a first run, or the calming of an older install, or nothing. */
const startupPatch = (p) => firstRunPatch(p) ?? calmPatch(p);

/** How a window sits: the skyling on top (unless turned off), the box not on top (its real level is desktop-level.cjs); both on every desktop. */
function windowSetup(kind, p) {
  if (kind === "skyling") {
    const onTop = p.keepOnTop !== false;
    return { alwaysOnTop: onTop, level: onTop ? "floating" : null, allWorkspaces: true, overFullScreen: onTop };
  }
  return { alwaysOnTop: false, level: null, allWorkspaces: true, overFullScreen: false };
}

const SHOW_KEYS = { skyling: "skyling", box: "box", top: "keepOnTop", look: "look" };

/**
 * lifeflow://show?skyling=1&box=0&top=1 from the Settings door. Only the exact host "show", and only the keys skyling, box and top,
 * each with exactly one value, "1" or "0". Anything else is ignored. Returns { skyling?, box?, keepOnTop? } or null when nothing valid.
 * It never carries an address, a path or a page: nothing a link says can navigate a window.
 */
function parseShowLink(raw) {
  let u;
  try {
    u = new URL(String(raw));
  } catch {
    return null;
  }
  if (u.protocol !== "lifeflow:" || u.hostname !== "show" || u.username || u.password || (u.pathname !== "" && u.pathname !== "/")) return null;
  const out = {};
  for (const [param, key] of Object.entries(SHOW_KEYS)) {
    const all = u.searchParams.getAll(param);
    if (all.length === 1 && (all[0] === "1" || all[0] === "0")) out[key] = all[0] === "1";
  }
  return Object.keys(out).length ? out : null;
}

/** The words said once, when a window is put away, so nothing is ever lost (the menu bar's sun can be hidden, so the other ways come first). */
const HIDDEN_NOTE =
  "It's hidden, not gone. Open LifeFlow again, or turn it on in LifeFlow's Settings under On your Mac, or use the sun in your menu bar (right-click the skyling for the same menu).";

module.exports = { CALM_VERSION, firstRunPatch, calmPatch, startupPatch, windowSetup, parseShowLink, HIDDEN_NOTE };
