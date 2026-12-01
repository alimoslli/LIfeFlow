import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { firstRunStats, noteFirstRun } from "@/server/services/first-run-timing";
import { makeUser } from "../helpers";

afterAll(closeDb);

const at = (iso: string) => new Date(iso);
const prefsOf = async (id: string) => (await getDb().select({ p: users.preferences }).from(users).where(eq(users.id, id)))[0].p;

describe("timing the first run (numbers only)", () => {
  it("keeps the first start and the first proof, and the latest step", async () => {
    const { user, run } = await makeUser("Timing One");
    await run((s) => noteFirstRun(s, "meet", at("2026-12-01T10:00:00Z")));
    await run((s) => noteFirstRun(s, "connect", at("2026-12-01T10:00:20Z")));
    await run((s) => noteFirstRun(s, "proof", at("2026-12-01T10:01:10Z")));
    await run((s) => noteFirstRun(s, "proof", at("2026-12-01T10:05:00Z"))); // a second proof never moves the first
    await run((s) => noteFirstRun(s, "curious", at("2026-12-01T10:01:30Z")));
    const p = await prefsOf(user.id);
    expect(p.firstRun).toEqual({ startedAt: "2026-12-01T10:00:00.000Z", proofAt: "2026-12-01T10:01:10.000Z", step: "curious" });
    // nothing else about the account was touched
    expect(p.aiConsentAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("ignores anything that is not a step name, so nothing a person typed can land here", async () => {
    const { user, run } = await makeUser("Timing Two");
    await run((s) => noteFirstRun(s, "my secret story"));
    await run((s) => noteFirstRun(s, "proof; drop table users"));
    expect((await prefsOf(user.id)).firstRun).toBeUndefined();
  });

  it("reads as seconds to the proof, the share within 90, and where people stop", async () => {
    const a = await makeUser("Timing A");
    const b = await makeUser("Timing B");
    const c = await makeUser("Timing C");
    const old = new Date(Date.now() - 3 * 3_600_000);
    // A: proof after 40 s. B: proof after 200 s. C: stuck at the questions for hours.
    await a.run((s) => noteFirstRun(s, "meet", old));
    await a.run((s) => noteFirstRun(s, "proof", new Date(old.getTime() + 40_000)));
    await b.run((s) => noteFirstRun(s, "meet", old));
    await b.run((s) => noteFirstRun(s, "proof", new Date(old.getTime() + 200_000)));
    await c.run((s) => noteFirstRun(s, "ask", old));
    for (const u of [a, b, c])
      await getDb()
        .update(users)
        .set({ preferences: { ...(await prefsOf(u.user.id)), onboarding: "pending" } })
        .where(eq(users.id, u.user.id));
    const stats = await firstRunStats(getDb());
    expect(stats.started).toBeGreaterThanOrEqual(3);
    expect(stats.proofs).toBeGreaterThanOrEqual(2);
    expect(stats.medianSecs).not.toBeNull();
    expect(stats.within90).not.toBeNull();
    expect(stats.stoppedAt.find((s) => s.step === "ask")?.n).toBeGreaterThanOrEqual(1);
    // numbers and step names only: no emails, names or words
    expect(JSON.stringify(stats)).not.toMatch(/@|Timing/);
  });
});
