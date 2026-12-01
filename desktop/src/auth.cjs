"use strict";
const { session, shell } = require("electron");
const { ORIGIN, SESSION_COOKIE, PARTITION, TEST, appUrl } = require("./config.cjs");
const { makePkce, parseDeepLink } = require("./pkce.cjs");

const PENDING_MS = 10 * 60_000;
let pending = null; // { verifier, state, at }
const lastConnectUrl = { value: null }; // for tests: there is no browser to open

const ses = () => session.fromPartition(PARTITION);

/**
 * Sign in once (ADR 0036). The person's own browser opens LifeFlow's sign-in (passkeys, two steps, every rule on the site); the
 * site hands back a one-time code over lifeflow://auth, and this trades it, with the verifier only this app knows, for the
 * app's own session. The session is a cookie in Electron's session store (the operating system's keychain protects it on
 * macOS), never a plain file.
 */
function startConnect() {
  const p = makePkce();
  pending = { verifier: p.verifier, state: p.state, at: Date.now() };
  const url = `${ORIGIN}/desktop/connect?challenge=${encodeURIComponent(p.challenge)}&state=${encodeURIComponent(p.state)}`;
  lastConnectUrl.value = url;
  if (!TEST) void shell.openExternal(url);
  return url;
}

/** Handles a lifeflow:// link. Resolves to true when the app is signed in afterwards. */
async function handleDeepLink(raw) {
  const link = parseDeepLink(raw);
  const p = pending;
  // a stray lifeflow://auth link (a web page can open one) with the wrong state, or with nothing pending, changes nothing
  if (!link || !p || link.state !== p.state) return false;
  pending = null; // the matching link gets one try: it never works twice
  if (Date.now() - p.at > PENDING_MS) return false;
  let res;
  try {
    res = await fetch(`${ORIGIN}/api/desktop/exchange`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: link.code, verifier: p.verifier }),
    });
  } catch {
    return false;
  }
  if (!res.ok) return false;
  const { token, expiresAt } = await res.json();
  if (typeof token !== "string" || !token) return false;
  const secure = ORIGIN.startsWith("https:");
  await ses().cookies.set({
    url: ORIGIN,
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure,
    sameSite: "lax",
    expirationDate: Math.floor(new Date(expiresAt).getTime() / 1000),
  });
  return true;
}

async function isSignedIn() {
  const found = await ses().cookies.get({ url: ORIGIN, name: SESSION_COOKIE });
  return found.length > 0;
}

/** Ends the session at the server, then forgets it here. */
async function signOut() {
  try {
    await ses().fetch(`${ORIGIN}/api/desktop/signout`, { method: "POST" });
  } catch {
    // offline: the local copy still goes, and the server's session expires by itself
  }
  await ses().cookies.remove(ORIGIN, SESSION_COOKIE);
  await ses().clearStorageData();
}

module.exports = { startConnect, handleDeepLink, isSignedIn, signOut, lastConnectUrl, appUrl };
