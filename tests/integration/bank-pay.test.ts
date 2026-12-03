import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { addDaysStr, todayIn } from "@/lib/dates";
import { closeDb } from "@/server/db/client";
import { categories, financialAccounts, paychecks, transactions } from "@/server/db/schema";
import type { UserScope } from "@/server/db/with-user";
import { createManualAccount } from "@/server/services/finance/accounts";
import { exportChunks } from "@/server/services/data-export";
import { dropBankPay, regularCadence, settleBankPay } from "@/server/services/finance/bank-pay";
import { createTransaction } from "@/server/services/finance/transactions";
import { addPaycheck, createEmployer, deletePaycheck, listPaychecks } from "@/server/services/work";
import { exchangePublicToken, setPlaidAccountIncluded, syncConnection } from "@/server/integrations/plaid";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);
beforeAll(() => {
  process.env.PLAID_CLIENT_ID = "cid";
  process.env.PLAID_SECRET = "sec";
  process.env.PLAID_ENV = "sandbox";
});
const today = todayIn(TZ);
let n = 0;

const setup = async (jobs: string[]) => {
  const { user, run } = await makeUser();
  const ids = await run(async (s) => {
    const out: string[] = [];
    for (const name of jobs) out.push((await createEmployer(s, { name })).id);
    return out;
  });
  const account = await run((s) => createManualAccount(s, { name: "Checking", type: "depository", currentBalanceCents: 100_000 }));
  const deposit = (
    s: UserScope,
    o: {
      description: string;
      cents: number;
      back?: number;
      kind?: "income" | "expense" | "transfer";
      pending?: boolean;
      merchantName?: string;
      accountId?: string;
    },
  ) =>
    createTransaction(
      s,
      {
        accountId: o.accountId ?? account.id,
        date: addDaysStr(today, -(o.back ?? 3)),
        description: o.description,
        merchantName: o.merchantName,
        amountCents: o.cents,
        kind: o.kind ?? "income",
        pending: o.pending,
      },
      "plaid",
      `p${++n}`,
    );
  return { user, run, ids, deposit, account };
};
const pays = (s: UserScope) => s.tx.select().from(paychecks).where(eq(paychecks.userId, s.userId));

