import { createHash, randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { adminFor } from "@/server/auth/admin";
import { resetPassword } from "@/server/auth/password-reset";
import { setSuspended, signOutEverywhere } from "@/server/services/admin";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { jarvisMessages, nativePushDevices, notificationLog, passwordResets, rateLimitBuckets, sessions, users } from "@/server/db/schema";
import { saveWelcomeProgress } from "@/server/services/onboarding";
import { listNativeDevices, MAX_NATIVE_DEVICES, removeNativeDevice, saveNativeDevice, setNativeSenderForTests } from "@/server/services/native-push";
import { pushImportant } from "@/server/services/proactive/engine";
import { LOCKED_MONEY_PUSH } from "@/lib/jarvis-voice";
import { runNotifications, saveSubscription, sendOnce, webPushSender, type Sender } from "@/server/services/push";
import { createTask } from "@/server/services/tasks";
import { makeUser, TZ } from "../helpers";

const h = vi.hoisted(() => ({ user: null as SessionUser | null }));
vi.mock("@/server/auth/current-user", () => ({ getSessionUser: async () => h.user, ipFromHeaders: (hd: Headers) => hd.get("x-real-ip") ?? "203.0.113.5" }));
const route = await import("@/app/api/push/native/route");

afterAll(closeDb);
afterEach(() => setNativeSenderForTests(undefined));

const tok = (n: number) => n.toString(16).padStart(2, "0").repeat(32);
const asUser = (u: Awaited<ReturnType<typeof makeUser>>["user"] | null) => {
  h.user = u && { id: u.id, email: u.email, name: u.name, timezone: u.timezone, accountKind: "standard", preferences: {} };
};
const call = (method: "POST" | "DELETE", body: unknown) =>
  (method === "POST" ? route.POST : route.DELETE)(
    new Request("http://localhost/api/push/native", {
      method,
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const dev = (n: number, environment = "sandbox") => ({ token: tok(n), platform: "ios", environment });
const rows = () => getDb().select().from(nativePushDevices);
const fakeNative = (result = { ok: true, gone: false }) => {
  const sent: { token: string; environment: string; msg: { title: string; body: string; url: string; tag?: string } }[] = [];
  return {
    sent,
    send: async (d: { token: string; environment: string }, msg: { title: string; body: string; url: string; tag?: string }) => (
      sent.push({ ...d, msg }),
      result
    ),
  };
};
const webOk: Sender = async () => ({ ok: true, gone: false });

describe("native device registration", () => {
  it("needs a session, and refuses bad bodies and big bodies", async () => {
    asUser(null);
    expect((await call("POST", dev(1))).status).toBe(401);
    const { user } = await makeUser();
    asUser(user);
    expect((await call("POST", "not json")).status).toBe(400);
    expect((await call("POST", { ...dev(1), platform: "web" })).status).toBe(400);
    expect((await call("POST", { ...dev(1), environment: "staging" })).status).toBe(400);
    expect((await call("POST", { ...dev(1), token: "../x" })).status).toBe(400);
    expect((await call("POST", { ...dev(1), pad: "x".repeat(3000) })).status).toBe(413);
  });

  it("registers, refreshes without doubling, seals the token at rest and removes it", async () => {
    const { user, run } = await makeUser();
    asUser(user);
    expect((await call("POST", dev(2, "sandbox"))).status).toBe(200);
    expect((await call("POST", dev(2, "production"))).status).toBe(200);
    const mine = await run(listNativeDevices);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ token: tok(2), environment: "production", platform: "ios" });
    // what is stored is sealed, not the token
    const raw = await run((s) => s.tx.execute<{ token: string }>(sql`select token from native_push_devices where id = ${mine[0].id}`));
    expect(raw.rows[0].token).not.toContain(tok(2));
    expect((await call("DELETE", { token: tok(2), platform: "ios" })).status).toBe(200);
    expect(await run(listNativeDevices)).toHaveLength(0);
  });

  it("a phone that presents its token takes it over from the earlier account; nobody else can remove it", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const c = await makeUser();
    asUser(a.user);
    expect((await call("POST", dev(3))).status).toBe(200);
    // C presents some other token: A's row is untouched, and the answer is the same as for a real one
    asUser(c.user);
    expect((await call("DELETE", { token: tok(99), platform: "ios" })).status).toBe(200);
    expect(await a.run(listNativeDevices)).toHaveLength(1);
    // B signs in on the phone that was A's: no 409, the row is B's, A's is gone
    asUser(b.user);
    expect((await call("POST", dev(3, "production"))).status).toBe(200);
    expect(await a.run(listNativeDevices)).toHaveLength(0);
    expect(await b.run(listNativeDevices)).toMatchObject([{ token: tok(3), environment: "production" }]);
    // A gets nothing further on that token; B does
    const n = fakeNative();
    setNativeSenderForTests(n.send);
    await a.run((s) => sendOnce(s, "take:a", { title: "a", body: "b", url: "/" }, webOk));
    expect(n.sent).toHaveLength(0);
    await b.run((s) => sendOnce(s, "take:b", { title: "a", body: "b", url: "/" }, webOk));
    expect(n.sent).toHaveLength(1);
    // taking over opens nothing else: another phone of A's stays A's
    await a.run((s) => saveNativeDevice(s, { token: tok(4), platform: "ios", environment: "production" }));
    asUser(b.user);
    await call("POST", dev(5));
    expect(await a.run(listNativeDevices)).toHaveLength(1);
    expect(await b.run(listNativeDevices)).toHaveLength(2);
  });

  it("is limited per person", async () => {
    const { user } = await makeUser();
    asUser(user);
    let last = 0;
    for (let i = 0; i < 31; i++) last = (await call("POST", dev(10))).status;
    expect(last).toBe(429);
  });

  it("keeps at most the newest few phones", async () => {
    const { run } = await makeUser();
    for (let i = 0; i < MAX_NATIVE_DEVICES + 2; i++) await run((s) => saveNativeDevice(s, { token: tok(40 + i), platform: "ios", environment: "production" }));
    const mine = await run(listNativeDevices);
    expect(mine).toHaveLength(MAX_NATIVE_DEVICES);
    expect(mine.some((d) => d.token === tok(40))).toBe(false);
  });
});

describe("native device cleanup", () => {
  it("the under-13 lock empties the table for that account only", async () => {
    const kid = await makeUser("Kai Young");
    const other = await makeUser();
    await kid.run((s) => saveNativeDevice(s, { token: tok(60), platform: "ios", environment: "production" }));
    await other.run((s) => saveNativeDevice(s, { token: tok(61), platform: "ios", environment: "production" }));
    await getDb()
      .update(users)
      .set({ preferences: { onboarding: "pending" } })
      .where(eq(users.id, kid.user.id));
    await kid.run((s) => saveWelcomeProgress(s, "UTC", { birthDate: `${new Date().getFullYear() - 9}-03-03` }));
    expect(await kid.run(listNativeDevices)).toHaveLength(0);
    expect(await other.run(listNativeDevices)).toHaveLength(1);
  });

  it("deleting the account removes its phones (cascade)", async () => {
    const u = await makeUser();
    await u.run((s) => saveNativeDevice(s, { token: tok(62), platform: "ios", environment: "production" }));
    await getDb().delete(users).where(eq(users.id, u.user.id));
    expect((await rows()).some((r) => r.userId === u.user.id)).toBe(false);
  });
});

describe("sending to native phones through the one place notifications go", () => {
  it("sendOnce sends the same words and link to browsers and phones, once per key", async () => {
    const { run } = await makeUser();
    await run((s) => saveNativeDevice(s, { token: tok(70), platform: "ios", environment: "sandbox" }));
    const n = fakeNative();
    setNativeSenderForTests(n.send);
    const web = vi.fn(webOk);
    await run((s) =>
      saveSubscription(s, { endpoint: "https://push.example.com/x/70", keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry", auth: "tBHItJI5svbpez7KI4CCXg" } }),
    );
    const msg = { title: "Hi", body: "There", url: "/tasks/1", tag: "task-1" };
    expect(await run((s) => sendOnce(s, "k:1", msg, web))).toBe(true);
    expect(await run((s) => sendOnce(s, "k:1", msg, web))).toBe(false);
    expect(web).toHaveBeenCalledTimes(1);
    expect(n.sent).toEqual([{ token: tok(70), environment: "sandbox", msg }]);
  });

  it("a phone alone is enough, and a 410 removes only that phone", async () => {
    const { run } = await makeUser();
    await run((s) => saveNativeDevice(s, { token: tok(71), platform: "ios", environment: "production" }));
    await run((s) => saveNativeDevice(s, { token: tok(72), platform: "ios", environment: "production" }));
    setNativeSenderForTests(async (d) => (d.token === tok(71) ? { ok: false, gone: true } : { ok: true, gone: false }));
    expect(await run((s) => sendOnce(s, "k:2", { title: "a", body: "b", url: "/" }, webOk))).toBe(true);
    expect((await run(listNativeDevices)).map((d) => d.token)).toEqual([tok(72)]);
    setNativeSenderForTests(async () => ({ ok: false, gone: true }));
    expect(await run((s) => sendOnce(s, "k:3", { title: "a", body: "b", url: "/" }, webOk))).toBe(false);
    expect(await run(listNativeDevices)).toHaveLength(0);
  });

  it("a throwing sender never breaks the run or the web send", async () => {
    const { run } = await makeUser();
    await run((s) => saveNativeDevice(s, { token: tok(73), platform: "ios", environment: "production" }));
    setNativeSenderForTests(async () => {
      throw new Error("boom");
    });
    expect(await run((s) => sendOnce(s, "k:4", { title: "a", body: "b", url: "/" }, webOk))).toBe(false);
    expect(await run(listNativeDevices)).toHaveLength(1);
  });

  it("with native push off nothing is sent and nothing errors; with only native set up the web sender is a no-op", async () => {
    const { run } = await makeUser();
    await run((s) => saveNativeDevice(s, { token: tok(74), platform: "ios", environment: "production" }));
    setNativeSenderForTests(null);
    expect(await run((s) => sendOnce(s, "k:5", { title: "a", body: "b", url: "/" }, webOk))).toBe(false);
    const saved = { ...process.env };
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    try {
      expect(await webPushSender()).toBeNull();
      setNativeSenderForTests(fakeNative().send);
      const send = await webPushSender();
      expect(send).not.toBeNull();
      expect(await send!({ endpoint: "https://x.example", p256dh: "", auth: "" }, { title: "", body: "", url: "/" })).toEqual({ ok: false, gone: false });
    } finally {
      process.env = saved;
    }
  });

  it("to-do reminders reach a person who has only a phone", async () => {
    const { run } = await makeUser();
    await run((s) => saveNativeDevice(s, { token: tok(75), platform: "ios", environment: "production" }));
    const n = fakeNative();
    setNativeSenderForTests(n.send);
    const task = await run((s) => createTask(s, TZ, { title: "Call the bank", dueDate: "2026-10-28", dueTime: "10:00", reminder: "1h" }));
    const r = await run((s) => runNotifications(s, TZ, undefined, webOk, new Date("2026-10-28T13:30:00Z")));
    expect(r.sent).toBe(1);
    expect(n.sent[0].msg).toMatchObject({ title: "Call the bank", url: `/tasks/${task.id}` });
  });

  it("quiet hours, the daily limit and the Money lock's lock-screen words apply to phones exactly as to browsers", async () => {
    const { user, run } = await makeUser();
    await run((s) => saveNativeDevice(s, { token: tok(76), platform: "ios", environment: "production" }));
    const n = fakeNative();
    setNativeSenderForTests(n.send);
    await run((s) =>
      s.tx.insert(jarvisMessages).values({
        userId: user.id,
        kind: "bank_fees",
        topic: "money",
        dedupeKey: "native-lock",
        title: "Fees: $35 at Chase",
        body: "You paid $35.00 at Chase Bank",
        priority: 90,
        urgent: true,
      }),
    );
    const push = (s: Parameters<typeof sendOnce>[0]) => (key: string, msg: Parameters<typeof sendOnce>[2]) => sendOnce(s, key, msg, webOk);
    const open = { jarvis: { pushLimit: 5, quietStart: "00:00", quietEnd: "00:00" } };
    // quiet hours: nothing goes to the phone
    const night = new Date("2026-10-28T06:00:00Z"); // 02:00 in New York
    expect(await run((s) => pushImportant(s, TZ, { jarvis: { pushLimit: 5, quietStart: "22:00", quietEnd: "07:00" } }, push(s), night))).toBe(0);
    // a limit of 0: nothing
    expect(await run((s) => pushImportant(s, TZ, { jarvis: { pushLimit: 0 } }, push(s)))).toBe(0);
    expect(n.sent).toHaveLength(0);
    // Money lock on: the phone gets the locked words, no amount, no merchant
    expect(await run((s) => pushImportant(s, TZ, { ...open, moneyLock: { enabled: true, idleMinutes: 5 } }, push(s)))).toBe(1);
    expect(n.sent).toHaveLength(1);
    const m = n.sent[0].msg;
    expect(`${m.title} ${m.body}`).not.toMatch(/\$\s?\d|Chase/);
    expect(m).toMatchObject({ title: LOCKED_MONEY_PUSH.title, body: LOCKED_MONEY_PUSH.body });
    expect(m.url).toMatch(/^\/\?jarvis=/);
    // one send was logged
    expect(await run((s) => s.tx.select().from(notificationLog))).toHaveLength(1);
  });
});

describe("when sessions end", () => {
  it("signing out everywhere, suspending, a password reset and the under-13 lock leave no phone behind; sign out others keeps them", async () => {
    const owner = await makeUser("Owner");
    process.env.ADMIN_EMAILS = [process.env.ADMIN_EMAILS, owner.user.email].filter(Boolean).join(",");
    await getDb().update(users).set({ totpEnabledAt: new Date() }).where(eq(users.id, owner.user.id));
    const admin = (await adminFor(getDb(), owner.user.id))!;
    const phone = async (n: number) => {
      const u = await makeUser();
      await u.run((s) => saveNativeDevice(s, { token: tok(n), platform: "ios", environment: "production" }));
      return u;
    };
    const everywhere = await phone(80);
    await signOutEverywhere(getDb(), admin, everywhere.user.id);
    expect(await everywhere.run(listNativeDevices)).toHaveLength(0);
    const suspended = await phone(81);
    await setSuspended(getDb(), admin, suspended.user.id, true);
    expect(await suspended.run(listNativeDevices)).toHaveLength(0);
    const reset = await phone(82);
    const token = randomBytes(32).toString("base64url");
    await getDb()
      .insert(passwordResets)
      .values({ id: createHash("sha256").update(token).digest("hex"), userId: reset.user.id, expiresAt: new Date(Date.now() + 60_000) });
    await resetPassword(getDb(), token, "a fresh long passphrase after reset 41");
    expect(await reset.run(listNativeDevices)).toHaveLength(0);
    // sign out others keeps this phone's row: the person's other sessions end, this one doesn't, and the code can't tell which phone it is
    const keeps = await phone(83);
    await getDb().delete(sessions).where(eq(sessions.userId, keeps.user.id));
    expect(await keeps.run(listNativeDevices)).toHaveLength(1);
  });
});

describe("a phone leaves its account on the token alone", () => {
  const anon = (token: string, ip = "198.51.100.7") =>
    route.DELETE(
      new Request("http://localhost/api/push/native", {
        method: "DELETE",
        headers: { "content-type": "application/json", "x-real-ip": ip },
        body: JSON.stringify({ token, platform: "ios" }),
      }),
    );
  const bucket = (ip: string) =>
    getDb()
      .delete(rateLimitBuckets)
      .where(eq(rateLimitBuckets.key, `push-native-anon:${ip}`));

  it("with no session and the right token, the row is gone (A's session expired)", async () => {
    const a = await makeUser();
    asUser(a.user);
    expect((await call("POST", dev(60))).status).toBe(200);
    expect(await a.run(listNativeDevices)).toHaveLength(1);
    asUser(null);
    expect((await anon(tok(60))).status).toBe(200);
    expect(await a.run(listNativeDevices)).toHaveLength(0);
  });

  it("with another account signed in, the right token still removes it", async () => {
    const a = await makeUser();
    const b = await makeUser();
    asUser(a.user);
    await call("POST", dev(61));
    asUser(b.user);
    expect((await call("DELETE", { token: tok(61), platform: "ios" })).status).toBe(200);
    expect(await a.run(listNativeDevices)).toHaveLength(0);
  });

  it("a wrong or garbage token removes nothing, and the answer is the same", async () => {
    const a = await makeUser();
    asUser(a.user);
    await call("POST", dev(62));
    asUser(null);
    const right = await (await anon(tok(63))).text(); // well-formed, not registered
    expect(await (await anon(tok(62).replace(/.$/, "0"))).text()).toBe(right);
    expect((await anon(tok(62), "198.51.100.8")).status).toBe(200); // the real one, so we know the setup works...
    expect(await a.run(listNativeDevices)).toHaveLength(0); // ...and it was the only one that did anything
    for (const bad of ["../x", "", "zz".repeat(40), "A".repeat(64)]) {
      const r = await anon(bad, "198.51.100.9");
      expect([200, 400]).toContain(r.status); // malformed is refused the same way for everyone
    }
  });

  it("the other person's row is not touched by a different token", async () => {
    const a = await makeUser();
    asUser(a.user);
    await call("POST", dev(64));
    asUser(null);
    await anon(tok(65));
    expect(await a.run(listNativeDevices)).toHaveLength(1);
  });

  it("is limited per network when there is no session", async () => {
    asUser(null);
    const ip = "198.51.100.77";
    await bucket(ip);
    for (let i = 0; i < 60; i++) expect((await anon(tok(70), ip)).status).toBe(200);
    expect((await anon(tok(70), ip)).status).toBe(429);
    await bucket(ip);
  });
});
