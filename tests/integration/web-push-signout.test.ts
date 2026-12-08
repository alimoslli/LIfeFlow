import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { adminFor } from "@/server/auth/admin";
import { resetPassword } from "@/server/auth/password-reset";
import { createSession, hashSessionToken } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { passwordResets, pushSubscriptions, users } from "@/server/db/schema";
import { signOutOtherSessions } from "@/server/services/accounts";
import { setSuspended, signOutEverywhere } from "@/server/services/admin";
import { saveSubscription } from "@/server/services/push";
import { makeUser } from "../helpers";

afterAll(closeDb);

const KEYS = { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry", auth: "tBHItJI5svbpez7KI4CCXg" };

/** A person with web push on two browsers. */
async function twoBrowsers() {
  const u = await makeUser("Two Browsers");
  for (const n of [1, 2]) await u.run((s) => saveSubscription(s, { endpoint: `https://push.example.com/${u.user.id}/${n}`, keys: KEYS }));
  const subs = () => u.run((s) => s.tx.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, u.user.id)));
  expect(await subs()).toHaveLength(2);
  return { u, subs };
}

describe("a browser that was signed out stops getting web push (App Store review follow-up)", () => {
  it("a password reset ends every browser's", async () => {
    const { u, subs } = await twoBrowsers();
    const token = randomBytes(32).toString("base64url");
    await getDb()
      .insert(passwordResets)
      .values({ id: createHash("sha256").update(token).digest("hex"), userId: u.user.id, expiresAt: new Date(Date.now() + 60_000) });
    await resetPassword(getDb(), token, "a fresh long passphrase after reset 52");
    expect(await subs()).toHaveLength(0);
  });

  it("a password change or 'sign out others' ends them; this browser saves its own again (resaveThisBrowser), so it can come back", async () => {
    const { u, subs } = await twoBrowsers();
    const here = await createSession(getDb(), u.user.id, "this browser");
    await signOutOtherSessions(getDb(), u.user.id, hashSessionToken(here.token));
    expect(await subs()).toHaveLength(0);
    await u.run((s) => saveSubscription(s, { endpoint: `https://push.example.com/${u.user.id}/1`, keys: KEYS }));
    expect(await subs()).toHaveLength(1);
  });

  it("the owner's sign out everywhere and a suspension end every browser's", async () => {
    const owner = await makeUser("Owner");
    process.env.ADMIN_EMAILS = [process.env.ADMIN_EMAILS, owner.user.email].filter(Boolean).join(",");
    await getDb().update(users).set({ totpEnabledAt: new Date() }).where(eq(users.id, owner.user.id));
    const admin = (await adminFor(getDb(), owner.user.id))!;
    const a = await twoBrowsers();
    await signOutEverywhere(getDb(), admin, a.u.user.id);
    expect(await a.subs()).toHaveLength(0);
    const b = await twoBrowsers();
    await setSuspended(getDb(), admin, b.u.user.id, true);
    expect(await b.subs()).toHaveLength(0);
  });
});
