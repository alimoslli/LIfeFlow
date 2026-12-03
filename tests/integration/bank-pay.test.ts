import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { addDaysStr, todayIn } from "@/lib/dates";
import { closeDb } from "@/server/db/client";
import { paychecks, transactions } from "@/server/db/schema";
import type { UserScope } from "@/server/db/with-user";
import { createManualAccount } from "@/server/services/finance/accounts";
import { dropBankPay, settleBankPay } from "@/server/services/finance/bank-pay";
import { createTransaction } from "@/server/services/finance/transactions";
import { addPaycheck, createEmployer, deletePaycheck, listPaychecks } from "@/server/services/work";
import { exchangePublicToken, syncConnection } from "@/server/integrations/plaid";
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
  const { run } = await makeUser();
  const ids = await run(async (s) => {
    const out: string[] = [];
    for (const name of jobs) out.push((await createEmployer(s, { name })).id);
    return out;
  });
  const account = await run((s) => createManualAccount(s, { name: "Checking", type: "depository", currentBalanceCents: 100_000 }));
  const deposit = (
    s: UserScope,
    o: { description: string; cents: number; back?: number; kind?: "income" | "expense" | "transfer"; pending?: boolean; merchantName?: string },
  ) =>
    createTransaction(
      s,
      {
        accountId: account.id,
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
  return { run, ids, deposit };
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
});
