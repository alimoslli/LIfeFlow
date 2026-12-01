import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@/server/db/client";
import { aiBudgets, errorReports, hqDuetNotes, hqGoal } from "@/server/db/schema";
import { addDuetNote, clearGoal, currentGoal, finishDuetNote, hqBusiness, listDuetNotes, setGoal, weatherOf } from "@/server/services/hq-home";
import { companyKey, companyMonth } from "@/server/services/ai-limits";
import { makeUser } from "../helpers";

/* HQ's new Home reads real records only (owner, 2026-12-01): counts, this week's goal and Duet's notes. */

afterAll(closeDb);
const NOW = new Date();
const TZ = "America/New_York";

beforeEach(async () => {
  const db = getDb();
  await db.delete(hqDuetNotes);
  await db.delete(hqGoal);
  await db.delete(errorReports);
});

describe("hqBusiness", () => {
  it("counts the waitlist and its seven days from the people really there, never a made-up bar", async () => {
    const db = getDb();
    const before = await hqBusiness(db, NOW, TZ);
    await makeUser("Home Hal");
    await makeUser("Home Hope");
    const after = await hqBusiness(db, NOW, TZ);
    expect(after.waitlist.days).toHaveLength(7);
    expect(after.waitlist.today).toBe(before.waitlist.today + 2);
    expect(after.waitlist.days[6]).toBe(before.waitlist.days[6] + 2);
    expect(after.waitlist.joined24h).toBe(before.waitlist.joined24h + 2);
  });

  it("says how many people used the app from their sessions, and how long ago the last error was", async () => {
    const db = getDb();
    const { user } = await makeUser("Home Seen");
    await db.execute(
      sql`insert into sessions (id, user_id, expires_at, last_seen_at) values (${`hq-home-${user.id}`}, ${user.id}, now() + interval '1 day', now())`,
    );
    const b = await hqBusiness(db, NOW, TZ);
    expect(b.using.today).toBeGreaterThanOrEqual(1);
    expect(b.using.week).toBeGreaterThanOrEqual(b.using.today);
    expect(b.health.lastErrorAt).toBeNull();
    await db.insert(errorReports).values({ fingerprint: "hq-home-1", source: "server", route: "/x", message: "boom", count: 25 });
    const e = await hqBusiness(db, NOW, TZ);
    expect(e.health).toMatchObject({ kindsToday: 1, hits24h: 25, recentHits: 25 });
    expect(e.health.lastErrorAt).not.toBeNull();
    // 25 hits on a problem first seen this hour is a storm; with none it is clear.
    expect(weatherOf(e, null, NOW).weather).toBe("storm");
    expect(weatherOf(b, null, NOW).weather).toBe("clear");
  });

  it("AI spend is never a number when prices aren't set, and a full company counter is a storm", async () => {
    const db = getDb();
    const b = await hqBusiness(db, NOW, TZ);
    expect(b.ai.measured).toBe(false);
    const key = companyKey(companyMonth(NOW), "micros");
    await db
      .insert(aiBudgets)
      .values({ key, used: 99_999_999_999, held: 0 })
      .onConflictDoUpdate({ target: aiBudgets.key, set: { used: 99_999_999_999 } });
    try {
      const full = await hqBusiness(db, NOW, TZ);
      expect(full.ai.paused).toBe(true);
      expect(weatherOf(full, null, NOW).weather).toBe("storm");
    } finally {
      await db.delete(aiBudgets).where(sql`${aiBudgets.key} = ${key}`);
    }
  });
});

describe("this week's goal", () => {
  it("is hidden until set, then read back, then cleared", async () => {
    const db = getDb();
    expect(await currentGoal(db)).toBeNull();
    await setGoal(db, { title: "10 students using it every day", target: 10, done: 4, nextStep: "Invites go out Thursday" });
    expect(await currentGoal(db)).toEqual({ title: "10 students using it every day", target: 10, done: 4, nextStep: "Invites go out Thursday" });
    await setGoal(db, { title: "Ship the waitlist page", target: 5, done: 5 });
    expect(await currentGoal(db)).toEqual({ title: "Ship the waitlist page", target: 5, done: 5, nextStep: null });
    await clearGoal(db);
    expect(await currentGoal(db)).toBeNull();
  });
  it("refuses numbers that aren't whole or a target of zero", async () => {
    const db = getDb();
    await expect(setGoal(db, { title: "x", target: 0, done: 0 })).rejects.toThrow(/at least 1/);
    await expect(setGoal(db, { title: "x", target: 3.5, done: 0 })).rejects.toThrow(/whole number/);
    await expect(setGoal(db, { title: "", target: 3, done: 0 })).rejects.toThrow(/words/);
  });
});

describe("Duet's notes", () => {
  it("are hidden until there are some, newest first, and a note done becomes built", async () => {
    const db = getDb();
    expect(await listDuetNotes(db)).toEqual([]);
    const a = await addDuetNote(db, { said: "Show today's waitlist sign-ups on Home.", source: "ali", status: "passed" });
    await addDuetNote(db, { said: "Reminder: the CFO's question about AI prices.", source: "duet", status: "waiting" });
    const notes = await listDuetNotes(db);
    expect(notes.map((n) => n.status)).toEqual(["waiting", "passed"]);
    await finishDuetNote(db, a.id);
    expect((await listDuetNotes(db)).find((n) => n.id === a.id)?.status).toBe("built");
  });
  it("refuses a bad source, a bad status and an unknown id", async () => {
    const db = getDb();
    await expect(addDuetNote(db, { said: "x", source: "bob", status: "passed" })).rejects.toThrow(/ali or duet/);
    await expect(addDuetNote(db, { said: "x", source: "ali", status: "nope" })).rejects.toThrow(/passed, built or waiting/);
    await expect(finishDuetNote(db, "00000000-0000-4000-8000-000000000000")).rejects.toThrow(/No note/);
  });
});
