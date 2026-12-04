import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { closeDb } from "@/server/db/client";
import { budgets, jarvisMessages } from "@/server/db/schema";
import type { UserScope } from "@/server/db/with-user";
import type { SessionUser } from "@/server/auth/sessions";
import { createManualAccount } from "@/server/services/finance/accounts";
import { getCategoryByName } from "@/server/services/finance/categories";
import { budgetStatus, createRecurring, effectiveBudgets, removeBudget, setBudget, setMonthLimit } from "@/server/services/finance/planning";
import { createTransaction } from "@/server/services/finance/transactions";
import { DETECTORS } from "@/server/services/proactive/detectors";
import { performAction, respondToMessage } from "@/server/services/proactive/respond";
import { pushImportant, saveMessage } from "@/server/services/proactive/engine";
import { makeToolContext } from "@/server/jarvis/agent";
import { executeToolCall } from "@/server/jarvis/executor";
import { composeMessage, LOCKED_MONEY_PUSH, pushText } from "@/lib/jarvis-voice";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

// Budgets through the skyling (owner's yes, 2026-12-04; docs/backlog/2026-12-04-skyling-budgets.md).
const cat = async (s: UserScope, name: string) => (await getCategoryByName(s, name))!;
const limits = async (run: <T>(fn: (s: UserScope) => Promise<T>) => Promise<T>, month: string) =>
  Object.fromEntries((await run((s) => budgetStatus(s, month))).map((b) => [b.categoryName, b.limitCents]));

async function spend(s: UserScope, categoryId: string, date: string, cents: number, what = "Shop") {
  const acct = await createManualAccount(s, { name: `Checking ${date}${cents}`, type: "depository", subtype: "checking", currentBalanceCents: 100_000 });
  await createTransaction(s, { accountId: acct.id, date, description: what, merchantName: what, amountCents: -cents, categoryId });
}

describe("a limit holds every month until it's changed or removed", () => {
  it("carries into later months, ends from the month it's removed, and keeps earlier months as they were", async () => {
    const { run } = await makeUser("Carry Over");
    await run(async (s) => {
      const food = await cat(s, "Groceries");
      const first = await setBudget(s, { month: "2026-10-12", categoryId: food.id, limitCents: 30_000 });
      expect(first.previousCents).toBeNull();
      const second = await setBudget(s, { month: "2026-11-03", categoryId: food.id, limitCents: 25_000 });
      expect(second.previousCents).toBe(30_000);
    });
    expect(await limits(run, "2026-10-01")).toEqual({ Groceries: 30_000 });
    expect(await limits(run, "2026-11-01")).toEqual({ Groceries: 25_000 });
    expect(await limits(run, "2027-02-01")).toEqual({ Groceries: 25_000 });

    const was = await run(async (s) => removeBudget(s, { month: "2027-01-15", categoryId: (await cat(s, "Groceries")).id }));
    expect(was).toEqual({ limitCents: 25_000, carryCents: 25_000 });
    expect(await limits(run, "2027-01-01")).toEqual({});
    expect(await limits(run, "2027-05-01")).toEqual({});
    expect(await limits(run, "2026-12-01")).toEqual({ Groceries: 25_000 });
    // nothing to remove
    expect(await run(async (s) => removeBudget(s, { month: "2027-02-01", categoryId: (await cat(s, "Groceries")).id }))).toBeNull();
  });

  it("a move between limits is this month only; the next month carries the standing limits", async () => {
    const { run } = await makeUser("Month Only");
    await run(async (s) => {
      await setBudget(s, { month: "2026-10-01", categoryId: (await cat(s, "Groceries")).id, limitCents: 30_000 });
      await setBudget(s, { month: "2026-10-01", categoryId: (await cat(s, "Shopping")).id, limitCents: 20_000 });
    });
    const r = await run((s) =>
      performAction(s, TZ, { type: "shift_budget", label: "Move", fromCategoryId: "", toCategoryId: "", cents: 0, month: "" } as never, "2026-12-10").catch(
        () => null,
      ),
    );
    expect(r).toBeNull(); // a move that names no real limits does nothing
    const [groc, shop] = await run(async (s) => [(await cat(s, "Groceries")).id, (await cat(s, "Shopping")).id]);
    const moved = await run((s) =>
      performAction(
        s,
        TZ,
        { type: "shift_budget", label: "Move $40", fromCategoryId: shop, toCategoryId: groc, cents: 4000, month: "2026-12-01" },
        "2026-12-10",
      ),
    );
    expect(moved.text).toMatch(/Moved \$40 from Shopping \(now \$160\) to Groceries \(now \$340\)/);
    expect(await limits(run, "2026-12-01")).toEqual({ Groceries: 34_000, Shopping: 16_000 });
    expect(await limits(run, "2027-01-01")).toEqual({ Groceries: 30_000, Shopping: 20_000 });
    // Undo puts this month back, and the next month never changed
    const undo = moved.undo as { budgets: { categoryId: string; limitCents: number }[]; month: string };
    await run(async (s) => {
      for (const b of undo.budgets) await setMonthLimit(s, { month: undo.month, ...b });
    });
    expect(await limits(run, "2026-12-01")).toEqual({ Groceries: 30_000, Shopping: 20_000 });
    expect(await limits(run, "2027-01-01")).toEqual({ Groceries: 30_000, Shopping: 20_000 });
  });

  it("a $0 limit counts any spending as over", async () => {
    const { run } = await makeUser("Zero");
    await run(async (s) => {
      const bars = await cat(s, "Bars & Alcohol");
      await setBudget(s, { month: "2026-12-01", categoryId: bars.id, limitCents: 0 });
      await spend(s, bars.id, "2026-12-02", 1200, "Pub");
    });
    const [b] = await run((s) => budgetStatus(s, "2026-12-01"));
    expect(b).toMatchObject({ limitCents: 0, spentCents: 1200, remainingCents: -1200, percent: 100 });
  });
});

