import { createHash } from "node:crypto";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { apnsSender, DEVICE_TOKEN, type NativeSender } from "../integrations/apns";
import { liveActivityTokens, nativePushDevices, pushSubscriptions } from "../db/schema";
import { revokeAppHealthTokens } from "./health";
import { revokeWidgetKeys } from "./widget-keys";
import { withUser, type UserScope } from "../db/with-user";
import type { Database } from "../db/client";

/**
 * Native phones (the iPhone app) that can be sent the same notifications web push sends. Which devices a user has is
 * here; what is sent, to whom and when is decided once, in services/push.ts `sendOnce` and its callers.
 */

/** Most phones kept per person: a new one past it replaces the one seen longest ago. */
export const MAX_NATIVE_DEVICES = 10;

export const nativeDeviceSchema = z.object({
  token: z
    .string()
    .trim()
    .max(300)
    .transform((t) => t.toLowerCase())
    .refine((t) => DEVICE_TOKEN.test(t), "Invalid device token"),
  platform: z.literal("ios"),
  environment: z.enum(["sandbox", "production"]),
});

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

export async function saveNativeDevice(scope: UserScope, input: z.input<typeof nativeDeviceSchema>) {
  const d = nativeDeviceSchema.parse(input);
  const hash = hashOf(d.token);
  // The phone holds the token, and only it can present it: showing it takes the phone over from whoever it was signed in as
  // (a session that ended without the app's DELETE). The "token_takeover" policy (migration 0094) lets this one transaction see
  // and delete rows with exactly this hash and nothing else; every other row stays behind the owner policy.
  await scope.tx.execute(sql`select set_config('app.native_token_hash', ${hash}, true)`);
  await scope.tx
    .delete(nativePushDevices)
    .where(and(eq(nativePushDevices.platform, d.platform), eq(nativePushDevices.tokenHash, hash), ne(nativePushDevices.userId, scope.userId)));
  await scope.tx
    .insert(nativePushDevices)
    .values({ userId: scope.userId, platform: d.platform, environment: d.environment, token: d.token, tokenHash: hash })
    .onConflictDoUpdate({
      target: [nativePushDevices.platform, nativePushDevices.tokenHash],
      set: { environment: d.environment, token: d.token, lastSeenAt: new Date() },
    });
  const mine = await scope.tx
    .select({ id: nativePushDevices.id })
    .from(nativePushDevices)
    .where(eq(nativePushDevices.userId, scope.userId))
    .orderBy(desc(nativePushDevices.lastSeenAt));
  if (mine.length > MAX_NATIVE_DEVICES) {
    await scope.tx.delete(nativePushDevices).where(
      and(
        eq(nativePushDevices.userId, scope.userId),
        inArray(
          nativePushDevices.id,
          mine.slice(MAX_NATIVE_DEVICES).map((r) => r.id),
        ),
      ),
    );
  }
}

/** Removes one of this user's phones (sign-out). Someone else's token is never visible here, so it is never removed. */
export async function removeNativeDevice(scope: UserScope, input: { token: string; platform: string }) {
  const parsed = nativeDeviceSchema.pick({ token: true, platform: true }).parse(input);
  await scope.tx
    .delete(nativePushDevices)
    .where(
      and(eq(nativePushDevices.userId, scope.userId), eq(nativePushDevices.platform, parsed.platform), eq(nativePushDevices.tokenHash, hashOf(parsed.token))),
    );
}

/**
 * Takes a phone off whoever it is registered to, on the token alone (no session): presenting the token is the proof, the same one the
 * takeover in `saveNativeDevice` accepts. Used when a phone's session ended without the app's own sign-out (it expired), or the web page
 * is signed in as someone else, so that the earlier account's notices never reach the next person's lock screen. It runs in one
 * transaction that sees only the row with exactly this token's hash (policy "token_takeover", migration 0094), and says nothing about
 * whether there was one.
 */
export async function removeNativeDeviceByToken(db: Database, input: { token: string; platform: string }) {
  const parsed = nativeDeviceSchema.pick({ token: true, platform: true }).parse(input);
  const hash = hashOf(parsed.token);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.native_token_hash', ${hash}, true)`);
    await tx.delete(nativePushDevices).where(and(eq(nativePushDevices.platform, parsed.platform), eq(nativePushDevices.tokenHash, hash)));
  });
}

/**
 * What the iPhone app and every browser hold for this account stop working when all their sessions end (reset, sign out everywhere, suspension, the
 * under-13 lock): every phone stops getting their notifications, and the app's own Apple Health key and the widget's key are revoked, so a phone that is
 * still signed in nowhere can't keep sending health data into the account. Keys the person made by hand are not touched.
 */
export async function removeAllNativeDevices(db: Database, userId: string) {
  await withUser(
    userId,
    async (s) => {
      await s.tx.delete(nativePushDevices).where(eq(nativePushDevices.userId, userId));
      await revokeAppHealthTokens(s);
      // the widget's own key and the Live Activity tokens go with them (the widget then shows "Open Skylings")
      await revokeWidgetKeys(s);
      await s.tx.delete(liveActivityTokens).where(eq(liveActivityTokens.userId, userId));
      // and every browser's web push: a browser that was signed out stops getting their notifications too (this browser, on a
      // password change or "sign out others", saves its subscription again at once: resaveThisBrowser in lib/push-client.ts)
      await s.tx.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
    },
    db,
  );
}

export const listNativeDevices = (scope: UserScope) => scope.tx.select().from(nativePushDevices).where(eq(nativePushDevices.userId, scope.userId));

export async function countNativeDevices(scope: UserScope) {
  const [r] = await scope.tx
    .select({ n: sql<number>`count(*)::int` })
    .from(nativePushDevices)
    .where(eq(nativePushDevices.userId, scope.userId));
  return r.n;
}

let override: { sender: NativeSender | null } | null = null;
/** Tests only: replaces the real APNs sender (null = native push off). Call with undefined to restore. */
export function setNativeSenderForTests(sender: NativeSender | null | undefined) {
  override = sender === undefined ? null : { sender };
}
/** The sender for this run: null when APNs isn't set up. */
export const nativeSender = (): NativeSender | null => (override ? override.sender : apnsSender());
