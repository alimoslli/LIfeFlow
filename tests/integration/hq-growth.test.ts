import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { POST as reportPOST } from "@/app/api/hq/report/route";
import { closeDb, getDb } from "@/server/db/client";
import { hqGrowth, hqKeys, hqMissions, rateLimitBuckets, users } from "@/server/db/schema";
import { createHqKey } from "@/server/services/hq";
import { growthAiCheck, growthJourney, growthMoves, readStore, recordAiCheck, recordReading, recordStoreItem, seedGrowth } from "@/server/services/hq-growth";
import { JOURNEY_STEPS, MOVES, STORE_SEED } from "@/server/hq/growth";
import { makeUser } from "../helpers";

/* The Growth page reads real records only: our own counts, numbers an agent posted with their period, or "Not connected yet". */

afterAll(closeDb);
const db = () => getDb();
const NOW = new Date();

beforeEach(async () => {
  await db().delete(hqGrowth);
  await db().delete(hqMissions).where(like(hqMissions.detail, "Getting found, move %"));
  await db().delete(rateLimitBuckets);
});

const step = async (name: (typeof JOURNEY_STEPS)[number]) => (await growthJourney(db(), NOW)).steps.find((s) => s.step === name)!;

describe("the journey", () => {
  it("has the seven steps in order", async () => {
    expect((await growthJourney(db(), NOW)).steps.map((s) => s.step)).toEqual([...JOURNEY_STEPS]);
    expect(JOURNEY_STEPS).toHaveLength(7);
  });

  it("says Not connected yet with the one thing that connects it, never 0, for what lives outside our database", async () => {
    for (const s of ["found", "visits", "pageviews", "downloads"] as const) {
      const r = await step(s);
      expect(r.value, s).toBeNull();
      expect(r.connect, s).toMatch(/\S/);
    }
    expect((await step("found")).connect).toMatch(/Search Console/);
    expect((await step("visits")).connect).toMatch(/visit counting/i);
    expect((await step("pageviews")).connect).toMatch(/App Store Connect/);
  });

  it("counts sign-ups, the waitlist, let in and set up from our own records", async () => {
    const before = await growthJourney(db(), NOW);
    const { user } = await makeUser("Growth Gus");
    await makeUser("Growth Gia");
    await db()
      .update(users)
      .set({ preferences: { ...user.preferences, onboarding: "done" } })
      .where(eq(users.id, user.id));
    const after = await growthJourney(db(), NOW);
    const b = (n: string) => before.steps.find((s) => s.step === n)!;
    const a = (n: string) => after.steps.find((s) => s.step === n)!;
    expect(a("signups").value).toBe(b("signups").value! + 2);
    expect(a("signups").period).toBe("all time");
    expect(a("signups").detail.join(" ")).toMatch(/on the waitlist, \d+ let in/);
    expect(a("setup").value).toBe((b("setup").value ?? 0) + 1);
  });

  it("counts people who came back from their sessions, and says nobody is old enough yet instead of 0", async () => {
    const { user } = await makeUser("Growth Back");
    // signed up 8 days ago, seen again 3 days ago: back after day 1, not yet after day 7 (3 days ago is only 5 days after sign-up)
    await db().execute(`update users set created_at = now() - interval '8 days' where id = '${user.id}'` as never);
    await db().execute(
      `insert into sessions (id, user_id, expires_at, last_seen_at) values ('growth-${user.id}', '${user.id}', now() + interval '1 day', now() - interval '3 days')` as never,
    );
    const r = await step("cameback");
    expect(r.value).not.toBeNull();
    expect(r.value).toBeGreaterThanOrEqual(1);
    expect(r.detail.join(" ")).toMatch(/Day 7: \d+ of \d+ came back after a week/);
    expect(r.waiting).toBeNull();
  });
});