describe("a bank deposit that is the person's pay lands as that job's paycheck", () => {
  it("matches the job by the employer's name when the bank calls it payroll, with the real net and day, once", async () => {
    const { run, ids, deposit } = await setup(["Target"]);
    await run((s) => deposit(s, { description: "TARGET CORP PAYROLL DIRECT DEP", cents: 48_213, back: 3 }));
    expect(await run((s) => settleBankPay(s, today))).toBe(1);
    const [p] = await run(pays);
    expect(p).toMatchObject({ employerId: ids[0], netCents: 48_213, payDate: addDaysStr(today, -3), source: "plaid", grossCents: null, hours: null });
    expect(p.transactionId).toBeTruthy();
    // running again, or after another sync, makes nothing new
    expect(await run((s) => settleBankPay(s, today))).toBe(0);
    expect(await run(pays)).toHaveLength(1);
  });

  it("a repeating deposit under the employer's name is pay; a single one with no pay words is not", async () => {
    const { run, deposit } = await setup(["Campus Cafe"]);
    await run((s) => deposit(s, { description: "CAMPUS CAFE", cents: 31_000, back: 5 }));
    expect(await run((s) => settleBankPay(s, today))).toBe(0);
    await run((s) => deposit(s, { description: "CAMPUS CAFE", cents: 29_500, back: 19 }));
    expect(await run((s) => settleBankPay(s, today))).toBe(2);
    expect((await run(pays)).map((p) => p.netCents).sort()).toEqual([29_500, 31_000]);
  });

  it("never counts what hasn't landed, a refund from the employer, a friend's Zelle, a transfer or a category the person chose", async () => {
    const { run, deposit } = await setup(["Target"]);
    await run(async (s) => {
      await deposit(s, { description: "TARGET PAYROLL", cents: 40_000, back: 2, pending: true });
      await deposit(s, { description: "TARGET REFUND", cents: 2_500, back: 4 });
      await deposit(s, { description: "TARGET REFUND", cents: 1_500, back: 20 });
      await deposit(s, { description: "ZELLE PAYMENT FROM TARGET PAYROLL FRIEND", cents: 9_000, back: 6 });
      await deposit(s, { description: "TARGET PAYROLL", cents: 40_000, back: 8, kind: "transfer" });
      await deposit(s, { description: "TARGET PAYROLL", cents: -40_000, back: 9, kind: "expense" });
    });
    expect(await run((s) => settleBankPay(s, today))).toBe(0);
    expect(await run(pays)).toHaveLength(0);
  });

  it("a payroll deposit that names no job goes to the only job; with two jobs it stays income only (nothing is invented)", async () => {
    const one = await setup(["Library Desk"]);
    await one.run((s) => one.deposit(s, { description: "ADP PAYROLL DIRECT DEPOSIT", cents: 22_000 }));
    expect(await one.run((s) => settleBankPay(s, today))).toBe(1);
    const two = await setup(["Library Desk", "Tutoring Center"]);
    await two.run((s) => two.deposit(s, { description: "ADP PAYROLL DIRECT DEPOSIT", cents: 22_000 }));
    expect(await two.run((s) => settleBankPay(s, today))).toBe(0);
    // and with no job at all there is nothing to attach to
    const none = await setup([]);
    await none.run((s) => none.deposit(s, { description: "ADP PAYROLL", cents: 22_000 }));
    expect(await none.run((s) => settleBankPay(s, today))).toBe(0);
    // the deposit itself is still there as income
    expect(await two.run((s) => s.tx.select().from(transactions).where(eq(transactions.kind, "income")))).toHaveLength(1);
  });

  it("a paycheck typed by hand for the same job and amount is linked to the deposit, not doubled", async () => {
    const { run, ids, deposit } = await setup(["Target"]);
    const typed = await run((s) => addPaycheck(s, { employerId: ids[0], payDate: addDaysStr(today, -4), netCents: 48_213 }));
    await run((s) => deposit(s, { description: "TARGET PAYROLL", cents: 48_213, back: 3 }));
    await run((s) => settleBankPay(s, today));
    const all = await run(pays);
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe(typed.id);
    expect(all[0].transactionId).toBeTruthy();
    expect(all[0].source).toBe("manual");
  });

  it("a paycheck the person removed stays removed; one the bank takes back goes too; a typed one stays", async () => {
    const { run, ids, deposit } = await setup(["Target"]);
    await run((s) => deposit(s, { description: "TARGET PAYROLL", cents: 40_000, back: 3 }));
    await run((s) => deposit(s, { description: "TARGET PAYROLL", cents: 41_000, back: 17 }));
    await run((s) => settleBankPay(s, today));
    const [first] = await run(listPaychecks);
    await run((s) => deletePaycheck(s, first.id));
    expect(await run((s) => listPaychecks(s))).toHaveLength(1);
    expect(await run((s) => settleBankPay(s, today))).toBe(0);
    expect(await run((s) => listPaychecks(s))).toHaveLength(1);
    // the bank says the other deposit never happened
    const typed = await run((s) => addPaycheck(s, { employerId: ids[0], payDate: today, netCents: 123 }));
    await run((s) => dropBankPay(s, and(eq(transactions.source, "plaid"), eq(transactions.amountCents, 41_000))));
    expect((await run((s) => listPaychecks(s))).map((p) => p.id)).toEqual([typed.id]);
  });

  it("follows the bank when it changes the amount of a deposit that already is a paycheck", async () => {
    const { run, deposit } = await setup(["Target"]);
    const t = await run((s) => deposit(s, { description: "TARGET PAYROLL", cents: 40_000 }));
    await run((s) => settleBankPay(s, today));
    await run((s) => s.tx.update(transactions).set({ amountCents: 40_550 }).where(eq(transactions.id, t.id)));
    expect(await run((s) => settleBankPay(s, today))).toBe(1);
    expect((await run(pays))[0].netCents).toBe(40_550);
  });
});

