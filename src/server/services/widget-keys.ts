import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { liveActivityTokens, users, widgetKeys } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { ServiceError } from "./errors";

/**
 * The iPhone widget's own key (owner's yes, 2026-12-07). It is made by the signed-in app on its own and handed to the widget through
 * the App Group; it does three things only: read the widget's day (GET /api/widget/day), tick a to-do (POST /api/widget/tick) and
 * remove itself (DELETE /api/native/widget-key). It is never a sign-in: the session layer reads cookies only, and
 * `tests/unit/widget-key-scope.test.ts` fails if any other route resolves one. Only the hash is stored (like the health keys), the raw
 * key is returned once and never logged.
 */

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const PREFIX = "lfw_";
/** The exact shape `createWidgetKey` makes: the prefix and 32 random bytes in base64url (43 characters). */
const KEY_RE = /^lfw_[A-Za-z0-9_-]{43}$/;
export const isWidgetKeyFormat = (raw: string) => KEY_RE.test(raw);

/** Most phones with a live key per person; a new one past it takes over the one used longest ago. */
export const MAX_WIDGET_DEVICES = 10;
/** A key nobody has used for this long is refused and ended (its phone is gone, or the sign-out never reached the server). */
export const UNUSED_KEY_DAYS = 30;
export const DEVICE_RE = /^[A-Za-z0-9._:-]{1,64}$/;

export async function createWidgetKey({ tx, userId }: UserScope, device: string) {
  const d = device.trim();
  if (!DEVICE_RE.test(d)) throw new ServiceError("That phone's name isn't valid.");
  // this phone's earlier keys stop working (a re-install, or the app asking again)
  await tx
    .update(widgetKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(widgetKeys.userId, userId), eq(widgetKeys.device, d), isNull(widgetKeys.revokedAt)));
  const live = await tx
    .select({ id: widgetKeys.id })
    .from(widgetKeys)
    .where(and(eq(widgetKeys.userId, userId), isNull(widgetKeys.revokedAt)))
    .orderBy(desc(sql`coalesce(${widgetKeys.lastUsedAt}, ${widgetKeys.createdAt})`));
  for (const old of live.slice(MAX_WIDGET_DEVICES - 1)) {
    await tx
      .update(widgetKeys)
      .set({ revokedAt: new Date() })
      .where(and(eq(widgetKeys.id, old.id), eq(widgetKeys.userId, userId)));
  }
  const key = PREFIX + randomBytes(32).toString("base64url");
  await tx.insert(widgetKeys).values({ userId, device: d, keyHash: sha256(key) });
  return key;
}

/** Every widget key of this person stops working (sign-out everywhere, password change or reset, suspension, two-step restart). */
export async function revokeWidgetKeys({ tx, userId }: UserScope) {
  // what the phone's Live Activities were registered with goes too: nothing of this account is left to start one
  await tx.delete(liveActivityTokens).where(eq(liveActivityTokens.userId, userId));
  await tx
    .update(widgetKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(widgetKeys.userId, userId), isNull(widgetKeys.revokedAt)));
}

/** The phones with a live key, for Settings. Never a hash. */
export async function listWidgetKeys({ tx, userId }: UserScope) {
  return tx
    .select({ id: widgetKeys.id, device: widgetKeys.device, createdAt: widgetKeys.createdAt, lastUsedAt: widgetKeys.lastUsedAt })
    .from(widgetKeys)
    .where(and(eq(widgetKeys.userId, userId), isNull(widgetKeys.revokedAt)))
    .orderBy(desc(widgetKeys.createdAt));
}

export async function revokeWidgetKeyById({ tx, userId }: UserScope, id: string) {
  const [row] = await tx
    .update(widgetKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(widgetKeys.id, id), eq(widgetKeys.userId, userId), isNull(widgetKeys.revokedAt)))
    .returning({ id: widgetKeys.id });
  if (!row) throw new ServiceError("That phone wasn't found.");
}

export type WidgetOwner = { keyId: string; userId: string; device: string; timezone: string; moneyLockOn: boolean };

/**
 * Looks a raw key up before any user context exists. One transaction names the key's hash (policy "key_lookup", migration 0096), so it
 * sees that row and no other. A key of a suspended, age-locked or deleted account is refused here too (they are revoked as well, this
 * is the second wall). It does not count as opening the app: nothing in `sessions` is touched, so the idle rule is unchanged.
 */
export async function resolveWidgetKey(db: Database, raw: string): Promise<WidgetOwner | null> {
  if (!isWidgetKeyFormat(raw)) return null;
  const hash = sha256(raw);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.widget_key_hash', ${hash}, true)`);
    const [row] = await tx
      .select({
        id: widgetKeys.id,
        userId: widgetKeys.userId,
        device: widgetKeys.device,
        createdAt: widgetKeys.createdAt,
        lastUsedAt: widgetKeys.lastUsedAt,
        u: users,
      })
      .from(widgetKeys)
      .innerJoin(users, eq(users.id, widgetKeys.userId))
      .where(and(eq(widgetKeys.keyHash, hash), isNull(widgetKeys.revokedAt)));
    if (!row) return null;
    if (row.u.suspendedAt || row.u.preferences?.ageBlockedAt) return null;
    if (Date.now() - (row.lastUsedAt ?? row.createdAt).getTime() > UNUSED_KEY_DAYS * 86_400_000) {
      await tx.update(widgetKeys).set({ revokedAt: new Date() }).where(eq(widgetKeys.id, row.id));
      return null;
    }
    await tx.update(widgetKeys).set({ lastUsedAt: new Date() }).where(eq(widgetKeys.id, row.id));
    return { keyId: row.id, userId: row.userId, device: row.device, timezone: row.u.timezone, moneyLockOn: row.u.preferences?.moneyLock?.enabled === true };
  });
}

/** The key removes itself (sign-out in the app). Says nothing about whether it existed. */
export async function revokeWidgetKeyByRaw(db: Database, raw: string) {
  if (!isWidgetKeyFormat(raw)) return;
  const hash = sha256(raw);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.widget_key_hash', ${hash}, true)`);
    await tx
      .update(widgetKeys)
      .set({ revokedAt: new Date() })
      .where(and(eq(widgetKeys.keyHash, hash), isNull(widgetKeys.revokedAt)));
  });
}