describe("numbers read from outside", () => {
  it("shows a posted number with its period and when it was read", async () => {
    await recordReading(db(), { step: "found", value: 1234, period: "last 28 days", what: "search clicks", asOf: "2026-12-07" }, NOW);
    const r = await step("found");
    expect(r).toMatchObject({ value: 1234, what: "search clicks", period: "last 28 days", connect: null });
    expect(r.detail.join(" ")).toContain("2026-12-07");
    // a real zero is a reading too; only the missing one is "Not connected yet"
    await recordReading(db(), { step: "downloads", value: 0, period: "this week", asOf: "2026-12-07" }, NOW);
    expect((await step("downloads")).value).toBe(0);
    expect((await step("pageviews")).value).toBeNull();
  });

  it("refuses a bad step, a negative or fractional number, a missing period and a date in the future", async () => {
    const ok = { step: "visits", value: 5, period: "this week", asOf: "2026-12-07" };
    for (const bad of [{ step: "signups" }, { value: -1 }, { value: 1.5 }, { period: "" }, { asOf: "tomorrow" }, { asOf: "2030-01-01" }]) {
      await expect(recordReading(db(), { ...ok, ...bad }, NOW), JSON.stringify(bad)).rejects.toThrow();
    }
    expect((await db().select().from(hqGrowth)).length).toBe(0);
  });
});

describe("the ten moves", () => {
  it("are added once, whatever the number of runs, and 1 and 4 are marked under way as PLAN says", async () => {
    const first = await seedGrowth(db());
    expect(first).toMatchObject({ addedMoves: 10, addedStore: true });
    const again = await seedGrowth(db());
    expect(again).toMatchObject({ addedMoves: 0, addedStore: false });
    const rows = await db().select().from(hqMissions).where(like(hqMissions.detail, "Getting found, move %"));
    expect(rows).toHaveLength(10);
    const moves = await growthMoves(db());
    expect(moves.map((m) => m.n)).toEqual(MOVES.map((m) => m.n));
    expect(moves.filter((m) => m.status === "doing").map((m) => m.n)).toEqual([1, 4]);
    expect(moves.filter((m) => m.status === "todo")).toHaveLength(8);
    expect(moves[0].plan).toMatch(/stage 1/i);
  });

  it("a finished or stopped move is not added again, and a status change shows as the mission's real status", async () => {
    await seedGrowth(db());
    const [m2] = await db().select().from(hqMissions).where(like(hqMissions.detail, "Getting found, move 2 of 10.%"));
    await db().update(hqMissions).set({ status: "dropped" }).where(eq(hqMissions.id, m2.id));
    expect((await seedGrowth(db())).addedMoves).toBe(0);
    expect((await growthMoves(db())).find((m) => m.n === 2)!.statusLabel).toBe("Stopped");
  });

  it("before the seed runs, every move says Not added yet", async () => {
    const moves = await growthMoves(db());
    expect(moves).toHaveLength(10);
    expect(moves.every((m) => m.status === null && m.statusLabel === "Not added yet")).toBe(true);
  });
});

describe("the store", () => {
  it("starts from today's truth in the store notes, and the App Store lead changes one part at a time", async () => {
    expect((await readStore(db())).recorded).toBe(false);
    await seedGrowth(db());
    const s = await readStore(db());
    expect(s.recorded).toBe(true);
    expect(s.store.name.state).toBe("waiting_owner");
    expect(s.store.testflight.state).toBe("in_progress");
    await recordStoreItem(db(), { item: "name", state: "done", value: "Skylings: Student Planner" }, NOW);
    const after = (await readStore(db())).store;
    expect(after.name).toMatchObject({ state: "done", value: "Skylings: Student Planner" });
    expect(after.name.note).toBe(STORE_SEED.name.note);
    expect(after.subtitle).toEqual(s.store.subtitle);
  });

  it("refuses an unknown part or state, an empty update, and cleans control characters", async () => {
    for (const bad of [{ item: "price", state: "done" }, { item: "name", state: "great" }, { item: "name" }, { item: "name", note: "" }, null]) {
      await expect(recordStoreItem(db(), bad), JSON.stringify(bad)).rejects.toThrow();
    }
    const e = await recordStoreItem(db(), { item: "review", note: "Sub​mitted   today" }, NOW);
    expect(e.note).toBe("Submitted today");
  });
});

