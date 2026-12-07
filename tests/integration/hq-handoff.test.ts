import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { HandoffError, mintHqHandoff, takeHqHandoff } from "@/server/auth/hq-handoff";
import { createSession } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { withUser } from "@/server/db/with-user";
import { auditEvents, authChallenges, passkeys, users } from "@/server/db/schema";
import { makeUser } from "../helpers";

afterAll(closeDb);
const db = () => getDb();
const idOf = (token: string) => createHash("sha256").update(token).digest("hex");

async function owner() {
  const { user } = await makeUser("Owner");
  await db().update(users).set({ totpEnabledAt: new Date() }).where(eq(users.id, user.id));
  process.env.ADMIN_EMAILS = [process.env.ADMIN_EMAILS, user.email].filter(Boolean).join(",");
  const full = await createSession(db(), user.id, "ua");
  return { user, session: full.token };
}

describe("the HQ handoff", () => {
  it("is single use, and only the hash is stored", async () => {
    const { user, session } = await owner();
    const token = await mintHqHandoff(db(), user.id, session);
    const [row] = await db()
      .select()
      .from(authChallenges)
      .where(eq(authChallenges.id, idOf(token)));
    expect(row).toMatchObject({ purpose: "hq-handoff", userId: user.id });
    expect(await db().select().from(authChallenges).where(eq(authChallenges.id, token))).toHaveLength(0);
    expect(await takeHqHandoff(db(), token)).toEqual({ userId: user.id });
    expect(await takeHqHandoff(db(), token)).toBeNull();
  });
  it("writes an audit row when it is minted, and none when it is refused", async () => {
    const { user, session } = await owner();
    const count = async (id: string) =>
      (await withUser(id, (s) => s.tx.select().from(auditEvents).where(eq(auditEvents.action, "auth.hq_handoff_minted")))).length;
    await mintHqHandoff(db(), user.id, session);
    expect(await count(user.id)).toBe(1);
    const { user: other } = await makeUser("Not owner");
    await expect(mintHqHandoff(db(), other.id, (await createSession(db(), other.id, "ua")).token)).rejects.toBeInstanceOf(HandoffError);
    expect(await count(other.id)).toBe(0);
  });
  it("expires after 60 seconds", async () => {
    const { user, session } = await owner();
    const token = await mintHqHandoff(db(), user.id, session);
    const [row] = await db()
      .select()
      .from(authChallenges)
      .where(eq(authChallenges.id, idOf(token)));
    expect(row.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(60_000);
    await db()
      .update(authChallenges)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(authChallenges.id, row.id));
    expect(await takeHqHandoff(db(), token)).toBeNull();
  });
  it("is refused for someone who isn't the owner", async () => {
    const { user } = await makeUser("Not the owner");
    await db()
      .insert(passkeys)
      .values({ userId: user.id, credentialId: `c-${user.id}`, publicKey: "k", name: "x" });
    const s = await createSession(db(), user.id, "ua");
    await expect(mintHqHandoff(db(), user.id, s.token)).rejects.toBeInstanceOf(HandoffError);
  });
  it("is refused for a session that skipped the second step", async () => {
    const { user } = await owner();
    const skipped = await createSession(db(), user.id, "ua", { secondStepSkipped: true });
    await expect(mintHqHandoff(db(), user.id, skipped.token)).rejects.toBeInstanceOf(HandoffError);
    await expect(mintHqHandoff(db(), user.id, "")).rejects.toBeInstanceOf(HandoffError);
  });
  it("is useless if the owner was suspended meanwhile, or the token is made up", async () => {
    const { user, session } = await owner();
    const token = await mintHqHandoff(db(), user.id, session);
    await db().update(users).set({ suspendedAt: new Date() }).where(eq(users.id, user.id));
    expect(await takeHqHandoff(db(), token)).toBeNull();
    expect(await takeHqHandoff(db(), "nope")).toBeNull();
    expect(await takeHqHandoff(db(), undefined)).toBeNull();
  });
});
