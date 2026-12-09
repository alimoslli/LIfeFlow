import { and, eq, sql } from "drizzle-orm";
import { appStoreProductIds } from "@/lib/paywall";
import { isAdminEmail } from "@/server/auth/admin";
import { getDb, type Database } from "@/server/db/client";
import { appStoreNotifications, appStoreSubscriptions, users } from "@/server/db/schema";
import { type VerifiedNotification, type VerifiedTransaction } from "@/server/integrations/app-store";
import { ServiceError } from "./errors";

/**
 * The App Store entitlement store (migration 0097). A subscription row exists only from an Apple-signed transaction the signed-in
 * app sent (tied to the person by the uuid we issued them) or an Apple-signed notification. `users.apple_pro_until` mirrors it so
 * the plan check (`isPro`) stays a plain read of the session's user; it is time-based, so an ended subscription stops counting even
 * if a notification never arrives.
 */
type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Status = "active" | "grace" | "billing_retry" | "expired" | "revoked";
type Row = typeof appStoreSubscriptions.$inferSelect;

/** Product ids are config (APP_STORE_PRODUCT_IDS). Unset: any product of our bundle is accepted, except in production, where nothing is until the list is set. */
export function productAllowed(productId: string, env: Record<string, string | undefined> = process.env): boolean {
  const list = appStoreProductIds(env);
  if (list.length) return list.includes(productId);
  return env.VERCEL_ENV !== "production";
}

/** The uuid the iPhone app gives StoreKit as `appAccountToken` for this person's purchases. Same value every time. */
export async function accountTokenFor(userId: string, db: Database = getDb()): Promise<string> {
  const [row] = await db.select({ t: users.appAccountToken }).from(users).where(eq(users.id, userId));
  if (!row) throw new ServiceError("Not found");
  return row.t;
}

/** When this entitlement stops granting Pro (null = it doesn't now). */
export function proUntilOf(r: { status: Status; expiresAt: Date | null; graceExpiresAt: Date | null; revokedAt: Date | null }): Date | null {
  if (r.revokedAt || r.status === "revoked") return null;
  if (r.status === "active") return r.expiresAt;
  if (r.status === "grace") return r.graceExpiresAt ?? r.expiresAt;
  return null;
}

const proFrom = (r: Row): Status => (r.revokedAt ? "revoked" : r.status);

/**
 * On a deployed build (production or preview) a sandbox purchase is free to make (App Review, TestFlight, anyone), so it counts as Pro only for the demo
 * account, an admin, or an email or user id listed in APP_STORE_SANDBOX_ACCOUNTS. Only local dev and tests (no VERCEL_ENV) count it freely; a preview shares the live database, so it is treated like production.
 */