describe("a bank sync makes the paycheck by itself", () => {
  const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
  const plaid = (pages: unknown[]) => {
    let page = 0;
    return (async (url: string | URL) => {
      const path = new URL(String(url)).pathname;
      if (path === "/item/public_token/exchange") return json({ access_token: "access-sandbox-abc", item_id: "item-pay" });
      if (path === "/accounts/get" || path === "/accounts/balance/get")
        return json({
          accounts: [
            {
              account_id: "acc-checking",
              name: "Plaid Checking",
              official_name: null,
              mask: "0000",
              type: "depository",
              subtype: "checking",
              balances: { available: 100, current: 110, limit: null, iso_currency_code: "USD" },
            },
          ],
        });
      if (path === "/transactions/sync") return json(pages[Math.min(page++, pages.length - 1)]);
      return json({ error_code: "NOT_FOUND" });
    }) as typeof fetch;
  };
  const dep = (id: string, name: string, amount: number) => ({
    transaction_id: id,
    account_id: "acc-checking",
    amount, // Plaid: negative = money in
    iso_currency_code: "USD",
    date: addDaysStr(today, -2),
    authorized_date: null,
    name,
    merchant_name: null,
    pending: false,
    pending_transaction_id: null,
    personal_finance_category: { primary: "INCOME", detailed: "INCOME_WAGES" },
  });

  it("lands the deposit as the job's paycheck, and takes it back when the bank removes the deposit", async () => {
    const f = plaid([
      {
        added: [dep("pay1", "TARGET CORP PAYROLL", -482.13), dep("pay2", "SOMEONE ELSE PAYROLL", -90)],
        modified: [],
        removed: [],
        next_cursor: "c1",
        has_more: false,
      },
      { added: [], modified: [], removed: [{ transaction_id: "pay1" }], next_cursor: "c2", has_more: false },
    ]);
    const { user, run } = await makeUser();
    const [job] = await run(async (s) => [await createEmployer(s, { name: "Target" }), await createEmployer(s, { name: "Library" })]);
    const item = await run((s) => exchangePublicToken(s, "public-sandbox-xyz", "First Platypus Bank", f));
    await syncConnection(user.id, item.id, TZ, f);
    // the one that names Target is Target's; the payroll naming nobody, with two jobs, is income only
    expect((await run(pays)).map((p) => [p.employerId, p.netCents])).toEqual([[job.id, 48_213]]);
    await syncConnection(user.id, item.id, TZ, f);
    expect(await run(pays)).toHaveLength(0);
  });

  it("turning an account off and on: the paychecks the bank made go with its deposits, and one the person removed isn't made again when they return", async () => {
    const dep2 = (id: string, amount: number) => ({ ...dep(id, "TARGET CORP PAYROLL", amount), date: addDaysStr(today, -9) });
    const f = plaid([
      { added: [dep("pay1", "TARGET CORP PAYROLL", -482.13), dep2("pay2", -400)], modified: [], removed: [], next_cursor: "c1", has_more: false },
      { added: [dep("pay1b", "TARGET CORP PAYROLL", -482.13), dep2("pay2b", -400)], modified: [], removed: [], next_cursor: "c2", has_more: false },
    ]);
    const { user, run } = await makeUser();
    await run((s) => createEmployer(s, { name: "Target" }));
    const item = await run((s) => exchangePublicToken(s, "public-sandbox-xyz", "First Platypus Bank", f));
    await syncConnection(user.id, item.id, TZ, f);
    expect(await run(pays)).toHaveLength(2);
    const removed = (await run(pays)).find((p) => p.netCents === 48_213)!;
    await run((s) => deletePaycheck(s, removed.id));
    const [acct] = await run((s) => s.tx.select().from(financialAccounts).where(eq(financialAccounts.userId, s.userId)));
    await run((s) => setPlaidAccountIncluded(s, acct.id, false));
    // the bank-made one went with its deposit; the removed note stays
    expect((await run(pays)).map((p) => [p.netCents, !!p.dismissedAt])).toEqual([[48_213, true]]);
    await run((s) => setPlaidAccountIncluded(s, acct.id, true));
    await syncConnection(user.id, item.id, TZ, f);
    expect((await run((s) => listPaychecks(s))).map((p) => p.netCents)).toEqual([40_000]);
    expect(await run(pays)).toHaveLength(2);
  });
});