describe("warned before, not after", () => {
  it("says a limit is on pace to pass, with what's left and the days left, and offers room from a limit that has it", async () => {
    const { run } = await makeUser("Heads Up");
    const today = "2026-12-10"; // 10 of 31 days
    await run(async (s) => {
      const food = await cat(s, "Groceries");
      const shop = await cat(s, "Shopping");
      await setBudget(s, { month: today, categoryId: food.id, limitCents: 30_000 });
      await setBudget(s, { month: today, categoryId: shop.id, limitCents: 20_000 });
      // $15 a day for 10 days: $150, on pace for $465 (a steady pace, not one big buy)
      for (let d = 1; d <= 10; d++) await spend(s, food.id, `2026-12-${String(d).padStart(2, "0")}`, 1_500, "Kroger");
      await spend(s, shop.id, "2026-12-05", 1_000, "Target"); // $10: lots of room
    });
    const out = await run((s) => DETECTORS.budgetLimits({ scope: s, tz: TZ, today, now: new Date(`${today}T17:00:00Z`) }));
    expect(out).toHaveLength(1);
    const m = out[0];
    expect(m).toMatchObject({ kind: "budget_pace", topic: "money", dedupeKey: expect.stringMatching(/^budget_pace:.+:2026-12-07$/) });
    expect(m.facts).toMatchObject({ category: "Groceries", limitCents: 30_000, spentCents: 15_000, leftCents: 15_000, daysLeft: 21, fromCategory: "Shopping" });
    expect(m.action).toMatchObject({ type: "shift_budget", cents: 16_500, month: "2026-12-01" });
    const words = composeMessage("budget_pace", m.facts, "friend");
    expect(`${words.title} ${words.body}`).toContain("$150 left of your $300 groceries limit, with 21 days to go.");
    expect(`${words.title} ${words.body}`).not.toMatch(/slipp|blew|missed|bad|careless|again/i);
  });

  it("before day 5 it stays quiet on pace; over is said once a month and stops the pace notes", async () => {
    const { run } = await makeUser("Over");
    await run(async (s) => {
      const food = await cat(s, "Groceries");
      await setBudget(s, { month: "2026-12-01", categoryId: food.id, limitCents: 10_000 });
      await spend(s, food.id, "2026-12-02", 6_000, "Kroger");
    });
    // day 3: $60 of $100 is on pace to pass, but it's too early to say
    expect(await run((s) => DETECTORS.budgetLimits({ scope: s, tz: TZ, today: "2026-12-03", now: new Date("2026-12-03T17:00:00Z") }))).toEqual([]);
    await run(async (s) => spend(s, (await cat(s, "Groceries")).id, "2026-12-08", 5_000, "Kroger"));
    const [over] = await run((s) => DETECTORS.budgetLimits({ scope: s, tz: TZ, today: "2026-12-09", now: new Date("2026-12-09T17:00:00Z") }));
    expect(over).toMatchObject({ kind: "budget_over", dedupeKey: expect.stringMatching(/^budget_over:.+:2026-12-01$/) });
    expect(over.facts).toMatchObject({ overCents: 1_000, fromCategory: null });
    expect(over.action).toMatchObject({ type: "ask" });
    // recorded once
    await run((s) =>
      s.tx
        .insert(jarvisMessages)
        .values({ userId: s.userId, kind: "budget_over", topic: "money", dedupeKey: over.dedupeKey, title: "t", body: "b", facts: over.facts } as never),
    );
    const later = await run((s) => DETECTORS.budgetLimits({ scope: s, tz: TZ, today: "2026-12-20", now: new Date("2026-12-20T17:00:00Z") }));
    expect(later.every((c) => c.kind !== "budget_pace")).toBe(true);
  });

  it("never puts the amounts on the lock screen while the Money lock is on", () => {
    expect(
      pushText("budget_pace", { category: "Groceries", limitCents: 30_000, leftCents: 15_000, daysLeft: 21 }, { moneyLocked: true, topic: "money" }),
    ).toEqual(LOCKED_MONEY_PUSH);
  });
});

