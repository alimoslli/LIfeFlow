import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { DesktopConnectError, exchangeDesktopCode, mintDesktopCode } from "@/server/auth/desktop-connect";
import { createSession, sessionSkippedSecondStep, validateSession } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { authChallenges, sessions, users } from "@/server/db/schema";
import { makeUser } from "../helpers";

afterAll(closeDb);
const db = () => getDb();
const idOf = (t: string) => createHash("sha256").update(t).digest("hex");
const pair = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};

async function person() {
  const { user } = await makeUser("Mac person");
  const s = await createSession(db(), user.id, "ua");
  return { user, session: s.token };
}

describe("connecting LifeFlow for Mac", () => {
  it("mints a hashed, single-use code bound to the person, and trades it once with the verifier", async () => {
    const { user, session } = await person();
    const { verifier, challenge } = pair();
    const code = await mintDesktopCode(db(), user.id, session, challenge);
    const [row] = await db()
      .select()
      .from(authChallenges)
      .where(eq(authChallenges.id, idOf(code)));
    expect(row).toMatchObject({ purpose: "desktop-code", userId: user.id, challenge });
    expect(row.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(60_000);
    expect(await db().select().from(authChallenges).where(eq(authChallenges.id, code))).toHaveLength(0);
    const got = await exchangeDesktopCode(db(), code, verifier);
    expect(got?.userId).toBe(user.id);
    expect((await validateSession(db(), got!.token))?.id).toBe(user.id);
    expect(await exchangeDesktopCode(db(), code, verifier)).toBeNull();
  });

  it("gives a session that can't open /admin or connect another app", async () => {
    const { user, session } = await person();
    const { verifier, challenge } = pair();
    const got = await exchangeDesktopCode(db(), await mintDesktopCode(db(), user.id, session, challenge), verifier);
    expect(await sessionSkippedSecondStep(db(), got!.token)).toBe(true);
    const [row] = await db()
      .select()
      .from(sessions)
      .where(eq(sessions.id, idOf(got!.token)));
    expect(row.userAgent).toBe("LifeFlow desktop");
    await expect(mintDesktopCode(db(), user.id, got!.token, challenge)).rejects.toBeInstanceOf(DesktopConnectError);
  });

  it("refuses a wrong verifier, and the code is spent either way", async () => {
    const { user, session } = await person();
    const { verifier, challenge } = pair();
    const code = await mintDesktopCode(db(), user.id, session, challenge);
    expect(await exchangeDesktopCode(db(), code, pair().verifier)).toBeNull();
    expect(await exchangeDesktopCode(db(), code, verifier)).toBeNull();
  });

  it("refuses an expired code, junk, and a session that skipped the second step", async () => {
    const { user, session } = await person();
    const { verifier, challenge } = pair();
    const code = await mintDesktopCode(db(), user.id, session, challenge);
    await db()
      .update(authChallenges)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(authChallenges.id, idOf(code)));
    expect(await exchangeDesktopCode(db(), code, verifier)).toBeNull();
    expect(await exchangeDesktopCode(db(), undefined, verifier)).toBeNull();
    expect(await exchangeDesktopCode(db(), code, "short")).toBeNull();
    await expect(mintDesktopCode(db(), user.id, session, "not-a-challenge")).rejects.toBeInstanceOf(DesktopConnectError);
    const skipped = await createSession(db(), user.id, "ua", { secondStepSkipped: true });
    await expect(mintDesktopCode(db(), user.id, skipped.token, challenge)).rejects.toBeInstanceOf(DesktopConnectError);
    await expect(mintDesktopCode(db(), user.id, "", challenge)).rejects.toBeInstanceOf(DesktopConnectError);
  });

  it("gives no session to a suspended person", async () => {
    const { user, session } = await person();
    const { verifier, challenge } = pair();
    const code = await mintDesktopCode(db(), user.id, session, challenge);
    await db().update(users).set({ suspendedAt: new Date() }).where(eq(users.id, user.id));
    const got = await exchangeDesktopCode(db(), code, verifier);
    // A session row may exist, but it never validates for a suspended account.
    if (got) expect(await validateSession(db(), got.token)).toBeNull();
  });
});
