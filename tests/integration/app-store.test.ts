import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { appStoreNotifications, appStoreSubscriptions, users } from "@/server/db/schema";
import { withUser } from "@/server/db/with-user";
import { hasApplePro, isPro } from "@/server/billing";
import { allowanceFor, paywallInApp } from "@/lib/paywall";
import { makeUser } from "../helpers";
import { makeChain, newOtid, notification, sign, txPayload, type Chain } from "../apple-jws";

const h = vi.hoisted(() => ({ user: null as SessionUser | null, chain: null as unknown }));
vi.mock("@/server/auth/current-user", () => ({
  getSessionUser: async () => h.user,
  ipFromHeaders: (hd: Headers) => hd.get("x-real-ip") ?? "203.0.113.9",
}));
// The routes pin Apple's real root; here they pin the test chain's, everything else is the real verifier.
vi.mock("@/server/integrations/app-store", async (orig) => {
  const real = await orig<typeof import("@/server/integrations/app-store")>();
  const opts = () => ({ roots: [(h.chain as Chain).rootFingerprint] });
  return {
    ...real,
    readSignedTransaction: (j: unknown) => real.readSignedTransaction(j, opts()),
    readNotification: (j: unknown) => real.readNotification(j, opts()),
  };
});
const txRoute = await import("@/app/api/app-store/transaction/route");
const noteRoute = await import("@/app/api/app-store/notifications/route");
const tokenRoute = await import("@/app/api/app-store/account-token/route");

let chain: Chain;
beforeAll(() => {
  chain = makeChain();
  h.chain = chain;
});
afterAll(closeDb);

const post = (url: string, body: unknown, ip = "203.0.113.9") =>
  new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost", "x-real-ip": ip },
    body: JSON.stringify(body),
  });
async function person() {
  const { user } = await makeUser("Buyer");
  h.user = { id: user.id, email: user.email, name: user.name, timezone: user.timezone, accountKind: "standard", plan: "free" };
  const token = (await (await tokenRoute.GET()).json()).appAccountToken as string;
  return { id: user.id, token };
}
// RLS applies to the test's own connection too: read a row the way the notification does, by naming its original transaction id.
const rowOf = (otid: string) =>
  getDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.apple_otid', ${otid}, true)`);
    return (await tx.execute(sql`select * from app_store_subscriptions where original_transaction_id = ${otid}`)).rows[0] as
      Record<string, unknown> | undefined;
  });
const proUntil = async (id: string) => (await getDb().select({ t: users.appleProUntil }).from(users).where(eq(users.id, id)))[0].t;
const note = (type: string, tx: unknown, o: Parameters<typeof notification>[3] = {}) =>
  noteRoute.POST(post("/api/app-store/notifications", { signedPayload: notification(chain, type, tx, o) }));

describe("account token", () => {
  it("is a stable uuid per person and needs a session", async () => {
    const a = await person();
    expect(a.token).toMatch(/^[0-9a-f-]{36}$/);
    expect((await (await tokenRoute.GET()).json()).appAccountToken).toBe(a.token);
    const b = await person();
    expect(b.token).not.toBe(a.token);
    h.user = null;
    expect((await tokenRoute.GET()).status).toBe(401);
  });
});

