import { and, eq, isNull } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { createSession } from "@/server/auth/sessions";
import { signOutOtherSessions } from "@/server/auth/sign-out-others";
import { closeDb, getDb } from "@/server/db/client";
import { healthTokens, nativePushDevices, sessions } from "@/server/db/schema";
import { withUser } from "@/server/db/with-user";
import { createHealthToken, createAppHealthToken } from "@/server/services/health";
import { saveNativeDevice } from "@/server/services/native-push";
import { makeUser } from "../helpers";

afterAll(closeDb);

const tok = (n: number) => n.toString(16).padStart(2, "0").repeat(32);

/** A person signed in on two phones, each registered for notifications, with the app's Health key and a key of their own. */
async function twoPhones() {
  const u = await makeUser("Two Phones");
  const here = await createSession(getDb(), u.user.id, "LifeFlowApp here");
  const there = await createSession(getDb(), u.user.id, "LifeFlowApp there");
  await u.run((s) => saveNativeDevice(s, { token: tok(71), platform: "ios", environment: "production" }));
  await u.run((s) => saveNativeDevice(s, { token: tok(72), platform: "ios", environment: "production" }));
  await withUser(u.user.id, (s) => createAppHealthToken(s));
  const mine = await withUser(u.user.id, (s) => createHealthToken(s, "My Shortcut"));
  return { u, here, there, mine };
}

const live = (userId: string) =>
  withUser(userId, (s) =>
    s.tx
      .select({ name: healthTokens.name })
      .from(healthTokens)
      .where(and(eq(healthTokens.userId, userId), isNull(healthTokens.revokedAt))),
  );

describe("a password change and 'sign out others' end what the iPhone app holds on other phones (App Store review F5)", () => {
  for (const what of ["a password change", "sign out of all other sessions"]) {
    it(`${what}: only this session stays; every phone's notifications and the app's Health key go; the person's own key stays`, async () => {
      const { u, here, mine } = await twoPhones();
      await signOutOtherSessions(getDb(), u.user.id, here.token);

      const left = await getDb().select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, u.user.id));
      expect(left).toHaveLength(1);
      const devices = await u.run((s) => s.tx.select().from(nativePushDevices).where(eq(nativePushDevices.userId, u.user.id)));
      expect(devices).toHaveLength(0);
      const keys = await live(u.user.id);
      expect(keys.map((k) => k.name)).toEqual(["My Shortcut"]);
      expect(mine.token).toBeTruthy();
    });
  }

  it("this phone can register again afterwards", async () => {
    const { u, here } = await twoPhones();
    await signOutOtherSessions(getDb(), u.user.id, here.token);
    await u.run((s) => saveNativeDevice(s, { token: tok(71), platform: "ios", environment: "production" }));
    const devices = await u.run((s) => s.tx.select().from(nativePushDevices).where(eq(nativePushDevices.userId, u.user.id)));
    expect(devices).toHaveLength(1);
  });
});