export function sandboxCounts(u: { id: string; email: string; accountKind: string }, env: Record<string, string | undefined> = process.env): boolean {
  if (!env.VERCEL_ENV) return true; // only local dev and tests: previews and production share the live database
  if (u.accountKind === "demo" || isAdminEmail(u.email, env)) return true;
  const listed = (env.APP_STORE_SANDBOX_ACCOUNTS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return listed.includes(u.email.toLowerCase()) || listed.includes(u.id.toLowerCase());
}

async function recomputeProUntil(tx: Tx, userId: string) {
  const [u] = await tx.select({ id: users.id, email: users.email, accountKind: users.accountKind }).from(users).where(eq(users.id, userId));
  const allowSandbox = !!u && sandboxCounts(u);
  const all = await tx.select().from(appStoreSubscriptions).where(eq(appStoreSubscriptions.userId, userId));
  const rows = all.filter((r) => r.environment !== "sandbox" || allowSandbox);
  const times = rows.map((r) => proUntilOf({ ...r, status: proFrom(r) })).filter((d): d is Date => d !== null);
  const until = times.length ? new Date(Math.max(...times.map((d) => d.getTime()))) : null;
  const charging = all.some((r) => r.environment === "production" && !r.revokedAt && (r.status === "grace" || r.status === "billing_retry"));
  await tx.update(users).set({ appleProUntil: until, appleCharging: charging }).where(eq(users.id, userId));
}

async function asUser(tx: Tx, userId: string, otid: string) {
  await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
  await tx.execute(sql`select set_config('app.apple_otid', ${otid}, true)`);
}

function statusFromTransaction(t: VerifiedTransaction, now: Date): Status {
  if (t.revokedAt) return "revoked";
  return t.expiresAt && t.expiresAt > now ? "active" : "expired";
}

/**
 * The signed-in app's purchase. `t` is already verified by readSignedTransaction. It is accepted only when it carries this person's
 * own account token, so a transaction can't be handed to another account.
 */
export async function recordTransaction(userId: string, t: VerifiedTransaction, now = new Date(), db: Database = getDb()) {
  return db.transaction(async (tx) => {
    await asUser(tx, userId, t.originalTransactionId);
    // first writer for a person locks their row (concurrent sends of the same purchase, an under-13 lock); the token is checked under that lock
    const [me] = await tx.select({ token: users.appAccountToken, prefs: users.preferences }).from(users).where(eq(users.id, userId)).for("update");
    if (!me || me.prefs?.ageBlockedAt || !t.appAccountToken || t.appAccountToken !== me.token.toLowerCase()) {
      throw new ServiceError("This purchase isn't tied to your account.");
    }
    const [existing] = await tx.select().from(appStoreSubscriptions).where(eq(appStoreSubscriptions.originalTransactionId, t.originalTransactionId));
    if (existing && existing.userId !== userId) throw new ServiceError("This purchase belongs to another account.");
    if (existing?.lastSignedAt && existing.lastSignedAt > t.signedAt) {
      await recomputeProUntil(tx, userId);
      return { status: existing.status as Status, expiresAt: existing.expiresAt };
    }
    // a grace or retry state set by Apple's notifications stays until the transaction has a later expiry (a renewal) or is revoked: a posted
    // transaction whose expiry has simply passed must not end the grace period early
    const renewed = !!t.expiresAt && (!existing?.expiresAt || t.expiresAt > existing.expiresAt);
    const keepGrace = !!existing && (existing.status === "grace" || existing.status === "billing_retry") && !t.revokedAt && !renewed;
    const status: Status = keepGrace ? (existing.status as Status) : statusFromTransaction(t, now);
    const values = {
      productId: t.productId,
      environment: t.environment,
      status,
      expiresAt: keepGrace ? existing.expiresAt : t.expiresAt,
      graceExpiresAt: keepGrace ? existing.graceExpiresAt : status === "active" ? null : (existing?.graceExpiresAt ?? null),
      revokedAt: t.revokedAt,
      lastSignedAt: t.signedAt,
    };
    if (existing) await tx.update(appStoreSubscriptions).set(values).where(eq(appStoreSubscriptions.id, existing.id));
    else await tx.insert(appStoreSubscriptions).values({ userId, originalTransactionId: t.originalTransactionId, source: "apple", ...values });
    await recomputeProUntil(tx, userId);
    return { status, expiresAt: values.expiresAt };
  });
}

type Next = Partial<Pick<Row, "status" | "expiresAt" | "graceExpiresAt" | "autoRenew" | "revokedAt">>;

/** What a notification type does to the entitlement. Unknown types change nothing (they are still recorded). */
export function nextState(n: VerifiedNotification, now: Date): Next | null {
  const t = n.transaction;
  const base: Next = t ? { expiresAt: t.expiresAt } : {};
  switch (n.type) {
    case "SUBSCRIBED":
    case "DID_RENEW":
      if (!t) return null;
      return {
        ...base,
        status: statusFromTransaction(t, now) === "revoked" ? "revoked" : "active",
        graceExpiresAt: null,
        revokedAt: t.revokedAt,
        ...(n.renewal?.autoRenew != null ? { autoRenew: n.renewal.autoRenew } : {}),
      };
    case "DID_FAIL_TO_RENEW":
      return n.subtype === "GRACE_PERIOD"
        ? { ...base, status: "grace", graceExpiresAt: n.renewal?.graceUntil ?? null }
        : { ...base, status: "billing_retry", graceExpiresAt: null };
    case "EXPIRED":
    case "GRACE_PERIOD_EXPIRED":
      return { ...base, status: "expired", graceExpiresAt: null };
    case "REFUND_REVERSED":
      // Apple took the refund back: the purchase counts again for what it was signed as
      if (!t) return null;
      return { ...base, status: t.expiresAt && t.expiresAt > now ? "active" : "expired", graceExpiresAt: null, revokedAt: null };
    case "REFUND":
    case "REVOKE":
      return { ...base, status: "revoked", revokedAt: t?.revokedAt ?? n.signedAt };
    case "DID_CHANGE_RENEWAL_STATUS":
      return n.renewal?.autoRenew != null
        ? { autoRenew: n.renewal.autoRenew }
        : n.subtype === "AUTO_RENEW_DISABLED"
          ? { autoRenew: false }
          : n.subtype === "AUTO_RENEW_ENABLED"
            ? { autoRenew: true }
            : null;
    default:
      return null;
  }
}

export type NotificationOutcome = "applied" | "unknown_user" | "ignored" | "duplicate";

/**
 * Handles a verified notification once (by its uuid). An unknown person is recorded and ignored; a failure part way rolls the whole
 * thing back, so Apple's retry is handled afresh.
 */
export async function applyNotification(n: VerifiedNotification, now = new Date(), db: Database = getDb()): Promise<NotificationOutcome> {
  return db.transaction(async (tx) => {
    const [fresh] = await tx
      .insert(appStoreNotifications)
      .values({ notificationUuid: n.uuid, type: n.type, subtype: n.subtype, outcome: "ignored" })
      .onConflictDoNothing()
      .returning({ id: appStoreNotifications.notificationUuid });
    if (!fresh) return "duplicate";
    const finish = async (outcome: NotificationOutcome) => {
      await tx.update(appStoreNotifications).set({ outcome }).where(eq(appStoreNotifications.notificationUuid, n.uuid));
      return outcome;
    };
    const t = n.transaction;
    if (!t || !productAllowed(t.productId)) return "ignored";
    await tx.execute(sql`select set_config('app.apple_otid', ${t.originalTransactionId}, true)`);
    let [row] = await tx.select().from(appStoreSubscriptions).where(eq(appStoreSubscriptions.originalTransactionId, t.originalTransactionId));
    let userId = row?.userId;
    if (!userId && t.appAccountToken) {
      const [u] = await tx.select({ id: users.id }).from(users).where(eq(users.appAccountToken, t.appAccountToken));
      userId = u?.id;
    }
    if (!userId) return finish("unknown_user");
    // an account locked under 13 is never written to (the lock keeps the subscription rows only so the owner can review them)
    const [owner] = await tx.select({ prefs: users.preferences }).from(users).where(eq(users.id, userId));
    if (!owner || owner.prefs?.ageBlockedAt) return finish("ignored");
    await asUser(tx, userId, t.originalTransactionId);
    await tx.execute(sql`select id from users where id = ${userId} for update`);
    [row] = await tx.select().from(appStoreSubscriptions).where(eq(appStoreSubscriptions.originalTransactionId, t.originalTransactionId));
    const next = nextState(n, now);
    if (!next) return finish("ignored");
    if (row?.lastSignedAt && row.lastSignedAt > n.signedAt) return finish("ignored"); // an older message arriving late
    if (row) {
      await tx
        .update(appStoreSubscriptions)
        .set({ ...next, productId: t.productId, environment: t.environment, lastSignedAt: n.signedAt })
        .where(and(eq(appStoreSubscriptions.id, row.id), eq(appStoreSubscriptions.userId, userId)));
    } else {
      const st = next.status ?? statusFromTransaction(t, now);
      await tx.insert(appStoreSubscriptions).values({
        userId,
        originalTransactionId: t.originalTransactionId,
        productId: t.productId,
        environment: t.environment,
        status: st,
        expiresAt: next.expiresAt ?? t.expiresAt,
        graceExpiresAt: next.graceExpiresAt ?? null,
        autoRenew: next.autoRenew ?? true,
        revokedAt: next.revokedAt ?? t.revokedAt,
        lastSignedAt: n.signedAt,
      });
    }
    await recomputeProUntil(tx, userId);
    return finish("applied");
  });
}