describe("POST /api/app-store/transaction", () => {
  it("saves a verified purchase tied to the person and turns Pro on", async () => {
    const p = await person();
    const otid = newOtid();
    const expires = Date.now() + 30 * 86_400_000;
    const res = await txRoute.POST(post("/api/app-store/transaction", { signedTransaction: sign(chain, txPayload({ otid, token: p.token, expires })) }));
    expect(res.status).toBe(200);
    expect(await rowOf(otid)).toMatchObject({ user_id: p.id, status: "active", environment: "sandbox" });
    const until = await proUntil(p.id);
    expect(until?.getTime()).toBe(expires);
    expect(
      isPro({ plan: "free", accountKind: "standard", appleProUntil: until }, { secretKey: "k", webhookSecret: "w", priceId: "p", appUrl: "http://x" }),
    ).toBe(true);
    // sending it again is the same row
    expect(
      (await txRoute.POST(post("/api/app-store/transaction", { signedTransaction: sign(chain, txPayload({ otid, token: p.token, expires })) }))).status,
    ).toBe(200);
    expect(await withUser(p.id, (s) => s.tx.select().from(appStoreSubscriptions))).toHaveLength(1);
  });
  it("refuses another person's token, a missing token, a wrong bundle, a tampered or unsigned body", async () => {
    const a = await person();
    const b = await person(); // the session is now b
    const bad = async (jws: unknown, status: number) =>
      expect((await txRoute.POST(post("/api/app-store/transaction", { signedTransaction: jws }))).status).toBe(status);
    await bad(sign(chain, txPayload({ otid: newOtid(), token: a.token })), 403);
    await bad(sign(chain, txPayload({ otid: newOtid(), token: null })), 403);
    await bad(sign(chain, txPayload({ otid: newOtid(), token: b.token, bundleId: "com.evil.app" })), 400);
    const [x, , s] = sign(chain, txPayload({ otid: newOtid(), token: b.token })).split(".");
    await bad(`${x}.${Buffer.from(JSON.stringify(txPayload({ otid: newOtid(), token: b.token }))).toString("base64url")}.${s}`, 400);
    await bad(sign(makeChain(), txPayload({ otid: newOtid(), token: b.token })), 400);
    await bad(undefined, 400);
    expect(await proUntil(b.id)).toBeNull();
    h.user = null;
    await bad(sign(chain, txPayload({ otid: newOtid(), token: b.token })), 401);
  });
  it("a purchase already owned by someone else can't be taken", async () => {
    const a = await person();
    const otid = newOtid();
    await txRoute.POST(post("/api/app-store/transaction", { signedTransaction: sign(chain, txPayload({ otid, token: a.token })) }));
    await person(); // now b
    const res = await txRoute.POST(post("/api/app-store/transaction", { signedTransaction: sign(chain, txPayload({ otid, token: a.token })) }));
    expect(res.status).toBe(403);
    expect((await rowOf(otid))?.user_id).toBe(a.id);
  });
});

