import { and, eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { auditEvents, healthTokens, rateLimitBuckets } from "@/server/db/schema";
import { withUser } from "@/server/db/with-user";
import { createHealthToken, resolveHealthToken } from "@/server/services/health";
import { removeAllNativeDevices } from "@/server/services/native-push";
import { makeUser } from "../helpers";

const h = vi.hoisted(() => ({ user: null as SessionUser | null }));
vi.mock("@/server/auth/current-user", () => ({ getSessionUser: async () => h.user, ipFromHeaders: () => "203.0.113.9" }));
const route = await import("@/app/api/apple-health/app-key/route");
const ingest = await import("@/app/api/apple-health/ingest/route");

afterAll(closeDb);
beforeEach(async () => {
  await getDb().delete(rateLimitBuckets).where(like(rateLimitBuckets.key, "health-%"));
});

const asUser = (u: Awaited<ReturnType<typeof makeUser>>["user"] | null) => {
  h.user = u && { id: u.id, email: u.email, name: u.name, timezone: u.timezone, accountKind: "standard", preferences: {} };
};
const call = (method: "POST" | "DELETE", headers: Record<string, string> = {}) =>
  (method === "POST" ? route.POST : route.DELETE)(new Request("http://localhost/api/apple-health/app-key", { method, headers }));
const send = (key: string, body: unknown = { metrics: { steps: 1000 } }) =>
  ingest.POST(
    new Request("http://localhost/api/apple-health/ingest", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "x-real-ip": "203.0.113.9" },
      body: JSON.stringify(body),
    }),
  );
const active = async (userId: string) =>
  getDb().select({ name: healthTokens.name, revokedAt: healthTokens.revokedAt }).from(healthTokens).where(eq(healthTokens.userId, userId));

describe("the iPhone app's Apple Health key", () => {
  it("is refused without a session", async () => {
    asUser(null);
    expect((await call("POST")).status).toBe(401);
    expect((await call("DELETE")).status).toBe(401);
  });

  it("refuses another site's request", async () => {
    const { user } = await makeUser();
    asUser(user);
    expect((await call("POST", { origin: "https://evil.example", host: "localhost" })).status).toBe(403);
    expect(await active(user.id)).toHaveLength(0);
  });

  it("hands back one key in the body (never cached), and it works at the ingest route", async () => {
    const { user } = await makeUser();
    asUser(user);
    const res = await call("POST");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const { key } = (await res.json()) as { key: string };
    expect(key).toMatch(/^lfh_[A-Za-z0-9_-]{32}$/);
    expect((await send(key)).status).toBe(200);
    expect((await active(user.id)).map((r) => r.name)).toEqual(["Skylings app"]);
  });

  it("connecting again replaces the app's key, so the old one stops, and a Shortcut key is never touched", async () => {
    const { user } = await makeUser();
    const shortcut = await withUser(user.id, (s) => createHealthToken(s, "iPhone"));
    asUser(user);
    const first = ((await (await call("POST")).json()) as { key: string }).key;
    const second = ((await (await call("POST")).json()) as { key: string }).key;
    expect(second).not.toBe(first);
    expect(await resolveHealthToken(getDb(), first)).toBeNull();
    expect(await resolveHealthToken(getDb(), second)).not.toBeNull();
    expect(await resolveHealthToken(getDb(), shortcut.token)).not.toBeNull();
    // many reconnects never run into the limit of 5 keys
    for (let i = 0; i < 6; i++) expect((await call("POST")).status).toBe(200);
  });

  it("Disconnect revokes the app's key only", async () => {
    const { user } = await makeUser();
    const shortcut = await withUser(user.id, (s) => createHealthToken(s, "My Shortcut"));
    asUser(user);
    const { key } = (await (await call("POST")).json()) as { key: string };
    expect((await call("DELETE")).status).toBe(200);
    expect((await send(key)).status).toBe(401);
    expect(await resolveHealthToken(getDb(), shortcut.token)).not.toBeNull();
  });

  it("never gives one person's key to another, or lets one revoke another's", async () => {
    const a = await makeUser("Ann");
    const b = await makeUser("Bo");
    asUser(a.user);
    const { key } = (await (await call("POST")).json()) as { key: string };
    asUser(b.user);
    await call("DELETE");
    expect((await send(key)).status).toBe(200);
    expect((await resolveHealthToken(getDb(), key))?.userId).toBe(a.user.id);
  });

  it("writes an audit line that never holds the key", async () => {
    const { user } = await makeUser();
    asUser(user);
    const { key } = (await (await call("POST")).json()) as { key: string };
    const rows = await withUser(user.id, (s) =>
      s.tx
        .select()
        .from(auditEvents)
        .where(and(eq(auditEvents.userId, user.id), eq(auditEvents.action, "health.app_key_created"))),
    );
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(key);
  });

  it("is limited to 10 calls an hour per person", async () => {
    const { user } = await makeUser();
    asUser(user);
    for (let i = 0; i < 10; i++) expect((await call("POST")).status).toBe(200);
    expect((await call("POST")).status).toBe(429);
  });
});

