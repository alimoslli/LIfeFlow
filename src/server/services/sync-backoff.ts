import { eq, sql } from "drizzle-orm";
import { integrations } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { IDLE_SYNC_EVERY_DAYS } from "./idle";

/**
 * A connection that keeps failing (not a reauth case) is tried again later each time, not on every sync run:
 * 15 minutes times 2 to the number of failures in a row, at most 12 hours; an idle account never more often than
 * its 3-day refresh. Only the cron uses this: a person's "Sync now" never asks, and a sync that worked since the
 * last try (even one they started) counts as a success.
 */
export const BACKOFF_BASE_MS = 15 * 60_000;
export const BACKOFF_MAX_MS = 12 * 3_600_000;

export const backoffMs = (failures: number, idle = false) => {
  if (failures <= 0) return 0;
  const wait = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.min(failures - 1, 10));
  return idle ? Math.max(wait, IDLE_SYNC_EVERY_DAYS * 86_400_000) : wait;
};

/** True when the cron should leave this connection alone for now. */
export async function backoffActive(scope: UserScope, integrationId: string, idle: boolean, now = new Date()): Promise<boolean> {
  const [r] = await scope.tx
    .select({ n: integrations.failureCount, at: integrations.lastAttemptAt, ok: integrations.lastSyncedAt })
    .from(integrations)
    .where(eq(integrations.id, integrationId));
  if (!r || r.n <= 0 || !r.at) return false;
  if (r.ok && r.ok.getTime() > r.at.getTime()) return false; // worked since the last try
  return now.getTime() < r.at.getTime() + backoffMs(r.n, idle);
}

export async function recordAttempt(scope: UserScope, integrationId: string, worked: boolean, now = new Date()): Promise<void> {
  await scope.tx
    .update(integrations)
    .set({ lastAttemptAt: now, failureCount: worked ? 0 : sql`${integrations.failureCount} + 1` })
    .where(eq(integrations.id, integrationId));
}