describe("review fixes: a name alone is not pay, and what the person does with a paycheck holds", () => {
  it("a typed paycheck a deposit adopted, then deleted by the person, is never remade by the bank", async () => {
    const { run, ids, deposit } = await setup(["Target"]);
    const typed = await run((s) => addPaycheck(s, { employerId: ids[0], payDate: addDaysStr(today, -4), netCents: 48_213 }));
    await run((s) => deposit(s, { description: "TARGET PAYROLL", cents: 48_213, back: 3 }));
    await run((s) => settleBankPay(s, today));
    expect((await run(pays))[0].transactionId).toBeTruthy();
    await run((s) => deletePaycheck(s, typed.id));
    expect(await run((s) => listPaychecks(s))).toHaveLength(0);
    expect(await run((s) => settleBankPay(s, today))).toBe(0);
    expect(await run((s) => listPaychecks(s))).toHaveLength(0);
    expect(await run(pays)).toHaveLength(1); // kept only as the hidden "removed" note
    // a typed one no deposit ever matched is simply deleted
    const lone = await run((s) => addPaycheck(s, { employerId: ids[0], payDate: today, netCents: 1 }));
    await run((s) => deletePaycheck(s, lone.id));
    expect(await run(pays)).toHaveLength(1);
  });

  it("two repeating 'TARGET' credits for someone who works and shops at Target are not pay (card credits, or a store they spend at)", async () => {
    // on their card: refunds and returns, never pay
    const card = await setup(["Target"]);
    const credit = await card.run((s) => createManualAccount(s, { name: "Card", type: "credit", currentBalanceCents: 0 }));
    await card.run(async (s) => {
      await card.deposit(s, { description: "TARGET", cents: 3_100, back: 5, accountId: credit.id });
      await card.deposit(s, { description: "TARGET", cents: 3_100, back: 19, accountId: credit.id });
    });
    expect(await card.run((s) => settleBankPay(s, today))).toBe(0);
    // in their bank account, but they buy things at Target too
    const shopper = await setup(["Target"]);
    await shopper.run(async (s) => {
      await shopper.deposit(s, { description: "TARGET", cents: 3_100, back: 5 });
      await shopper.deposit(s, { description: "TARGET", cents: 3_100, back: 19 });
      await shopper.deposit(s, { description: "TARGET T-1432 PURCHASE", cents: -4_250, back: 8, kind: "expense" });
    });
    expect(await shopper.run((s) => settleBankPay(s, today))).toBe(0);
    expect(await shopper.run(pays)).toHaveLength(0);
    // the same deposits with the bank calling it payroll are still pay, even for someone who shops there
    await shopper.run((s) => shopper.deposit(s, { description: "TARGET PAYROLL", cents: 48_000, back: 2 }));
    expect(await shopper.run((s) => settleBankPay(s, today))).toBe(1);
  });

  it("repeating deposits under the name need similar amounts or a regular pay cadence", async () => {
    const odd = await setup(["Campus Cafe"]);
    await odd.run(async (s) => {
      await odd.deposit(s, { description: "CAMPUS CAFE", cents: 31_000, back: 5 });
      await odd.deposit(s, { description: "CAMPUS CAFE", cents: 9_000, back: 26 });
    });
    expect(await odd.run((s) => settleBankPay(s, today))).toBe(0); // 21 days apart, very different amounts
    const weekly = await setup(["Campus Cafe"]);
    await weekly.run(async (s) => {
      await weekly.deposit(s, { description: "CAMPUS CAFE", cents: 31_000, back: 5 });
      await weekly.deposit(s, { description: "CAMPUS CAFE", cents: 20_000, back: 19 }); // two weeks apart
    });
    expect(await weekly.run((s) => settleBankPay(s, today))).toBe(2);
    expect(regularCadence(["2026-11-01", "2026-11-15", "2026-11-29"])).toBe(true);
    expect(regularCadence(["2026-11-01", "2026-11-16", "2026-12-01"])).toBe(true);
    expect(regularCadence(["2026-11-01", "2026-12-01"])).toBe(true);
    expect(regularCadence(["2026-11-01", "2026-11-22"])).toBe(false);
  });

  it("never finds a job by a one- or two-letter name", async () => {
    const { run, deposit } = await setup(["Go", "Library"]);
    await run((s) => deposit(s, { description: "GO GREEN LAUNDRY PAYROLL", cents: 20_000, back: 3 }));
    // 'Go' is too short to match by name and two jobs means a payroll that names none is income only
    expect(await run((s) => settleBankPay(s, today))).toBe(0);
  });

  it("a bank-made paycheck goes when its deposit stops being pay (excluded, re-categorized, a transfer); a typed one stays", async () => {
    const { run, ids, deposit } = await setup(["Target"]);
    const [a, b, c] = await run(async (s) => [
      await deposit(s, { description: "TARGET PAYROLL", cents: 40_000, back: 3 }),
      await deposit(s, { description: "TARGET PAYROLL", cents: 41_000, back: 17 }),
      await deposit(s, { description: "TARGET PAYROLL", cents: 42_000, back: 31 }),
    ]);
    const typed = await run((s) => addPaycheck(s, { employerId: ids[0], payDate: addDaysStr(today, -45), netCents: 99_999 }));
    expect(await run((s) => settleBankPay(s, today))).toBe(3);
    await run(async (s) => {
      await s.tx.update(transactions).set({ excluded: true }).where(eq(transactions.id, a.id));
      await s.tx.update(transactions).set({ kind: "transfer" }).where(eq(transactions.id, b.id));
      const shopping = (
        await s.tx
          .select()
          .from(categories)
          .where(and(eq(categories.userId, s.userId), eq(categories.name, "Clothing")))
      )[0];
      await s.tx.update(transactions).set({ categoryId: shopping.id }).where(eq(transactions.id, c.id));
    });
    await run((s) => settleBankPay(s, today));
    expect((await run((s) => listPaychecks(s))).map((p) => p.id)).toEqual([typed.id]);
  });

  it("a paycheck the person removed is not in their data download, and stays removed however old it is", async () => {
    const { user, run, ids, deposit } = await setup(["Target"]);
    await run((s) => deposit(s, { description: "TARGET PAYROLL", cents: 40_000, back: 3 }));
    await run((s) => settleBankPay(s, today));
    const [made] = await run(pays);
    await run((s) => deletePaycheck(s, made.id));
    const typed = await run((s) => addPaycheck(s, { employerId: ids[0], payDate: today, netCents: 555 }));
    let text = "";
    for await (const chunk of exportChunks(user.id, { name: user.name, email: user.email, timezone: user.timezone })) text += chunk;
    const out = JSON.parse(text) as { paychecks: { id: string }[] };
    expect(out.paychecks.map((p) => p.id)).toEqual([typed.id]);
    // the note is found by its deposit, not by its date: even one dated long ago can't be remade
    await run((s) =>
      s.tx
        .update(paychecks)
        .set({ payDate: addDaysStr(today, -300) })
        .where(eq(paychecks.id, made.id)),
    );
    expect(await run((s) => settleBankPay(s, today))).toBe(0);
    expect(await run((s) => listPaychecks(s))).toHaveLength(1);
  });
});