describe("keys made by hand and the app's own key do not get in each other's way", () => {
  it("a person with 5 keys of their own still connects the app (its key is not one of the 5), and still can't make a 6th by hand", async () => {
    const { user } = await makeUser();
    for (let i = 0; i < 5; i++) await withUser(user.id, (s) => createHealthToken(s, `Shortcut ${i}`));
    asUser(user);
    const res = await call("POST");
    expect(res.status).toBe(200);
    await expect(withUser(user.id, (s) => createHealthToken(s, "One more"))).rejects.toThrow(/5 active keys/);
    const rows = await active(user.id);
    expect(rows.filter((r) => !r.revokedAt)).toHaveLength(6);
  });

  it("the name the app uses is kept for the app, whatever the case or spacing", async () => {
    const { user } = await makeUser();
    for (const name of ["Skylings app", "skylings app", "  SKYLINGS   APP ", "Skylings\u00a0app"])
      await expect(
        withUser(user.id, (s) => createHealthToken(s, name)),
        name,
      ).rejects.toThrow(/name the app uses/);
    await expect(withUser(user.id, (s) => createHealthToken(s, "Skylings app 2"))).resolves.toBeTruthy();
    const mine = await withUser(user.id, (s) => createHealthToken(s, "My Shortcut"));
    asUser(user);
    await call("POST");
    await call("DELETE");
    expect(await resolveHealthToken(getDb(), mine.token)).not.toBeNull();
  });

  it("says the refusal in plain words", async () => {
    const { user } = await makeUser();
    await expect(withUser(user.id, (s) => createHealthToken(s, "skylings app"))).rejects.toMatchObject({
      message: expect.stringContaining("Pick another name"),
    });
  });
});

describe("when the sessions end the app's key ends too", () => {
  it("a password reset, sign out everywhere or suspension (removeAllNativeDevices) revokes the app's key and leaves the person's own", async () => {
    const { user } = await makeUser();
    const mine = await withUser(user.id, (s) => createHealthToken(s, "My Shortcut"));
    asUser(user);
    const { key } = (await (await call("POST")).json()) as { key: string };
    expect((await send(key)).status).toBe(200);
    await removeAllNativeDevices(getDb(), user.id);
    expect((await send(key)).status).toBe(401);
    expect(await resolveHealthToken(getDb(), mine.token)).not.toBeNull();
  });

  it("a revoke is never refused because connecting was tried often: it has its own limit", async () => {
    const { user } = await makeUser();
    asUser(user);
    for (let i = 0; i < 10; i++) expect((await call("POST")).status).toBe(200);
    expect((await call("POST")).status).toBe(429);
    expect((await call("DELETE")).status).toBe(200);
  });
});
