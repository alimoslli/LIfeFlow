import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "../db/client";
import { withUser, type UserScope } from "../db/with-user";
import { SESSION_COOKIE, SESSION_TTL_MS, createSession, deleteSession, validateSession, type SessionUser } from "./sessions";
import { accessSettings, canUseApp } from "../services/waitlist";
import { admitFromShell, inShell } from "./shell-access";
import { CHAT_COOKIE } from "@/lib/chat-session";

const sessionUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return validateSession(getDb(), token);
});

/**
 * Under 13, during setup or later (owner, 2026-11-10): the account is locked. Its session reaches only the welcome's lock screen
 * and signing out, so every page, server action and API route that asks for the user gets none (APIs answer 401).
 */
export const ageLocked = (u: SessionUser | null | undefined) => !!u?.preferences?.ageBlockedAt;

const settingsNow = cache(() => accessSettings(getDb()));

/**
 * True while this person waits to be let in (docs/backlog/2026-11-11-audit-and-waitlist.md): the owner's switch is on and they
 * aren't accepted, an admin or the demo account. They then reach only /waitlist and their account, security and privacy
 * controls; every page, action and API that asks for the user gets none. Sign-up goes straight to the waitlist (owner,
 * 2026-11-21, docs/backlog/2026-11-21-one-page-website.md): the birthday is asked there first, and setup runs on Today once
 * they're let in.
 */
export async function waitingNow(u: SessionUser | null | undefined): Promise<boolean> {
  if (!u) return false;
  if (canUseApp(u, (await settingsNow()).waitlistOn)) return false;
  // Inside the iPhone app nobody waits (owner, 2026-12-06): opening the app lets them in, once, with a record. An age-locked
  // account is never let in (it has no session here anyway). The user agent can be faked: see `letInThroughApp`.
  if (!ageLocked(u) && (await inShell())) {
    if (await admitFromShell(u.id)) return false;
  }
  return true;
}

/** Current user for this request (memoized per render), or null (also for an age-locked account, or one on the waitlist). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const user = await sessionUser();
  if (!user || ageLocked(user)) return null;
  return (await waitingNow(user)) ? null : user;
});

/** Account, security and privacy controls only (and the waitlist page): the signed-in user even while they wait. */
export const getAccountUser = cache(async (): Promise<SessionUser | null> => {
  const user = await sessionUser();
  return ageLocked(user) ? null : user;
});

export async function requireUser(opts: { account?: boolean } = {}): Promise<SessionUser> {
  const user = await sessionUser();
  if (!user) redirect("/login");
  if (ageLocked(user)) redirect("/welcome");
  if (!opts.account && (await waitingNow(user))) redirect("/waitlist");
  return user;
}

/** The welcome page only: the signed-in user even when the account is age-locked, so it can show the lock screen. */
export async function requireUserForWelcome(): Promise<SessionUser> {
  const user = await sessionUser();
  if (!user) redirect("/login");
  return user;
}

/** Runs `fn` in the signed-in user's RLS scope. */
export async function withCurrentUser<T>(fn: (scope: UserScope, user: SessionUser) => Promise<T>, opts: { account?: boolean } = {}): Promise<T> {
  const user = await requireUser(opts);
  return withUser(user.id, (scope) => fn(scope, user));
}

export async function startSession(userId: string, opts: { secondStepSkipped?: boolean } = {}) {
  const ua = (await headers()).get("user-agent");
  const { token, expiresAt } = await createSession(getDb(), userId, ua, opts);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(getDb(), token);
  jar.delete(SESSION_COOKIE);
  // the chat this visit was in goes with the session, so the next person on this browser never inherits it
  jar.delete(CHAT_COOKIE);
}

/** Client IP for rate limiting (best effort; trusts the platform proxy header). */
export async function clientIp() {
  return ipFromHeaders(await headers());
}

/**
 * The caller's IP for rate limiting. The first X-Forwarded-For entry is
 * whatever the client sent, so it can't be trusted on its own. Prefer the
 * header the host sets itself (Vercel), then X-Real-IP, then the entry the
 * nearest proxy appended (the last one).
 */
export function ipFromHeaders(h: { get(name: string): string | null }): string {
  const vercel = h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercel) return vercel;
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const chain =
    h
      .get("x-forwarded-for")
      ?.split(",")
      .map((x) => x.trim())
      .filter(Boolean) ?? [];
  return chain.at(-1) || "unknown";
}