describe("set, change, remove and read limits by a sentence (tools)", () => {
  const session = (u: { id: string; email: string; name: string }): SessionUser => ({
    id: u.id,
    email: u.email,
    name: u.name,
    timezone: TZ,
    accountKind: "standard",
  });

  it("saves a standing limit from their own words, says what it was, removes it, lists them, and refuses under the Money lock", async () => {
    const { user, run } = await makeUser("Sentence");
    const ctx = makeToolContext(session(user), "00000000-0000-0000-0000-000000000000", new Date("2026-12-10T17:00:00Z"));
    const call = async (name: string, args: unknown, c = ctx) => {
      const r = await executeToolCall(name, JSON.stringify(args), c, `call_${name}`);
      return r.kind === "result" ? r.result : null;
    };
    expect(await call("set_budget", { category: "eating out", monthlyLimit: 150 })).toMatchObject({
      ok: true,
      data: { saved: { category: "Restaurants", limit: 150, everyMonth: true, wasCents: null } },
    });
    expect(await call("set_budget", { category: "Restaurants", monthlyLimit: 120 })).toMatchObject({ data: { saved: { limit: 120, was: 150 } } });
    // never a guess
    const unknown = await call("set_budget", { category: "spaceships", monthlyLimit: 50 });
    expect(unknown).toMatchObject({ ok: false });
    expect(String(unknown?.error)).toMatch(/Groceries/);
    const list = await call("budget_status", {});
    expect(list).toMatchObject({ ok: true, data: { daysLeft: 22, limits: [{ category: "Restaurants", limit: 120, spent: 0, left: 120, over: 0 }] } });
    expect(await call("remove_budget", { category: "restaurants" })).toMatchObject({ data: { removed: { category: "Restaurants", was: 120 } } });
    expect(await call("remove_budget", { category: "restaurants" })).toMatchObject({ data: { removed: false } });
    expect(await run((s) => s.tx.select().from(budgets).where(eq(budgets.userId, s.userId)))).toHaveLength(1); // one row a month
    // the Money lock
    const locked = makeToolContext(session(user), "00000000-0000-0000-0000-000000000000", new Date("2026-12-10T17:00:00Z"), "", true);
    const r = await executeToolCall("set_budget", JSON.stringify({ category: "Groceries", monthlyLimit: 200 }), locked, "call_locked");
    expect(r.kind === "result" && r.result.ok).toBe(false);
  });
});

