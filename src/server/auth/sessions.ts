import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import type { Database } from "../db/client";
import { sessions, users, type UserPreferences } from "../db/schema";

export const SESSION_COOKIE = "bf_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** How stale "last seen" may get: the admin's "Active today" and "Seen 2 h ago" read it, so it's stamped every 10 minutes of use, not once a day. */
export const SEEN_EVERY_MS = 10 * 60 * 1000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
/** The stored id of a session token (its SHA-256). */
export const hashSessionToken = hashToken;

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  timezone: string;
  accountKind: "standard" | "demo";
  preferences?: UserPreferences;
  plan?: "free" | "pro";
  /** Pro through an App Store subscription until this moment (users.apple_pro_until); see billing.ts isPro. */
  appleProUntil?: Date | null;
  /** Waitlist access (services/waitlist.ts); only matters while the owner's switch is on. */
  access?: "waiting" | "in";
};

/** Creates a session and returns the raw token for the cookie. Only its hash is stored. */
export async function createSession(db: Database, userId: string, userAgent?: string | null, opts: { secondStepSkipped?: boolean } = {}) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db
    .insert(sessions)
    .values({ id: hashToken(token), userId, expiresAt, userAgent: userAgent?.slice(0, 300), secondStepSkipped: !!opts.secondStepSkipped });
  return { token, expiresAt };
}

/** Validates a token; stamps "last seen" and slides expiry forward at most every 10 minutes. */
export async function validateSession(db: Database, token: string): Promise<SessionUser | null> {
  if (!token || token.length > 100) return null;
  const id = hashToken(token);
  const [row] = await db
    .select({
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      user: {
        id: users.id,
        email: users.email,
        name: users.name,
        timezone: users.timezone,
        accountKind: users.accountKind,
        preferences: users.preferences,
        plan: users.plan,
        appleProUntil: users.appleProUntil,
        access: users.access,
      },
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    // A suspended account (admin page, ADR 0022) has no valid session, even one created before it was suspended.
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date()), isNull(users.suspendedAt)));
  if (!row) return null;
  if (Date.now() - row.lastSeenAt.getTime() > SEEN_EVERY_MS) {
    await db
      .update(sessions)
      .set({ lastSeenAt: new Date(), expiresAt: new Date(Date.now() + SESSION_TTL_MS) })
      .where(eq(sessions.id, id));
  }
  return row.user;
}

/** True when this session started without a second step (a remembered phone, or Google). Such a session never opens /admin. */
export async function sessionSkippedSecondStep(db: Database, token: string) {
  if (!token || token.length > 100) return true;
  const [row] = await db
    .select({ skipped: sessions.secondStepSkipped })
    .from(sessions)
    .where(eq(sessions.id, hashToken(token)));
  return row ? row.skipped : true;
}

export async function deleteSession(db: Database, token: string) {
  await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
}

export async function deleteUserSessions(db: Database, userId: string) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export async function purgeExpiredSessions(db: Database) {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}

/** When this session last unlocked Money with a passkey (Face ID / Touch ID), or null. */
export async function moneyUnlockedAt(db: Database, token: string) {
  if (!token || token.length > 100) return null;
  const [row] = await db
    .select({ at: sessions.moneyUnlockedAt })
    .from(sessions)
    .where(eq(sessions.id, hashToken(token)));
  return row?.at ?? null;
}

export async function setMoneyUnlockedAt(db: Database, token: string, at: Date | null) {
  await db
    .update(sessions)
    .set({ moneyUnlockedAt: at })
    .where(eq(sessions.id, hashToken(token)));
}
