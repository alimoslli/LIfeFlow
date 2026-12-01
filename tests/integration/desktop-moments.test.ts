import { afterAll, describe, expect, it } from "vitest";
import { closeDb } from "@/server/db/client";
import { momentsSince } from "@/server/services/desktop-moments";
import { awardStar, awardSun } from "@/server/services/sky-home";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

describe("what LifeFlow for Mac celebrates", () => {
  it("is only what the app earned: a star is small, a sun is big and says what it was for", async () => {
    const { run } = await makeUser("Moments");
    const t0 = new Date();
    await run(async (s) => {
      await awardStar(s, "task:11111111-1111-4111-8111-111111111111", TZ, t0);
      await awardSun(s, "milestone:22222222-2222-4222-8222-222222222222", TZ, t0);
    });
    const got = await run((s) => momentsSince(s, new Date(t0.getTime() - 1000), { money: true }));
    expect(got.moments.map((m) => [m.kind, m.size, m.label])).toEqual([
      ["star", "small", undefined],
      ["sun", "big", "Milestone!"],
    ]);
  });

  it("is empty when nothing happened, and never shows another person's", async () => {
    const a = await makeUser("A");
    const b = await makeUser("B");
    await a.run((s) => awardStar(s, "task:33333333-3333-4333-8333-333333333333", TZ, new Date()));
    const mine = await b.run((s) => momentsSince(s, new Date(Date.now() - 60_000), { money: true }));
    expect(mine.moments).toEqual([]);
    const later = await a.run((s) => momentsSince(s, new Date(Date.now() + 60_000), { money: true }));
    expect(later.moments).toEqual([]);
  });

  it("leaves a money goal's sun out while the Money lock is closed", async () => {
    const { run } = await makeUser("Locked");
    const t0 = new Date();
    await run((s) => awardSun(s, "money-goal:44444444-4444-4444-8444-444444444444", TZ, t0));
    const since = new Date(t0.getTime() - 1000);
    expect((await run((s) => momentsSince(s, since, { money: false }))).moments).toEqual([]);
    expect((await run((s) => momentsSince(s, since, { money: true }))).moments).toHaveLength(1);
  });
});
