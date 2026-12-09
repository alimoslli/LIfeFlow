import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { withJobLock, withPlaidSyncLock } from "@/server/db/job-lock";
import { connectionRegistry, users } from "@/server/db/schema";
import type { UserScope } from "@/server/db/with-user";
import { withUser } from "@/server/db/with-user";
import { openToApp } from "@/server/services/waitlist";
import { errorResponse, HttpError } from "@/server/http";
import { googleNeedsReauth, runGoogleSyncPart, syncGoogleCalendar, syncGoogleEmail } from "@/server/integrations/google";
import { microsoftNeedsReauth, syncMicrosoftConnection } from "@/server/integrations/microsoft";
import { plaidNeedsReauth, syncConnection } from "@/server/integrations/plaid";
import { markCanvasError, syncCanvas, withCanvasLock } from "@/server/integrations/canvas";
import { recordError } from "@/server/services/error-reports";
import { retryLockClosing } from "@/server/services/onboarding";
import { backoffActive, recordAttempt } from "@/server/services/sync-backoff";
import { idleSyncDue, isIdle, lastSeenByUser } from "@/server/services/idle";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Refreshes every bank, calendar, and Gmail connection (Vercel Cron, see
 * vercel.json). Gmail keeps metadata for the newest 100 messages; bodies
 * remain in Gmail until they are specifically read. Vercel sends
 * `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(req: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    const got = req.headers.get("authorization") ?? "";
    const want = `Bearer ${secret}`;
    if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) throw new HttpError(401, "Unauthorized");
    const locked = await withJobLock("cron:sync", runSync, { route: "/api/cron/sync" });
    if (locked.skipped) return NextResponse.json({ ok: true, skipped: true });
    return NextResponse.json({ ok: true, ...locked.value });
  } catch (e) {
    return errorResponse(e);
  }
}

async function runSync() {
  const rows = await getDb()
    .select({
      userId: connectionRegistry.userId,
      integrationId: connectionRegistry.integrationId,
      provider: connectionRegistry.provider,
      tz: users.timezone,
      createdAt: users.createdAt,
    })
    .from(connectionRegistry)
    // an account locked under 13 never syncs (its connections are being closed, below)
    .innerJoin(users, and(eq(users.id, connectionRegistry.userId), sql`not (${users.preferences} ? 'ageBlockedAt')`))
    // nothing syncs for someone on the waitlist until they're let in
    .where(await openToApp(getDb()));
  // accounts that haven't opened the app in 7 days sync every 3 days, not every run (owner, 2026-11-15; services/idle.ts)
  const seen = await lastSeenByUser(getDb());
  const now = new Date();
  let ok = 0;
  let failed = 0;
  let skipped = 0;
  let resting = 0;
  for (const r of rows) {
    const idle = isIdle(seen.get(r.userId), r.createdAt, now);
    let tried = false;
    try {
      if (idle && !(await withUser(r.userId, (s) => idleSyncDue(s, r.integrationId, now)))) {
        resting++;
        continue;
      }
      // a connection that keeps failing waits longer each time (services/sync-backoff.ts)
      if (await withUser(r.userId, (s) => backoffActive(s, r.integrationId, idle, now))) {
        resting++;
        continue;
      }
      tried = true;
      if (r.provider === "plaid") {
        // A connection waiting for the user to sign in again can't sync; skip it (no failed record every run) until Reconnect.
        if (await plaidNeedsReauth(r.userId, r.integrationId)) {
          skipped++;
          continue;
        }
        // The same connection may be syncing from a webhook right now; that run does the work.
        const done = await withPlaidSyncLock(r.integrationId, (live) => syncConnection(r.userId, r.integrationId, r.tz, undefined, { live }), {
          maxMs: 300_000,
        });
        if (done.skipped) {
          skipped++;
          continue;
        }
      } else if (r.provider === "google") {
        // A removed grant can't sync; skip it (no failed record every run) until Reconnect.
        if (await googleNeedsReauth(r.userId)) {
          skipped++;
          continue;
        }
        // Calendar and Gmail each run in their own transaction: one failing never skips the other.
        const parts = [];
        for (const part of [(sc: UserScope): Promise<unknown> => syncGoogleCalendar(sc, r.tz), (sc: UserScope): Promise<unknown> => syncGoogleEmail(sc)])
          parts.push(
            await runGoogleSyncPart(r.userId, part).then(
              () => null,
              (e: unknown) => ({ e }),
            ),
          );
        const bad = parts.find((p) => p !== null);
        if (bad) throw bad.e;
      } else if (r.provider === "outlook") {
        // Like Plaid: a connection waiting for Reconnect is skipped, and a failure is recorded on it (never stops the others).
        if (await microsoftNeedsReauth(r.userId)) {
          skipped++;
          continue;
        }
        await syncMicrosoftConnection(r.userId, r.tz);
      } else if (r.provider === "canvas")
      // Another run (the person's Sync now) already has this connection: skip it, that run is the sync.
      {
        const x = await withCanvasLock(r.userId, () => withUser(r.userId, (s) => syncCanvas(s, fetch, r.tz))).catch(async (e) => {
          await withUser(r.userId, (s) => markCanvasError(s, e));
          throw e;
        });
        if (x.skipped) {
          skipped++;
          continue;
        }
      }
      ok++;
      await withUser(r.userId, (s) => recordAttempt(s, r.integrationId, true)).catch(() => undefined);
    } catch (e) {
      failed++;
      if (tried) await withUser(r.userId, (s) => recordAttempt(s, r.integrationId, false)).catch(() => undefined); // the error is recorded on the connection for the user to see
      // One scrubbed report per kind of failure (name only, never provider text or content); Microsoft and Plaid record their own.
      if (r.provider === "google" || r.provider === "canvas")
        await recordError(getDb(), {
          source: "server",
          route: "/api/cron/sync",
          message: `${r.provider} sync failed: ${e instanceof Error ? e.name : "Error"}`,
        }).catch(() => undefined);
    }
  }
  // bank and Google links of accounts locked under 13 that didn't close at the provider the first time
  const closing = await retryLockClosing(getDb()).catch(() => 0);
  return { synced: ok, failed, skipped, resting, closing };
}
