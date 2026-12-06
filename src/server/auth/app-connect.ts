import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, type Database } from "../db/client";
import { saveChallenge, takeChallenge } from "./challenges";
import { createSession } from "./sessions";
import { skipsSecondStep, type OAuthOutcome } from "./oauth";
import { IOS_RETURN_PATH } from "@/lib/ios-app";

/**
 * Sign in with Google for the iPhone app. Google refuses to run inside an app's embedded web view, so the app opens the system
 * browser sheet instead, and the sheet's cookies are not the app's. Same hand-off as LifeFlow for Mac (desktop-connect.ts):
 * the app makes a PKCE verifier and sends only its challenge; the sheet finishes Google's sign-in (state, nonce, PKCE, id token,
 * every account rule unchanged) and ends not with a session but a one-time code (only its hash stored in auth_challenges,
 * 5 minutes, single use, bound to the user and to the app's challenge); the app trades code + verifier for its own session.
 * The code goes back to the app only over https, through ASWebAuthenticationSession's own callback for this site (a custom URL scheme can be claimed by any other app, so it is never used).
 * Nothing starts a session before this, and a second step Google doesn't skip is never skipped here: those accounts use the site.
 */
export const APP_CODE_TTL_MS = 5 * 60_000;
export const APP_USER_AGENT = "LifeFlow iPhone";

const B64URL_43 = /^[A-Za-z0-9_-]{43}$/;
export const isCodeChallenge = (v: unknown): v is string => typeof v === "string" && B64URL_43.test(v);
export const isAppVerifier = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{43,128}$/.test(v);
const challengeOf = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

/** `skip` is whether Google's check stood in for our second step, so the session is marked the way a web Google sign-in is. */
export async function mintAppCode(db: Database, userId: string, codeChallenge: string, skip: boolean) {
  if (!isCodeChallenge(codeChallenge)) throw new Error("bad challenge");
  const { token } = await saveChallenge(db, "app-code", `${codeChallenge}.${skip ? 1 : 0}`, userId, APP_CODE_TTL_MS);
  return token;
}

/** Spends a code (once). With the matching verifier it starts the app's session; otherwise null, and the code is gone either way. */
export async function exchangeAppCode(db: Database, code: unknown, verifier: unknown) {
  if (typeof code !== "string" || !isAppVerifier(verifier)) return null;
  const ch = await takeChallenge(db, "app-code", code);
  if (!ch?.userId) return null;
  const [challenge, skip] = ch.challenge.split(".");
  const want = Buffer.from(challenge ?? "");
  const got = Buffer.from(challengeOf(verifier));
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const s = await createSession(db, ch.userId, APP_USER_AGENT, { secondStepSkipped: skip === "1" });
  return { userId: ch.userId, token: s.token, expiresAt: s.expiresAt };
}

/** Where the system browser sheet ends: an https address on this site (the app's session intercepts it; no custom scheme, which any app could claim). */
export const appReturnUrl = (params: Record<string, string>) => `${IOS_RETURN_PATH}?${new URLSearchParams(params).toString()}`;

/** The app's version of finishOAuth: a code instead of a session. Accounts needing the site (linking, a second step of ours) are sent back there. */
export async function finishAppOAuth(outcome: OAuthOutcome, o: { challenge: string; origin: string; ip: string }, db?: Database) {
  const go = (path: string) => NextResponse.redirect(new URL(path, o.origin), 303);
  const d = db ?? getDb();
  if (outcome.kind === "created") return go(appReturnUrl({ code: await mintAppCode(d, outcome.userId, o.challenge, false) }));
  if (outcome.kind === "signed-in") {
    const skip = await skipsSecondStep(d, "google", outcome.userId, outcome.totpEnabled);
    if (outcome.totpEnabled && !skip) return go(appReturnUrl({ error: "two-step" }));
    return go(appReturnUrl({ code: await mintAppCode(d, outcome.userId, o.challenge, skip) }));
  }
  return go(appReturnUrl({ error: "link" }));
}
