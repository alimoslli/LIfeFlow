import { readFileSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { isRememberedDevice, rememberDevice } from "@/server/auth/remembered-devices";
import { createSession, hashSessionToken, validateSession } from "@/server/auth/sessions";
import { signOutOtherSessions } from "@/server/services/accounts";
import { closeDb, getDb } from "@/server/db/client";
import { healthTokens, nativePushDevices } from "@/server/db/schema";
import { withUser } from "@/server/db/with-user";
import { APP_HEALTH_KEY_NAME, createAppHealthToken, createHealthToken, resolveHealthToken } from "@/server/services/health";
import { saveNativeDevice } from "@/server/services/native-push";
import { makeUser } from "../helpers";

afterAll(closeDb);

const tok = (n: number) => n.toString(16).padStart(2, "0").repeat(32);

/** A person signed in on two phones, each registered for notifications and remembered, with the app's Health key and a key of their own. */
async function twoPhones() {
  const u = await makeUser("Two Phones");
  const here = await createSession(getDb(), u.user.id, "Skylings here");
  const there = await createSession(getDb(), u.user.id, "Skylings there");
  const { value: device } = await rememberDevice(getDb(), u.user.id, "Skylings there");
  await u.run((s) => saveNativeDevice(s, { token: tok(71), platform: "ios", environment: "production" }));
  await u.run((s) => saveNativeDevice(s, { token: tok(72), platform: "ios", environment: "production" }));
  const app = await withUser(u.user.id, (s) => createAppHealthToken(s));
  const mine = await withUser(u.user.id, (s) => createHealthToken(s, "My Shortcut"));
  return { u, here, there, device, app, mine };
}

describe("a password change and 'sign out others' end what the iPhone app holds on other phones (App Store review F5)", () => {
  it("only this session stays; remembered phones, every phone's notifications and the app's Health key go; the person's own key stays", async () => {
    const { u, here, there, device, app, mine } = await twoPhones();
    expect(await isRememberedDevice(getDb(), u.user.id, device)).toBe(true);
    await signOutOtherSessions(getDb(), u.user.id, hashSessionToken(here.token));

    expect(await validateSession(getDb(), here.token)).not.toBeNull();
    expect(await validateSession(getDb(), there.token)).toBeNull();
    expect(await isRememberedDevice(getDb(), u.user.id, device)).toBe(false);
    const devices = await u.run((s) => s.tx.select().from(nativePushDevices).where(eq(nativePushDevices.userId, u.user.id)));
    expect(devices).toHaveLength(0);
    expect(await resolveHealthToken(getDb(), app.token)).toBeNull();
    expect(await resolveHealthToken(getDb(), mine.token)).not.toBeNull();
    const [appRow] = await withUser(u.user.id, (s) =>
      s.tx
        .select({ revokedAt: healthTokens.revokedAt })
        .from(healthTokens)
        .where(and(eq(healthTokens.userId, u.user.id), eq(healthTokens.name, APP_HEALTH_KEY_NAME))),
    );
    expect(appRow.revokedAt).not.toBeNull();
  });

  it("this phone can register again afterwards", async () => {
    const { u, here } = await twoPhones();
    await signOutOtherSessions(getDb(), u.user.id, hashSessionToken(here.token));
    await u.run((s) => saveNativeDevice(s, { token: tok(71), platform: "ios", environment: "production" }));
    const devices = await u.run((s) => s.tx.select().from(nativePushDevices).where(eq(nativePushDevices.userId, u.user.id)));
    expect(devices).toHaveLength(1);
  });

  it("both Settings actions use it and tell this phone to register again (phonesReset)", () => {
    const src = readFileSync("src/app/(app)/settings/actions.ts", "utf8");
    for (const name of ["changePasswordAction", "signOutOthersAction"]) {
      const body = src.slice(src.indexOf(`export async function ${name}`)).split(/\nexport /)[0];
      expect(body, name).toContain("signOutOtherSessions(");
      expect(body, name).toContain("phonesReset: true");
    }
  });
});