describe("what AI tools say about us", () => {
  it("says no check has run, and when the first is due, until one is recorded", async () => {
    const c = await growthAiCheck(db());
    expect(c.ran).toBe(false);
    if (!c.ran) expect(c.due).toMatch(/after launch/);
  });

  it("shows the last run and the next due date a month later", async () => {
    await recordAiCheck(
      db(),
      {
        ranOn: "2026-12-03",
        prompts: 15,
        tools: [
          { tool: "chatgpt", named: 2, correct: 2 },
          { tool: "claude", named: 0 },
        ],
        note: "By hand.",
      },
      NOW,
    );
    const c = await growthAiCheck(db());
    expect(c.ran).toBe(true);
    if (c.ran) {
      expect(c.check.tools).toEqual([
        { tool: "chatgpt", named: 2, correct: 2 },
        { tool: "claude", named: 0, correct: null },
      ]);
      expect(c.nextDue).toBe("2027-01-03");
    }
    expect((await step("found")).detail.join(" ")).toMatch(/named in 2 of 30 answers/);
  });

  it("refuses more named than prompts, a repeated tool and an unknown tool", async () => {
    const base = { ranOn: "2026-12-01", prompts: 15 };
    for (const tools of [
      [{ tool: "chatgpt", named: 16 }],
      [
        { tool: "chatgpt", named: 1 },
        { tool: "chatgpt", named: 1 },
      ],
      [{ tool: "bing", named: 1 }],
      [{ tool: "claude", named: 1, correct: 2 }],
      [],
    ]) {
      await expect(recordAiCheck(db(), { ...base, tools }, NOW), JSON.stringify(tools)).rejects.toThrow();
    }
  });
});

describe("the report door", () => {
  const post = (body: unknown, key?: string) =>
    reportPOST(
      new Request("https://lifeflow.test/api/hq/report", {
        method: "POST",
        headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
        body: JSON.stringify(body),
      }),
    );

  it("needs an lfq_ key, takes the three kinds, and refuses bad input with a 400", async () => {
    const { user } = await makeUser("Growth Admin");
    await db().delete(hqKeys);
    const { token } = await createHqKey(db(), { id: user.id, email: user.email }, "App Store lead");
    expect((await post({ type: "growth", kind: "store", item: "name", state: "done" })).status).toBe(401);
    expect((await post({ type: "growth", kind: "store", item: "name", state: "done" }, "lfq_wrong")).status).toBe(401);
    expect((await post({ type: "growth", kind: "store", item: "review", state: "in_progress", note: "Submitted for review." }, token)).status).toBe(200);
    expect((await readStore(db())).store.review).toMatchObject({ state: "in_progress", note: "Submitted for review." });
    expect((await post({ type: "growth", kind: "reading", step: "pageviews", value: 40, period: "last 7 days", asOf: "2026-12-07" }, token)).status).toBe(200);
    expect((await step("pageviews")).value).toBe(40);
    expect((await post({ type: "growth", kind: "ai_check", ranOn: "2026-12-07", prompts: 15, tools: [{ tool: "gemini", named: 1 }] }, token)).status).toBe(200);
    expect((await growthAiCheck(db())).ran).toBe(true);
    for (const bad of [
      { kind: "nope" },
      { kind: "store", item: "price" },
      { kind: "reading", step: "found", value: -2, period: "x", asOf: "2026-12-07" },
      { kind: "ai_check" },
    ]) {
      expect((await post({ type: "growth", ...bad }, token)).status, JSON.stringify(bad)).toBe(400);
    }
  });
});
