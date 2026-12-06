import { createHash } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { apnsSender, DEVICE_TOKEN, type NativeSender } from "../integrations/apns";
import { nativePushDevices } from "../db/schema";
import type { UserScope } from "../db/with-user";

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

/** Registering a token another account already holds is refused by row-level security (the caller maps 42501 to 409); it never moves. */
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

export async function saveNativeDevice(scope: UserScope, input: z.input<typeof nativeDeviceSchema>) {
  const d = nativeDeviceSchema.parse(input);
  await scope.tx
    .insert(nativePushDevices)
    .values({ userId: scope.userId, platform: d.platform, environment: d.environment, token: d.token, tokenHash: hashOf(d.token) })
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
