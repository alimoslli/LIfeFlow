import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

// The bank sync and the Gmail filing are stood in for: what's checked is whether they are asked for at all.
const mocks = vi.hoisted(() => ({
  sync: vi.fn(async (..._a: unknown[]) => undefined as unknown),
}));
vi.mock("@/server/integrations/plaid", async (orig) => ({
  ...(await orig<typeof import("@/server/integrations/plaid")>()),
  syncConnection: mocks.sync,
}));

import { GET as cron } from "@/app/api/cron/sync/route";
import { createSession } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { connectionRegistry, integrations, jobLocks, sessions, users } from "@/server/db/schema";
import { exchangePublicToken } from "@/server/integrations/plaid";
import { backoffMs, BACKOFF_MAX_MS } from "@/server/services/sync-backoff";
import { makeUser, TZ } from "../helpers";

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);

afterAll(async () => {
  vi.unstubAllGlobals();
  await closeDb();
});
beforeAll(async () => {
  // the cron walks every connection in the database: start from an empty registry and never reach a real provider
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("no network in this test");
    }),
  );
  await getDb().delete(connectionRegistry);
  process.env.PLAID_CLIENT_ID = "cid";
  process.env.PLAID_SECRET = "sec";
  process.env.PLAID_ENV = "sandbox";
  process.env.APP_URL = "https://lifeflow.test";
  process.env.CRON_SECRET = "cron-test-secret";
});
beforeEach(async () => {
  mocks.sync.mockReset();
  mocks.sync.mockImplementation(async () => undefined);
  await getDb().delete(jobLocks).where(eq(jobLocks.name, "cron:sync"));
});

const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
const exchangeFetch = (async (url: string | URL) =>
  new URL(String(url)).pathname === "/link/token/create"
    ? json({ link_token: "link-1", expiration: "2026-11-09T00:00:00Z" })
    : json({ access_token: "access-sandbox-abc", item_id: `item-${Math.random()}` })) as typeof fetch;

/** An account with a bank connection that last synced `syncedDaysAgo` days ago, made `madeDaysAgo` days ago. */
async function account(madeDaysAgo: number, syncedDaysAgo: number) {
  const u = await makeUser();
  const item = await u.run((s) => exchangePublicToken(s, "public-x", "Bank", exchangeFetch));
  await getDb()
    .update(users)
    .set({ createdAt: ago(madeDaysAgo) })
    .where(eq(users.id, u.user.id));
  await u.run((s) =>
    s.tx
      .update(integrations)
      .set({ lastSyncedAt: ago(syncedDaysAgo) })
      .where(eq(integrations.id, item.id)),
  );
  return { ...u, item };
}
const runCron = async () =>
  (await (await cron(new Request("https://lifeflow.test/api/cron/sync", { headers: { authorization: "Bearer cron-test-secret" } }))).json()) as {
    resting: number;
  };
const synced = (itemId: string) => mocks.sync.mock.calls.some((c) => (c as unknown[])[1] === itemId);
const newData = () =>
  webhook(
    new Request("https://lifeflow.test/api/integrations/plaid/webhook", {
      method: "POST",
      body: JSON.stringify({ webhook_type: "TRANSACTIONS", webhook_code: "SYNC_UPDATES_AVAILABLE", item_id: "i" }),
    }),
  );

type Acct = Awaited<ReturnType<typeof account>>;
const row = async (a: Acct) => (await a.run((s) => s.tx.select().from(integrations).where(eq(integrations.id, a.item.id))))[0]!;
const setAttempt = (a: Acct, minutesAgo: number, failures: number, extra: Partial<typeof integrations.$inferInsert> = {}) =>
  a.run((s) =>
    s.tx
      .update(integrations)
      .set({ lastAttemptAt: new Date(Date.now() - minutesAgo * 60_000), failureCount: failures, ...extra })
      .where(eq(integrations.id, a.item.id)),
  );
const release = () => getDb().delete(jobLocks).where(eq(jobLocks.name, "cron:sync"));

describe("a connection that keeps failing backs off", () => {
  it("waits 15 minutes times 2 to the failures, at most 12 hours, and an idle account at least 3 days", () => {
    expect(backoffMs(0)).toBe(0);
    expect(backoffMs(1)).toBe(15 * 60_000);
    expect(backoffMs(2)).toBe(30 * 60_000);
    expect(backoffMs(4)).toBe(120 * 60_000);
    expect(backoffMs(30)).toBe(BACKOFF_MAX_MS);
    expect(backoffMs(1, true)).toBe(3 * DAY);
  });

  it("a failure is counted, the cron leaves it alone until the wait passes, then tries again; success resets", async () => {
    const a = await account(30, 0.01);
    await createSession(getDb(), a.user.id);
    mocks.sync.mockImplementation(async () => {
      throw new Error("down");
    });
    await runCron();
    expect(synced(a.item.id)).toBe(true);
    expect((await row(a)).failureCount).toBe(1);
    expect((await row(a)).lastAttemptAt).toBeInstanceOf(Date);
    // next run, 5 minutes later: skipped
    mocks.sync.mockClear();
    await release();
    await setAttempt(a, 5, 1);
    const out = await runCron();
    expect(synced(a.item.id)).toBe(false);
    expect(out.resting).toBeGreaterThanOrEqual(1);
    // 2 failures wait 30 minutes: 20 minutes is too soon, 31 is enough
    await release();
    await setAttempt(a, 20, 2);
    await runCron();
    expect(synced(a.item.id)).toBe(false);
    await release();
    mocks.sync.mockClear();
    await setAttempt(a, 31, 2);
    await runCron();
    expect(synced(a.item.id)).toBe(true);
    expect((await row(a)).failureCount).toBe(3);
    // it works again: reset
    mocks.sync.mockImplementation(async () => undefined);
    await release();
    await setAttempt(a, 600, 3);
    await runCron();
    const r = await row(a);
    expect(r.failureCount).toBe(0);
  });

  it("a sync that worked since the last try (Sync now) lifts the wait", async () => {
    const a = await account(30, 0.01);
    await createSession(getDb(), a.user.id);
    await setAttempt(a, 5, 4, { lastSyncedAt: new Date() });
    await runCron();
    expect(synced(a.item.id)).toBe(true);
    expect((await row(a)).failureCount).toBe(0);
  });

  it("an idle account that keeps failing is not retried before its 3 days", async () => {
    const a = await account(30, 5); // idle and due by the 3-day rule
    await setAttempt(a, 60, 1); // an hour ago: the 15-minute wait has passed but not 3 days
    await runCron();
    expect(synced(a.item.id)).toBe(false);
    await release();
    await setAttempt(a, 4 * 24 * 60, 1);
    await runCron();
    expect(synced(a.item.id)).toBe(true);
  });

  it("a connection waiting for Reconnect is skipped without counting a failure", async () => {
    const a = await account(30, 0.01);
    await createSession(getDb(), a.user.id);
    await a.run((s) => s.tx.update(integrations).set({ status: "error" }).where(eq(integrations.id, a.item.id)));
    await runCron();
    expect(synced(a.item.id)).toBe(false);
    const r = await row(a);
    expect(r.failureCount).toBe(0);
    expect(r.lastAttemptAt).toBeNull();
  });
});
