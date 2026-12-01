"use strict";
const { app } = require("electron");

/** Where LifeFlow lives. Tests and development point it at a local server with LIFEFLOW_URL; the cookie is only ever set for this origin. */
// A packaged build only ever talks to LifeFlow itself: the address override and test mode exist for development and tests only.
const DEV = !app.isPackaged;
const APP_URL = ((DEV && process.env.LIFEFLOW_URL) || "https://lifeflowweb.com").replace(/\/+$/, "");
const ORIGIN = new URL(APP_URL).origin;
const SESSION_COOKIE = "bf_session";
const PARTITION = "persist:lifeflow";

/** The windows only ever show LifeFlow's own /desktop pages. */
function isWindowUrl(raw) {
  try {
    const u = new URL(raw);
    return u.origin === ORIGIN && (u.pathname === "/desktop" || u.pathname.startsWith("/desktop/")) && !u.pathname.startsWith("/desktop/connect");
  } catch {
    return false;
  }
}

/** A path inside LifeFlow ("/jarvis", "/?stop=x") as a full address, or null if it isn't a plain path. */
function appUrl(path) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return null;
  return ORIGIN + path;
}

module.exports = { APP_URL, ORIGIN, SESSION_COOKIE, PARTITION, isWindowUrl, appUrl, TEST: DEV && process.env.LIFEFLOW_TEST === "1" };
