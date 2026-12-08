import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { liveActivityTokens } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { DEVICE_RE } from "./widget-keys";

/**
 * Live Activity tokens the iPhone registers (contract v1): a push-to-start token per phone, and an update token per running activity.
 * Sealed at rest, never logged, never sent anywhere but Apple's push service. Server sending may land later; the app registers now.
 */
const TOKEN_RE = /^[0-9a-fA-F]{20,400}$/;

export const liveTokenSchema = z.union([
  z.object({ device: z.string().trim().regex(DEVICE_RE), pushToStartToken: z.string().trim().regex(TOKEN_RE) }).strict(),
  z
    .object({
      device: z.string().trim().regex(DEVICE_RE),
      activityId: z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9-]{1,64}$/),
      updateToken: z.string().trim().regex(TOKEN_RE),
    })
    .strict(),
]);

/** Most tokens kept per person (a few phones, each with a start token and a couple of activities). */
export const MAX_LIVE_TOKENS = 20;

export async function saveLiveToken(scope: UserScope, input: z.infer<typeof liveTokenSchema>) {
  const row =
    "pushToStartToken" in input
      ? { kind: "start", activityRef: "", token: input.pushToStartToken.toLowerCase() }
      : { kind: "update", activityRef: input.activityId, token: input.updateToken.toLowerCase() };
  await scope.tx
    .insert(liveActivityTokens)
    .values({ userId: scope.userId, device: input.device, ...row })
    .onConflictDoUpdate({
      target: [liveActivityTokens.userId, liveActivityTokens.device, liveActivityTokens.kind, liveActivityTokens.activityRef],
      set: { token: row.token },
    });
  const mine = await scope.tx
    .select({ id: liveActivityTokens.id })
    .from(liveActivityTokens)
    .where(eq(liveActivityTokens.userId, scope.userId))
    .orderBy(desc(liveActivityTokens.updatedAt));
  if (mine.length > MAX_LIVE_TOKENS) {
    await scope.tx.delete(liveActivityTokens).where(
      and(
        eq(liveActivityTokens.userId, scope.userId),
        inArray(
          liveActivityTokens.id,
          mine.slice(MAX_LIVE_TOKENS).map((r) => r.id),
        ),
      ),
    );
  }
}

/** Sign-out on this phone: its push-to-start token and every activity token go, so nothing can start one for this account again. */
export async function removeLiveTokensOfDevice(scope: UserScope, device: string) {
  await scope.tx.delete(liveActivityTokens).where(and(eq(liveActivityTokens.userId, scope.userId), eq(liveActivityTokens.device, device)));
}

/** An activity ended on the phone: its update token is no longer any use. */
export async function removeLiveActivity(scope: UserScope, device: string, activityId: string) {
  await scope.tx
    .delete(liveActivityTokens)
    .where(
      and(
        eq(liveActivityTokens.userId, scope.userId),
        eq(liveActivityTokens.device, device),
        eq(liveActivityTokens.kind, "update"),
        eq(liveActivityTokens.activityRef, activityId),
      ),
    );
}