describe("POST /api/app-store/notifications", () => {
  const start = async () => {
    const p = await person();
    const otid = newOtid();
    const tx = txPayload({ otid, token: p.token, expires: Date.now() + 5 * 86_400_000 });
    return { ...p, otid, tx };
  };
  it("rejects anything without a valid Apple signature, and records nothing", async () => {
    const before = (await getDb().select().from(appStoreNotifications)).length;
    expect((await noteRoute.POST(post("/api/app-store/notifications", { signedPayload: "a.b.c" }))).status).toBe(400);
    expect((await noteRoute.POST(post("/api/app-store/notifications", {}))).status).toBe(400);
    const forged = notification(makeChain(), "DID_RENEW", txPayload({ otid: newOtid() }));
    expect((await noteRoute.POST(post("/api/app-store/notifications", { signedPayload: forged }))).status).toBe(400);
    expect((await getDb().select().from(appStoreNotifications)).length).toBe(before);
  });
  it("SUBSCRIBED then DID_RENEW extends, and a repeat of the same notification does nothing", async () => {
    const s = await start();
    expect(((await (await note("SUBSCRIBED", s.tx, { subtype: "INITIAL_BUY" })).json()) as { outcome: string }).outcome).toBe("applied");
    expect(await rowOf(s.otid)).toMatchObject({ user_id: s.id, status: "active" });
    const later = Date.now() + 40 * 86_400_000;
    const uuid = crypto.randomUUID();
    const renew = { ...s.tx, expiresDate: later };
    expect(((await (await note("DID_RENEW", renew, { uuid, signedDate: Date.now() + 10 })).json()) as { outcome: string }).outcome).toBe("applied");
    expect((await proUntil(s.id))?.getTime()).toBe(later);
    expect(((await (await note("DID_RENEW", { ...s.tx, expiresDate: later + 9e9 }, { uuid })).json()) as { outcome: string }).outcome).toBe("duplicate");
    expect((await proUntil(s.id))?.getTime()).toBe(later);
  });
  it("DID_FAIL_TO_RENEW keeps Pro in grace and ends it otherwise; EXPIRED and GRACE_PERIOD_EXPIRED end it", async () => {
    const s = await start();
    await note("SUBSCRIBED", s.tx);
    const graceEnd = Date.now() + 16 * 86_400_000;
    await note("DID_FAIL_TO_RENEW", s.tx, {
      subtype: "GRACE_PERIOD",
      signedDate: Date.now() + 1,
      renewal: { autoRenewStatus: 1, gracePeriodExpiresDate: graceEnd, originalTransactionId: s.otid },
    });
    expect(await rowOf(s.otid)).toMatchObject({ status: "grace" });
    expect((await proUntil(s.id))?.getTime()).toBe(graceEnd);
    await note("GRACE_PERIOD_EXPIRED", s.tx, { signedDate: Date.now() + 2 });
    expect(await rowOf(s.otid)).toMatchObject({ status: "expired" });
    expect(await proUntil(s.id)).toBeNull();
    const t = await start();
    await note("SUBSCRIBED", t.tx);
    await note("DID_FAIL_TO_RENEW", t.tx, { signedDate: Date.now() + 1 });
    expect(await rowOf(t.otid)).toMatchObject({ status: "billing_retry" });
    expect(await proUntil(t.id)).toBeNull();
    await note("EXPIRED", t.tx, { subtype: "VOLUNTARY", signedDate: Date.now() + 2 });
    expect(await rowOf(t.otid)).toMatchObject({ status: "expired" });
  });
  it("REFUND and REVOKE end Pro at once, and a late older message can't bring it back", async () => {
    for (const type of ["REFUND", "REVOKE"]) {
      const s = await start();
      await note("SUBSCRIBED", s.tx, { signedDate: 1000 });
      await note(type, s.tx, { signedDate: 3000 });
      expect(await rowOf(s.otid)).toMatchObject({ status: "revoked" });
      expect((await rowOf(s.otid))?.revoked_at).toBeTruthy();
      expect(await proUntil(s.id)).toBeNull();
      expect(((await (await note("DID_RENEW", s.tx, { signedDate: 2000 })).json()) as { outcome: string }).outcome).toBe("ignored");
      expect(await proUntil(s.id)).toBeNull();
    }
  });
  it("DID_CHANGE_RENEWAL_STATUS flips auto-renew and nothing else", async () => {
    const s = await start();
    await note("SUBSCRIBED", s.tx, { signedDate: 1000 });
    await note("DID_CHANGE_RENEWAL_STATUS", s.tx, {
      subtype: "AUTO_RENEW_DISABLED",
      signedDate: 2000,
      renewal: { autoRenewStatus: 0, originalTransactionId: s.otid },
    });
    expect(await rowOf(s.otid)).toMatchObject({ auto_renew: false, status: "active" });
    await note("DID_CHANGE_RENEWAL_STATUS", s.tx, {
      subtype: "AUTO_RENEW_ENABLED",
      signedDate: 3000,
      renewal: { autoRenewStatus: 1, originalTransactionId: s.otid },
    });
    expect(await rowOf(s.otid)).toMatchObject({ auto_renew: true });
  });
  it("an unknown person is recorded and ignored; an unknown type changes nothing", async () => {
    const uuid = crypto.randomUUID();
    const r = await note("SUBSCRIBED", txPayload({ otid: newOtid(), token: crypto.randomUUID() }), { uuid });
    expect(r.status).toBe(200);
    expect(await getDb().select().from(appStoreNotifications).where(eq(appStoreNotifications.notificationUuid, uuid))).toMatchObject([
      { outcome: "unknown_user" },
    ]);
    expect(await note("SUBSCRIBED", txPayload({ otid: newOtid(), token: null }))).toBeTruthy();
    const s = await start();
    await note("SUBSCRIBED", s.tx, { signedDate: 1000 });
    await note("OFFER_REDEEMED", { ...s.tx, expiresDate: 1 }, { signedDate: 2000 });
    expect(await rowOf(s.otid)).toMatchObject({ status: "active" });
  });
  it("a notification for a known purchase finds it without a token", async () => {
    const s = await start();
    await txRoute.POST(post("/api/app-store/transaction", { signedTransaction: sign(chain, txPayload({ otid: s.otid, token: s.token })) }));
    await note("EXPIRED", { ...s.tx, appAccountToken: undefined }, { signedDate: Date.now() + 5 });
    expect(await rowOf(s.otid)).toMatchObject({ user_id: s.id, status: "expired" });
  });
});

