import { createHash, timingSafeEqual } from "node:crypto";
import type { Database } from "../db/client";
import { saveChallenge, takeChallenge } from "./challenges";
import { createSession, sessionSkippedSecondStep } from "./sessions";

/**
 * LifeFlow for Mac signs in once (owner's yes, 2026-12-01; ADR 0036). The person signs in on the site as always (passkey, two
 * steps, every rule in "Sign-in security"), taps Connect, and the site mints a code. Only its hash is stored (auth_challenges),
 * it lives 60 seconds, works once, is bound to the user and to the PKCE challenge the app sent first, and is exchanged for a
 * session only with the matching verifier. The session is marked as one that skipped the second step, so it never opens /admin
 * and can never mint another code.
 */
export const DESKTOP_CODE_TTL_MS = 60_000;
export const DESKTOP_USER_AGENT = "LifeFlow desktop";

export class DesktopConnectError extends Error {}

const B64URL_43 = /^[A-Za-z0-9_-]{43}$/;
export const isCodeChallenge = (v: unknown): v is string => typeof v === "string" && B64URL_43.test(v);
export const isDesktopState = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(v);
export const isVerifier = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{43,128}$/.test(v);

const challengeOf = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

/** Mints a code for the person behind `sessionToken`. Refuses a session that skipped the second step, and a malformed challenge. */
export async function mintDesktopCode(db: Database, userId: string, sessionToken: string, codeChallenge: string) {
  if (!isCodeChallenge(codeChallenge)) throw new DesktopConnectError("Not allowed.");
  if (await sessionSkippedSecondStep(db, sessionToken)) throw new DesktopConnectError("Not allowed.");
  const { token } = await saveChallenge(db, "desktop-code", codeChallenge, userId, DESKTOP_CODE_TTL_MS);
  return token;
}

/** Spends a code (once). With the right verifier it starts the app's own session; otherwise null, and the code is gone either way. */
export async function exchangeDesktopCode(db: Database, code: unknown, verifier: unknown) {
  if (typeof code !== "string" || !isVerifier(verifier)) return null;
  const ch = await takeChallenge(db, "desktop-code", code);
  if (!ch?.userId) return null;
  const want = Buffer.from(ch.challenge);
  const got = Buffer.from(challengeOf(verifier));
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  // secondStepSkipped: a desktop session never opens /admin and can't connect another app.
  const s = await createSession(db, ch.userId, DESKTOP_USER_AGENT, { secondStepSkipped: true });
  return { userId: ch.userId, token: s.token, expiresAt: s.expiresAt };
}