describe("only a steady pace warns (QA money review, 2026-12-04)", () => {
  const run6 = (run: <T>(fn: (s: UserScope) => Promise<T>) => Promise<T>) =>
    run((s) => DETECTORS.budgetLimits({ scope: s, tz: TZ, today: "2026-12-06", now: new Date("2026-12-06T17:00:00Z") }));

  it("rent paid on day 6 is not a pace", async () => {
    const { run } = await makeUser("Rent Day");
    await run(async (s) => {
      const housing = await cat(s, "Housing");
      await setBudget(s, { month: "2026-12-01", categoryId: housing.id, limitCents: 180_000 });
      await createRecurring(s, { name: "Oak Apartments", amountCents: -150_000, frequency: "monthly", nextDueDate: "2027-01-01", kind: "bill" });
      await spend(s, (await cat(s, "Rent")).id, "2026-12-01", 150_000, "Oak Apartments");
    });
    expect(await run6(run)).toEqual([]);
  });

  it("a tracked bill under 40% of the limit is not a pace either", async () => {
    const { run } = await makeUser("Bill Day");
    await run(async (s) => {
      const util = await cat(s, "Utilities");
      await setBudget(s, { month: "2026-12-01", categoryId: util.id, limitCents: 10_000 });
      await createRecurring(s, { name: "Comcast", amountCents: -3_500, frequency: "monthly", nextDueDate: "2027-01-02", kind: "bill" });
      await spend(s, util.id, "2026-12-02", 3_500, "Comcast"); // as a pace this would be $180 by the 31st
    });
    expect(await run6(run)).toEqual([]);
  });

  it("one big buy over 40% of the limit is not a pace", async () => {
    const { run } = await makeUser("Big Buy");
    await run(async (s) => {
      const shop = await cat(s, "Shopping");
      await setBudget(s, { month: "2026-12-01", categoryId: shop.id, limitCents: 30_000 });
      await spend(s, shop.id, "2026-12-03", 15_000, "Best Buy");
    });
    expect(await run6(run)).toEqual([]);
  });

  it("steady daily spending still warns, and the note is pushed (priority 75 or more)", async () => {
    const { user, run } = await makeUser("Steady");
    await run(async (s) => {
      const food = await cat(s, "Groceries");
      await setBudget(s, { month: "2026-12-01", categoryId: food.id, limitCents: 30_000 });
      for (let d = 1; d <= 6; d++) await spend(s, food.id, `2026-12-0${d}`, 1_500, "Kroger"); // $90, on pace for $465
    });
    const [c] = await run6(run);
    expect(c).toMatchObject({ kind: "budget_pace", facts: { category: "Groceries", spentCents: 9_000 } });
    expect(c.priority).toBeGreaterThanOrEqual(75);
    await run((s) => saveMessage(s, c, "friend", false, "midday"));
    const sent: { title: string; body: string }[] = [];
    const push = async (_k: string, p: { title: string; body: string }) => (sent.push(p), true);
    const now = new Date();
    const quiet = { quietStart: "00:00", quietEnd: "00:00", pushLimit: 5 };
    expect(await run((s) => pushImportant(s, TZ, { ...user.preferences, jarvis: quiet } as never, push, now))).toBe(1);
    expect(`${sent[0].title} ${sent[0].body}`).toMatch(/groceries/i);
  });

  it("under the Money lock the push says only the money heads-up, with no amounts", async () => {
    const { user, run } = await makeUser("Locked Push");
    await run(async (s) => {
      const food = await cat(s, "Groceries");
      await setBudget(s, { month: "2026-12-01", categoryId: food.id, limitCents: 30_000 });
      for (let d = 1; d <= 6; d++) await spend(s, food.id, `2026-12-0${d}`, 1_500, "Kroger");
    });
    const [c] = await run6(run);
    await run((s) => saveMessage(s, c, "friend", false, "midday"));
    const sent: { title: string; body: string }[] = [];
    const push = async (_k: string, p: { title: string; body: string }) => (sent.push(p), true);
    const prefs = { ...user.preferences, moneyLock: { enabled: true }, jarvis: { quietStart: "00:00", quietEnd: "00:00", pushLimit: 5 } };
    expect(await run((s) => pushImportant(s, TZ, prefs as never, push))).toBe(1);
    expect(sent[0]).toMatchObject({ title: LOCKED_MONEY_PUSH.title, body: LOCKED_MONEY_PUSH.body });
    expect(`${sent[0].title} ${sent[0].body}`).not.toMatch(/\$|groceries|kroger/i);
  });
});