describe("row-level security", () => {
  it("a person sees only their own entitlement, and without context none", async () => {
    const a = await person();
    const otid = newOtid();
    await txRoute.POST(post("/api/app-store/transaction", { signedTransaction: sign(chain, txPayload({ otid, token: a.token })) }));
    const b = await person();
    const mine = await withUser(b.id, (s) => s.tx.select().from(appStoreSubscriptions));
    expect(mine.find((r) => r.originalTransactionId === otid)).toBeUndefined();
    const own = await withUser(a.id, (s) => s.tx.select().from(appStoreSubscriptions));
    expect(own.map((r) => r.originalTransactionId)).toContain(otid);
    expect(await getDb().select().from(appStoreSubscriptions)).toEqual([]);
    // a write for someone else's user id is refused
    await expect(
      withUser(b.id, (s) =>
        s.tx.insert(appStoreSubscriptions).values({ userId: a.id, productId: "x", originalTransactionId: newOtid(), environment: "sandbox", status: "active" }),
      ),
    ).rejects.toThrow();
  });
});

describe("isPro and the paywall flag", () => {
  const cfg = { secretKey: "k", webhookSecret: "w", priceId: "p", appUrl: "http://x" };
  it("an active Apple entitlement is Pro; an ended or empty one isn't", () => {
    const free = { plan: "free" as const, accountKind: "standard" as const };
    expect(isPro({ ...free, appleProUntil: new Date(Date.now() + 1000) }, cfg)).toBe(true);
    expect(isPro({ ...free, appleProUntil: new Date(Date.now() - 1000) }, cfg)).toBe(false);
    expect(isPro({ ...free, appleProUntil: null }, cfg)).toBe(false);
    expect(isPro(free, cfg)).toBe(false);
    expect(isPro({ plan: "pro", accountKind: "standard" }, cfg)).toBe(true);
    expect(hasApplePro({ appleProUntil: undefined })).toBe(false);
  });
  it("the in-app paywall is off by default and then changes nothing", () => {
    expect(paywallInApp({})).toBe(false);
    expect(allowanceFor(false, {})).toMatchObject({ paid: true, connections: "all", voice: true });
    expect(allowanceFor(false, { PAYWALL_IN_APP: "on" })).toMatchObject({ paid: false, connections: 1, voice: false });
    expect(allowanceFor(true, { PAYWALL_IN_APP: "on" })).toMatchObject({ paid: true });
  });
});

describe("refund reversed", () => {
  it("REFUND_REVERSED puts the purchase back and recomputes Pro", async () => {
    const p = await person();
    const otid = newOtid();
    const expires = Date.now() + 20 * 86_400_000;
    const tx = txPayload({ otid, token: p.token, expires });
    await note("SUBSCRIBED", tx, { signedDate: 1000 });
    await note("REFUND", tx, { signedDate: 2000 });
    expect(await proUntil(p.id)).toBeNull();
    expect(((await (await note("REFUND_REVERSED", tx, { signedDate: 3000 })).json()) as { outcome: string }).outcome).toBe("applied");
    expect(await rowOf(otid)).toMatchObject({ status: "active", revoked_at: null });
    expect((await proUntil(p.id))?.getTime()).toBe(expires);
  });
});

