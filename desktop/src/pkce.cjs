"use strict";
const { createHash, randomBytes } = require("node:crypto");

/** PKCE (RFC 7636, S256): the app keeps the verifier, the site only ever sees its hash until the exchange. */
function makePkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomBytes(16).toString("base64url");
  return { verifier, challenge, state };
}

/** Reads lifeflow://auth?code=...&state=... Returns null for anything else. */
function parseDeepLink(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "lifeflow:" || u.hostname !== "auth") return null;
  const code = u.searchParams.get("code");
  const state = u.searchParams.get("state");
  if (!code || !state || code.length > 100 || state.length > 100) return null;
  return { code, state };
}

module.exports = { makePkce, parseDeepLink };