describe("'Do it' checks the move again (QA money review, 2026-12-04)", () => {
  const setup = async (name: string) => {
    const { user, run } = await makeUser(name);
    const ids = await run(async (s) => {
      const food = await cat(s, "Groceries");
      const shop = await cat(s, "Shopping");
      await setBudget(s, { month: "2026-12-01", categoryId: food.id, limitCents: 30_000 });
      await setBudget(s, { month: "2026-12-01", categoryId: shop.id, limitCents: 20_000 });
      return { groc: food.id, shop: shop.id };
    });
    const card = (cents: number, month = "2026-12-01") =>
      run(
        async (s) =>
          (await saveMessage(
            s,
            {
              kind: "budget_pace",
              topic: "money",
              dedupeKey: `budget_pace:${ids.groc}:${month}:${cents}`,
              facts: { category: "Groceries" },
              action: { type: "shift_budget", label: "Move", fromCategoryId: ids.shop, toCategoryId: ids.groc, cents, month },
              priority: 76,
            },
            "friend",
            false,
            "midday",
          ))!,
      );
    return { user, run, ids, card };
  };

  it("refuses when the limit it takes from no longer has the room", async () => {
    const { user, run, ids, card } = await setup("Room Gone");
    const m = await card(10_000);
    // since the card: $150 spent on Shopping, so it has about $50 left, not $100
    await run((s) => spend(s, ids.shop, "2026-12-09", 15_000, "Target"));
    await expect(run((s) => respondToMessage(s, user, m.id, "do", "2026-12-10"))).rejects.toThrow(/Shopping doesn't have \$100 to spare any more/);
    expect(await limits(run, "2026-12-01")).toEqual({ Groceries: 30_000, Shopping: 20_000 });
  });

  it("refuses a card from another month", async () => {
    const { user, run, card } = await setup("Old Card");
    const m = await card(4_000, "2026-11-01");
    await expect(run((s) => respondToMessage(s, user, m.id, "do", "2026-12-02"))).rejects.toThrow(/last month/);
    expect(await limits(run, "2026-11-01")).toEqual({}); // nothing written into that month
    expect(await limits(run, "2026-12-01")).toEqual({ Groceries: 30_000, Shopping: 20_000 });
  });

  it("two taps at once move the room once", async () => {
    const { user, run, card } = await setup("Double Tap");
    const m = await card(4_000);
    const both = await Promise.allSettled([1, 2].map(() => run((s) => respondToMessage(s, user, m.id, "do", "2026-12-10"))));
    expect(both.every((r) => r.status === "fulfilled")).toBe(true);
    expect(await limits(run, "2026-12-01")).toEqual({ Groceries: 34_000, Shopping: 16_000 });
  });
});

describe("the carry migration (QA money review, 2026-12-04)", () => {
  it("only this month's rows carry on; an older one-month row stays in its month", async () => {
    const { run } = await makeUser("Migrated");
    const thisMonth = new Date().toISOString().slice(0, 7) + "-01";
    await run(async (s) => {
      const food = await cat(s, "Groceries");
      const shop = await cat(s, "Shopping");
      // rows as they were before 0092: one month each, nothing to carry
      await s.tx.insert(budgets).values([
        { userId: s.userId, month: "2025-06-01", categoryId: food.id, limitCents: 30_000 },
        { userId: s.userId, month: thisMonth, categoryId: shop.id, limitCents: 20_000 },
      ]);
      const sqlText = readFileSync("drizzle/0093_budget_carry.sql", "utf8");
      for (const stmt of sqlText.split("--> statement-breakpoint")) if (stmt.trim()) await s.tx.execute(sql.raw(stmt));
      // safe to run again
      for (const stmt of sqlText.split("--> statement-breakpoint")) if (stmt.trim()) await s.tx.execute(sql.raw(stmt));
    });
    const later = new Date(Date.UTC(Number(thisMonth.slice(0, 4)), Number(thisMonth.slice(5, 7)), 1)).toISOString().slice(0, 10);
    expect(await limits(run, later)).toEqual({ Shopping: 20_000 });
    expect(await limits(run, "2025-07-01")).toEqual({});
    expect(await limits(run, "2025-06-01")).toEqual({ Groceries: 30_000 });
    expect((await run((s) => effectiveBudgets(s, later))).map((r) => r.limitCents)).toEqual([20_000]);
  });
});