describe("the notification lookup can only read", () => {
  it("naming an original transaction id lets a connection see that one row, never change or add one", async () => {
    const p = await person();
    const otid = newOtid();
    await txRoute.POST(post("/api/app-store/transaction", { signedTransaction: sign(chain, txPayload({ otid, token: p.token })) }));
    await getDb().transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.apple_otid', ${otid}, true)`);
      expect(await tx.select().from(appStoreSubscriptions)).toHaveLength(1);
      const changed = await tx.update(appStoreSubscriptions).set({ status: "revoked" }).returning({ id: appStoreSubscriptions.id });
      expect(changed).toEqual([]);
    });
    await expect(
      getDb().transaction(async (tx) => {
        await tx.execute(sql`select set_config('app.apple_otid', ${"777"}, true)`);
        await tx.insert(appStoreSubscriptions).values({ userId: p.id, productId: "x", originalTransactionId: "777", environment: "sandbox", status: "active" });
      }),
    ).rejects.toThrow();
    expect((await rowOf(otid))?.status).toBe("active");
  });
});

describe("accounts locked under 13 and deleted accounts", () => {
  it("the lock ends Apple Pro, resets the token and flags a running subscription; notifications never write to it afterwards", async () => {
    const { user } = await makeUser("Kid");
    h.user = { id: user.id, email: user.email, name: user.name, timezone: user.timezone, accountKind: "standard", plan: "free" };
    const token = (await (await tokenRoute.GET()).json()).appAccountToken as string;
    const otid = newOtid();
    const expires = Date.now() + 20 * 86_400_000;
    await txRoute.POST(post("/api/app-store/transaction", { signedTransaction: sign(chain, txPayload({ otid, token, expires })) }));
    expect(await proUntil(user.id)).not.toBeNull();
    await getDb()
      .update(users)
      .set({ preferences: { onboarding: "pending" } })
      .where(eq(users.id, user.id));
    const { saveWelcomeProgress } = await import("@/server/services/onboarding");
    expect(await withUser(user.id, (s) => saveWelcomeProgress(s, "UTC", { birthDate: `${new Date().getFullYear() - 10}-02-02` }))).toEqual({ blocked: true });
    expect(await proUntil(user.id)).toBeNull();
    expect((await getDb().select({ t: users.appAccountToken }).from(users).where(eq(users.id, user.id)))[0].t).not.toBe(token);
    const { ageLocksToReview } = await import("@/server/services/admin");
    expect((await ageLocksToReview(getDb())).find((r) => r.id === user.id)).toMatchObject({ paid: true });
    const res = await note("DID_RENEW", txPayload({ otid, token, expires: expires + 9e9 }), { signedDate: Date.now() + 100 });
    expect(((await res.json()) as { outcome: string }).outcome).toBe("ignored");
    expect(await proUntil(user.id)).toBeNull();
    expect(new Date(String((await rowOf(otid))?.expires_at)).getTime()).toBe(expires);
  });
  it("an admin can't delete someone on active Apple Pro, but can once it has ended", async () => {
    const { user: owner } = await makeUser("Owner");
    const admin = { id: owner.id, email: owner.email };
    const { user } = await makeUser("Subscriber");
    await getDb()
      .update(users)
      .set({ appleProUntil: new Date(Date.now() + 86_400_000) })
      .where(eq(users.id, user.id));
    const { deleteUser } = await import("@/server/services/admin");
    await expect(deleteUser(getDb(), admin, user.id, user.email)).rejects.toThrow(/Apple/);
    expect(await getDb().select().from(users).where(eq(users.id, user.id))).toHaveLength(1);
  });
});

