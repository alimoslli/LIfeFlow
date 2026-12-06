import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "@/server/db/client";
import { withUser } from "@/server/db/with-user";
import { healthSamples, healthTokens } from "@/server/db/schema";
import { createAppHealthToken, createHealthToken, ingestHealth } from "@/server/services/health";
import { deleteAccount } from "@/server/services/accounts";
import { saveBirthday } from "@/server/services/onboarding";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);
beforeAll(() => {
  process.env.PLAID_CLIENT_ID = "cid";
  process.env.PLAID_SECRET = "sec";
  process.env.PLAID_ENV = "sandbox";
});

const PASSWORD = "correct horse battery";
const noOutside = (async () => Response.json({ ok: true })) as typeof fetch;

/** A person with Apple Health data and both kinds of key, made through the real services. */
async function withHealth(name: string) {
  const u = await makeUser(name);
  await u.run(async (s) => {
    await createAppHealthToken(s);
    await createHealthToken(s, "My shortcut");
    await ingestHealth(
      s,
      {
        days: [
          { date: "2026-12-01", metrics: { steps: 8000, sleep_hours: 7 } },
          { date: "2026-12-02", metrics: { steps: 4000 } },
        ],
      },
      TZ,
    );
  });
  return u;
}
const samplesOf = async (id: string) => (await withUser(id, (s) => s.tx.select().from(healthSamples))).length;
const keysOf = async (id: string) => (await getDb().select().from(healthTokens).where(eq(healthTokens.userId, id))).length;

describe("Apple Health data and keys leave with the person", () => {
  it("the setup really wrote rows and keys", async () => {
    const a = await withHealth("Seen Rows");
    expect(await samplesOf(a.user.id)).toBeGreaterThanOrEqual(2);
    expect(await keysOf(a.user.id)).toBe(2);
  });

  it("deleting an account removes its health rows and keys, and leaves another person's alone", async () => {
    const a = await withHealth("Delete Health");
    const b = await withHealth("Keep Health");
    const keptSamples = await samplesOf(b.user.id);
    await deleteAccount(getDb(), a.user.id, PASSWORD, { fetch: noOutside });
    expect(await samplesOf(a.user.id)).toBe(0);
    expect(await keysOf(a.user.id)).toBe(0);
    expect(await samplesOf(b.user.id)).toBe(keptSamples);
    expect(keptSamples).toBeGreaterThan(0);
    expect(await keysOf(b.user.id)).toBe(2);
  });

  it("the under-13 lock removes its health rows and keys, and leaves another person's alone", async () => {
    const a = await withHealth("Locked Health");
    const b = await withHealth("Other Health");
    const keptSamples = await samplesOf(b.user.id);
    expect(await a.run((s) => saveBirthday(s, "UTC", `${new Date().getFullYear() - 9}-03-03`, { confirmed: true }))).toEqual({ blocked: true });
    expect(await samplesOf(a.user.id)).toBe(0);
    expect(await keysOf(a.user.id)).toBe(0);
    expect(await samplesOf(b.user.id)).toBe(keptSamples);
    expect(await keysOf(b.user.id)).toBe(2);
  });
});
