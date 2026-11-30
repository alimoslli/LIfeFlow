import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db/client";
import { hqPulse, pulseLines } from "@/server/services/hq-pulse";
import { makeUser } from "../helpers";

/* Home's three numbers (owner, 2026-11-30): counts from the company's own records, and spend only when it is measured. */

afterAll(closeDb);

describe("HQ's three numbers", () => {
  it("counts people and errors from real records, and never shows a cost that isn't measured", async () => {
    const before = await hqPulse(getDb());
    await makeUser("Pulse Pat");
    const after = await hqPulse(getDb());
    expect(after.people.total).toBe(before.people.total + 1);
    expect(after.people.newThisWeek).toBe(before.people.newThisWeek + 1);
    expect(after.health.newErrorKinds).toBeGreaterThanOrEqual(0);
    // The test settings have no prices, so spend isn't a number at all.
    expect(after.spend).toEqual({ measured: false });
    expect(pulseLines(after).spend).toEqual(["Not yet", "Not measured"]);
  });

  it("says each number in plain words", () => {
    const lines = pulseLines({
      spend: { measured: true, cents: 1234, limitCents: 5000 },
      people: { total: 12, newThisWeek: 3, activeToday: 4, waiting: 2 },
      health: { newErrorKinds: 1, hits: 5 },
    });
    expect(lines).toEqual({
      spend: ["$12.34", "of $50 this month"],
      people: ["12", "3 new this week\n4 here today\n2 waiting"],
      health: ["1 error", "seen 5 times today"],
    });
    const quiet = pulseLines({
      spend: { measured: true, cents: 0, limitCents: 5000 },
      people: { total: 1, newThisWeek: 0, activeToday: 0, waiting: 0 },
      health: { newErrorKinds: 0, hits: 0 },
    });
    expect(quiet).toEqual({ spend: ["$0", "of $50 this month"], people: ["1", "0 here today"], health: ["All good", "No errors today"] });
  });
});