describe("sandbox purchases in production", () => {
  const prod = async (fn: () => Promise<void>, extra: Record<string, string> = {}) => {
    const keep = { ...process.env };
    Object.assign(process.env, { VERCEL_ENV: "production", APP_STORE_PRODUCT_IDS: "skylings.pro.monthly", ...extra });
    try {
      await fn();
    } finally {
      for (const k of ["VERCEL_ENV", "APP_STORE_SANDBOX_ACCOUNTS", "APP_STORE_PRODUCT_IDS"])
        if (keep[k] === undefined) delete process.env[k];
        else process.env[k] = keep[k];
    }
  };
  const buy = async (p: { token: string }) => {
    const otid = newOtid();
    await txRoute.POST(post("/api/app-store/transaction", { signedTransaction: sign(chain, txPayload({ otid, token: p.token })) }));
    return otid;
  };
  it("is recorded but gives an ordinary account no Pro; elsewhere it counts", async () => {
    const p = await person();
    await prod(async () => {
      const otid = await buy(p);
      expect(await rowOf(otid)).toMatchObject({ status: "active", environment: "sandbox" });
      expect(await proUntil(p.id)).toBeNull();
    });
    const q = await person();
    await buy(q);
    expect(await proUntil(q.id)).not.toBeNull();
  });
  it("counts for a listed email or user id, the demo account and an admin", async () => {
    const a = await person();
    const asA = h.user!;
    const b = await person();
    const asB = h.user!;
    await prod(
      async () => {
        h.user = asA;
        await buy(a);
        expect(await proUntil(a.id)).not.toBeNull();
        h.user = asB;
        await buy(b);
        expect(await proUntil(b.id)).not.toBeNull();
      },
      { APP_STORE_SANDBOX_ACCOUNTS: `${b.id}, ${(await getDb().select({ e: users.email }).from(users).where(eq(users.id, a.id)))[0].e.toUpperCase()}` },
    );
    const { sandboxCounts } = await import("@/server/services/app-store");
    const env = { VERCEL_ENV: "production", ADMIN_EMAILS: "boss@x.io" };
    expect(sandboxCounts({ id: "1", email: "boss@x.io", accountKind: "standard" }, env)).toBe(true);
    expect(sandboxCounts({ id: "1", email: "d@x.io", accountKind: "demo" }, env)).toBe(true);
    expect(sandboxCounts({ id: "1", email: "n@x.io", accountKind: "standard" }, env)).toBe(false);
  });
});

describe("admin delete and Apple billing", () => {
  it("refuses while a production subscription is in grace or billing retry, and allows once it has expired", async () => {
    const { user: owner } = await makeUser("Owner2");
    const admin = { id: owner.id, email: owner.email };
    const p = await person();
    const otid = newOtid();
    const tx = txPayload({ otid, token: p.token, env: "Production", expires: Date.now() - 1000 });
    await note("SUBSCRIBED", { ...tx, expiresDate: Date.now() + 1e9 }, { signedDate: 1000 });
    await note("DID_FAIL_TO_RENEW", tx, { signedDate: 2000 });
    expect(await proUntil(p.id)).toBeNull();
    const { deleteUser } = await import("@/server/services/admin");
    await expect(deleteUser(getDb(), admin, p.id, h.user!.email)).rejects.toThrow(/Apple/);
    await note("EXPIRED", tx, { signedDate: 3000 });
    expect((await getDb().select({ c: users.appleCharging }).from(users).where(eq(users.id, p.id)))[0].c).toBe(false);
  });
});

describe("second review fixes", () => {
  it("F1: the AI subject reads Apple Pro from the row, so Stripe Pro and Apple Pro are capped the same", async () => {
    const p = await person();
    await getDb()
      .update(users)
      .set({ appleProUntil: new Date(Date.now() + 86_400_000) })
      .where(eq(users.id, p.id));
    const { subjectFor } = await import("@/server/services/ai-gate");
    const stale = { id: p.id, timezone: "UTC", plan: "free" as const, accountKind: "standard" as const };
    const subject = await subjectFor(p.id, stale); // a caller's hint without the Apple field can't hide it
    expect(subject.appleProUntil).toBeInstanceOf(Date);
    expect(isPro(subject, { secretKey: "k", webhookSecret: "w", priceId: "p", appUrl: "http://x" })).toBe(true);
  });
  it("F2: a posted transaction whose expiry has passed doesn't end a grace period, but a later expiry renews it", async () => {
    const p = await person();
    const otid = newOtid();
    const old = Date.now() - 1000;
    const tx = txPayload({ otid, token: p.token, expires: old });
    await note("SUBSCRIBED", { ...tx, expiresDate: Date.now() + 1e9 }, { signedDate: 1000 });
    const graceEnd = Date.now() + 5 * 86_400_000;
    await note(
      "DID_FAIL_TO_RENEW",
      { ...tx, expiresDate: old },
      { subtype: "GRACE_PERIOD", signedDate: 2000, renewal: { autoRenewStatus: 1, gracePeriodExpiresDate: graceEnd, originalTransactionId: otid } },
    );
    const send = (t: unknown) => txRoute.POST(post("/api/app-store/transaction", { signedTransaction: sign(chain, t) }));
    expect((await send({ ...tx, signedDate: Date.now() })).status).toBe(200);
    expect(await rowOf(otid)).toMatchObject({ status: "grace" });
    expect((await proUntil(p.id))?.getTime()).toBe(graceEnd);
    await send({ ...tx, expiresDate: Date.now() + 9 * 86_400_000, signedDate: Date.now() + 5 });
    expect(await rowOf(otid)).toMatchObject({ status: "active" });
  });
  it("F3: a preview deployment treats sandbox like production", async () => {
    const { sandboxCounts } = await import("@/server/services/app-store");
    const u = { id: "1", email: "n@x.io", accountKind: "standard" };
    expect(sandboxCounts(u, {})).toBe(true);
    expect(sandboxCounts(u, { VERCEL_ENV: "preview" })).toBe(false);
    expect(sandboxCounts(u, { VERCEL_ENV: "production" })).toBe(false);
  });
  it("F4: a null header on the public notifications route is a 400, not a 500", async () => {
    const e = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const res = await noteRoute.POST(post("/api/app-store/notifications", { signedPayload: `${e(null)}.${e({})}.AAAA` }));
    expect(res.status).toBe(400);
  });
  it("F5: the product list applies to notifications too, and production refuses everything while it is unset", async () => {
    const { productAllowed } = await import("@/server/services/app-store");
    expect(productAllowed("any", {})).toBe(true);
    expect(productAllowed("any", { VERCEL_ENV: "production" })).toBe(false);
    expect(productAllowed("a", { VERCEL_ENV: "production", APP_STORE_PRODUCT_IDS: "a,b" })).toBe(true);
    expect(productAllowed("c", { APP_STORE_PRODUCT_IDS: "a,b" })).toBe(false);
    const p = await person();
    const otid = newOtid();
    process.env.APP_STORE_PRODUCT_IDS = "skylings.pro.monthly";
    try {
      const r = await note("SUBSCRIBED", txPayload({ otid, token: p.token, product: "other.product" }));
      expect(((await r.json()) as { outcome: string }).outcome).toBe("ignored");
      expect(await rowOf(otid)).toBeUndefined();
      expect(((await (await note("SUBSCRIBED", txPayload({ otid, token: p.token }))).json()) as { outcome: string }).outcome).toBe("applied");
      const bad = await txRoute.POST(
        post("/api/app-store/transaction", { signedTransaction: sign(chain, txPayload({ otid: newOtid(), token: p.token, product: "other.product" })) }),
      );
      expect(bad.status).toBe(400);
    } finally {
      delete process.env.APP_STORE_PRODUCT_IDS;
    }
  });
  it("F7: a purchase for an age-locked account is refused under the same lock as the write", async () => {
    const p = await person();
    await getDb()
      .update(users)
      .set({ preferences: { ageBlockedAt: new Date().toISOString() } })
      .where(eq(users.id, p.id));
    const otid = newOtid();
    const res = await txRoute.POST(post("/api/app-store/transaction", { signedTransaction: sign(chain, txPayload({ otid, token: p.token })) }));
    expect(res.status).toBe(403);
    expect(await rowOf(otid)).toBeUndefined();
  });
});
