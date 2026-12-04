import { series } from "@/server/db/series";
import { ServiceError } from "../../services/errors";
import { z } from "zod";
import { daysBetween, monthEnd, monthStart } from "@/lib/dates";
import { ACCOUNT_TYPES, createManualAccount, listAccounts, summarizeBalances } from "../../services/finance/accounts";
import { moneyOverview } from "../../services/finance/overview";
import { listCategories, resolveCategory } from "../../services/finance/categories";
import { categoryIdByName, keywordCategory } from "../../services/finance/categorize";
import type { UserScope } from "../../db/with-user";
import { AFFORD_WHEN, affordability, affordByDate, compareSpending, spendingSummary } from "../../services/finance/insights";
import {
  budgetStatus,
  createRecurring,
  deleteRecurring,
  getRecurring,
  listRecurring,
  removeBudget,
  setBudget,
  suggestRecurring,
  upcomingRecurring,
  updateRecurring,
} from "../../services/finance/planning";
import { TRANSACTION_KINDS, createTransaction, findTransactions, queryAllTransactions } from "../../services/finance/transactions";
import { scanTransactions } from "../../services/finance/findings";
import { addDaysStr, formatIn } from "@/lib/dates";
import { holdings } from "../../db/schema";
import { eq } from "drizzle-orm";
import { dateArg, defineTool, idArg, moneyArg, toCents, toDollars } from "../tool";

/**
 * Converts every *Cents field in a result to dollars for the model. With the person's time zone, timestamps become
 * their own clock time ("Tue Nov 10, 3:53 AM"); a UTC timestamp once came back as "as of 7:53 PM" for 3:53 AM.
 */
export function centsToDollarsDeep(v: unknown, tz?: string): unknown {
  if (Array.isArray(v)) return v.map((x) => centsToDollarsDeep(x, tz));
  if (v instanceof Date) return tz ? formatIn(v, tz, "EEE MMM d, h:mm a") : v.toISOString();
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) {
      if (k.endsWith("Cents") && typeof val === "number") out[k.replace(/Cents$/, "")] = toDollars(val);
      else if (k === "cents" && typeof val === "number") out.amount = toDollars(val);
      else out[k] = centsToDollarsDeep(val, tz);
    }
    return out;
  }
  return v;
}

/** Tells the model the real names so it can retry with one instead of guessing again. */
async function unknownCategory(s: UserScope, name: string) {
  const names = (await listCategories(s)).map((c) => c.name);
  return `No category called "${name}". Pick one of: ${names.join(", ")}. If none fits, leave category out and ask the user.`;
}

const range = { from: dateArg("Start date (inclusive)"), to: dateArg("End date (inclusive)") };

const FREQ = z.enum(["weekly", "biweekly", "monthly", "quarterly", "yearly"]);
const presentRecurring = (r: { id: string; name: string; amountCents: number; frequency: string; nextDueDate: string | null; kind: string }) =>
  centsToDollarsDeep({ id: r.id, name: r.name, amountCents: r.amountCents, frequency: r.frequency, nextDueDate: r.nextDueDate, kind: r.kind });

export const financeTools = [
  defineTool({
    name: "add_bill",
    description:
      "Track a recurring bill, subscription or income (rent, phone, Netflix, paycheck). amount is positive; income: true for money coming in. Check recurring_payments first to avoid duplicates.",
    schema: z.object({
      name: z.string().min(1).max(120),
      amount: moneyArg("Amount each time"),
      frequency: FREQ,
      nextDueDate: dateArg("Next due date").optional(),
      kind: z.enum(["bill", "subscription", "income", "other"]).optional(),
      category: z.string().max(80).optional(),
    }),
    mutates: true,
    async execute(a, ctx) {
      return ctx.run(async (s) => {
        const cat = a.category ? await resolveCategory(s, a.category) : null;
        if (a.category && !cat) throw new ServiceError(await unknownCategory(s, a.category));
        // No category given: the same merchant words that sort bank lines ("Netflix" → Streaming).
        const guess = !a.category ? keywordCategory({ description: a.name }, a.kind === "income" ? 1 : -1) : null;
        const guessed = guess ? await categoryIdByName(s, guess) : null;
        const income = a.kind === "income";
        const r = await createRecurring(s, {
          name: a.name,
          amountCents: (income ? 1 : -1) * Math.abs(toCents(a.amount)),
          frequency: a.frequency,
          nextDueDate: a.nextDueDate ?? null,
          kind: a.kind ?? "bill",
          categoryId: cat?.category.id ?? guessed?.id ?? null,
        });
        return { created: presentRecurring(r), viewAt: "/finances/bills" };
      });
    },
  }),
  defineTool({
    name: "update_bill",
    description:
      "Change a tracked bill/subscription/income: name, amount, how often, next due date. Only pass fields that change. Ids from recurring_payments.",
    schema: z.object({
      id: idArg("Bill"),
      name: z.string().min(1).max(120).optional(),
      amount: moneyArg("Amount each time").optional(),
      frequency: FREQ.optional(),
      nextDueDate: dateArg("Next due date").optional(),
    }),
    mutates: true,
    async execute({ id, amount, ...patch }, ctx) {
      return ctx.run(async (s) => {
        const before = await getRecurring(s, id);
        const sign = before.amountCents < 0 ? -1 : 1;
        const r = await updateRecurring(s, id, { ...patch, ...(amount !== undefined && { amountCents: sign * Math.abs(toCents(amount)) }) });
        return { updated: presentRecurring(r), viewAt: "/finances/bills" };
      });
    },
  }),
  defineTool({
    name: "delete_bill",
    description: "Stop tracking a recurring bill, subscription or income. Past transactions stay. Requires the user's confirmation.",
    schema: z.object({ id: idArg("Bill") }),
    mutates: true,
    async confirm({ id }, ctx) {
      const r = await ctx.run((s) => getRecurring(s, id));
      return `Stop tracking ${r.name} ($${(Math.abs(r.amountCents) / 100).toFixed(2)} ${r.frequency})? Past transactions stay.`;
    },
    async execute({ id }, ctx) {
      return ctx.run(async (s) => {
        const r = await getRecurring(s, id);
        await deleteRecurring(s, id);
        return { stoppedTracking: r.name };
      });
    },
  }),
  defineTool({
    name: "money_overview",
    description:
      "The user's headline money numbers, from the same source every page uses: cash & checking, savings, card and loan balances, investments, net worth, this month's spending and income (with the exact date range), and budget totals. " +
      "Use this first for any 'where do I stand' question, and quote the range and 'as of' time. Never estimate a number this returns.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      const o = await ctx.run((s) => moneyOverview(s, ctx.today));
      if (!o.hasAccounts) return { hasAccounts: false, note: "No accounts yet. The user can add one on Money, Accounts, or connect a bank." };
      const { investmentAccounts: _i, ...balances } = o.balances;
      return centsToDollarsDeep(
        {
          balances,
          thisMonth: {
            range: o.month.period.label,
            from: o.month.period.from,
            to: o.month.period.to,
            spentCents: o.month.netSpendingCents,
            incomeCents: o.month.incomeCents,
            netCents: o.month.netCashflowCents,
            pendingCount: o.month.pendingCount,
          },
          budgets: {
            limitCents: o.budgets.limitCents,
            spentInBudgetsCents: o.budgets.budgetedSpentCents,
            spentWithoutBudgetCents: o.budgets.unbudgetedSpentCents,
            count: o.budgets.count,
          },
          investments: o.investments,
          viewAt: "/money",
        },
        ctx.tz,
      );
    },
  }),
  defineTool({
    name: "list_accounts",
    description:
      "Financial accounts with balances, source (manual/demo/plaid…) and when each balance was last updated, plus net-worth totals. Amounts in dollars; credit/loan balances are amounts owed.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      const accts = await ctx.run((s) => listAccounts(s));
      return centsToDollarsDeep(
        {
          accounts: accts.map((a) => ({
            id: a.id,
            name: a.name,
            type: a.type,
            subtype: a.subtype,
            institution: a.institutionName,
            mask: a.mask,
            currentBalanceCents: a.currentBalanceCents,
            source: a.source,
            balanceAsOf: a.balanceUpdatedAt,
          })),
          totals: summarizeBalances(accts),
        },
        ctx.tz,
      );
    },
  }),
  defineTool({
    name: "spending_summary",
    description:
      "Income, spending, refunds, transfers and top categories/merchants for a date range, optionally filtered by category (includes subcategories, e.g. 'Food & Dining') or a merchant/description search. Use for 'how much did I spend on X' and 'how much did I earn'. With a name in search, totals count only rows that match the full name and use the same matching as query_transactions; countedNames lists the exact names or merchants counted ({name, count, paid, received}): name them in the answer (\"$240 to Omar Haddad and OMAR H ZELLE, 6 payments\"), and if two different people are listed say so; countedLeftOut is transfers or investments that matched but feed neither total. unconfirmed {count, paid, received} is extra money out and money in on lines that matched only a shortened name or an initial: always mention it (\"plus $85 that may be him\"), never add it into the total, and never call the paid or the received total complete while unconfirmed paid or received is above zero.",
    schema: z.object({
      ...range,
      category: z.string().max(80).optional().describe("Category name; call list_categories if unsure"),
      search: z.string().max(100).optional().describe("Merchant or description text"),
      accountId: idArg("Account").optional(),
    }),
    mutates: false,
    async execute(a, ctx) {
      return centsToDollarsDeep(
        await ctx.run((s) => spendingSummary(s, { from: a.from, to: a.to, categoryName: a.category, search: a.search, accountId: a.accountId })),
      );
    },
  }),
  defineTool({
    name: "compare_spending",
    description: "Compare spending in a period with the equally long period right before it, by category. Use for 'why am I spending more than usual'.",
    schema: z.object(range),
    mutates: false,
    async execute(a, ctx) {
      return centsToDollarsDeep(await ctx.run((s) => compareSpending(s, a.from, a.to)));
    },
  }),
  defineTool({
    name: "query_transactions",
    description:
      "Look up individual transactions. Amounts in dollars: negative = money out. Also use it for 'when did I last pay, Zelle, Venmo or Cash App someone' (search the person's name, plus the app if they said one, e.g. search \"Zelle Omar Mousselli\"; newest first. Rows run both ways: for 'paid/sent/Zelled' the last time is the newest row with a negative amount, for 'received' the newest positive one; never assume the first row). search is forgiving: every word must appear somewhere in the bank line, merchant or notes, in any order, truncated names and payment-app words are fine, and you do not need to add 'Zelle' or 'to'. If nothing matches, the result has matchType 'none' and closestPayments (recent person-to-person payments): say plainly what you didn't find, and if closestPayments has rows ask whether one is who they meant. matchType 'similar' means the spelling differs: confirm with the user. A row with sure:false matched only through a shortened name, a bare initial or a typo: never state it as fact, ask the user to confirm it is who they meant.",
    schema: z.object({
      from: dateArg().optional(),
      to: dateArg().optional(),
      category: z.string().max(80).optional(),
      search: z.string().max(100).optional().describe("Person, merchant or description words, e.g. 'Omar Mousselli' or 'Starbucks'"),
      kinds: z.array(z.enum(TRANSACTION_KINDS)).optional(),
      minAmount: z.number().min(0).optional().describe("Minimum absolute amount in dollars"),
      limit: z.number().int().min(1).max(100).optional(),
    }),
    mutates: false,
    async execute(a, ctx) {
      const found = await ctx.run((s) =>
        findTransactions(s, {
          from: a.from,
          to: a.to,
          categoryName: a.category,
          search: a.search,
          kinds: a.kinds,
          minAmountCents: a.minAmount != null ? toCents(a.minAmount) : undefined,
          limit: a.limit ?? 40,
        }),
      );
      const shape = (t: (typeof found.rows)[number]) => ({
        id: t.id,
        date: t.date,
        description: t.description,
        merchant: t.merchantName,
        amountCents: t.amountCents,
        kind: t.kind,
        category: t.categoryName,
        account: t.accountName,
        pending: t.pending,
        source: t.source,
        sure: t.sure,
      });
      return centsToDollarsDeep({
        count: found.rows.length,
        matchType: found.match,
        ...(found.match === "exact" && !found.rows.length && { note: "No transactions match those filters. Say so plainly, naming what you looked for." }),
        ...(found.match === "exact" &&
          found.rows.some((r) => !r.sure) && {
            note: "Rows with sure:false matched only through a shortened name, a bare initial or a typo. Do not state them as fact: confirm with the user that it is who they meant.",
          }),
        ...(found.match === "similar" && { note: "No exact match for that spelling. These look similar: confirm with the user that it is who they meant." }),
        ...(found.match === "none" &&
          a.search && {
            note: `Nothing matches "${a.search}". Say so plainly, naming what you looked for. If closestPayments has rows, ask whether one of them is who they meant; never invent a match.`,
            closestPayments: found.closest.map(shape),
          }),
        transactions: found.rows.map(shape),
      });
    },
  }),
  defineTool({
    name: "add_account",
    description:
      "Add an account the user tracks by hand (checking, savings, cash, a card, a loan, investments). Balance in dollars as the user sees it; cards and loans are owed amounts as positive numbers.",
    schema: z.object({
      name: z.string().min(1).max(120),
      type: z.enum(ACCOUNT_TYPES),
      subtype: z.string().max(60).optional().describe("e.g. checking, savings"),
      balance: moneyArg("Current balance"),
    }),
    mutates: true,
    async execute(a, ctx) {
      const acc = await ctx.run((s) =>
        createManualAccount(s, { name: a.name, type: a.type, subtype: a.subtype ?? null, currentBalanceCents: toCents(a.balance) }),
      );
      return { created: { id: acc.id, name: acc.name, type: acc.type, balance: toDollars(acc.currentBalanceCents) }, viewAt: "/finances/accounts" };
    },
  }),
  defineTool({
    name: "add_transaction",
    description: "Record a manual transaction. amount: negative for money out, positive for money in.",
    schema: z.object({
      accountId: idArg("Account"),
      date: dateArg(),
      description: z.string().min(1).max(300),
      amount: moneyArg("Signed amount"),
      category: z.string().max(80).optional(),
      kind: z.enum(TRANSACTION_KINDS).optional(),
    }),
    mutates: true,
    async execute(a, ctx) {
      return ctx.run(async (s) => {
        const cat = a.category ? await resolveCategory(s, a.category) : null;
        if (a.category && !cat) throw new ServiceError(await unknownCategory(s, a.category));
        const row = await createTransaction(
          s,
          { accountId: a.accountId, date: a.date, description: a.description, amountCents: toCents(a.amount), categoryId: cat?.category.id, kind: a.kind },
          "jarvis",
        );
        return {
          created: centsToDollarsDeep({ id: row!.id, date: row!.date, amountCents: row!.amountCents, kind: row!.kind }),
          viewAt: "/finances/transactions",
        };
      });
    },
  }),
  defineTool({
    name: "list_categories",
    description: "Spending/income categories (with parent groups).",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      const cats = await ctx.run((s) => listCategories(s));
      const name = new Map(cats.map((c) => [c.id, c.name]));
      return { categories: cats.map((c) => ({ name: c.name, kind: c.kind, parent: c.parentId ? name.get(c.parentId) : undefined })) };
    },
  }),
  defineTool({
    name: "budget_status",
    description:
      "Their monthly spending limits (what are my limits, how's my food limit): each limit with spent this month, left and days left, from the records. Say the numbers as given; never work them out.",
    schema: z.object({ month: dateArg("Any date in the month").optional() }),
    mutates: false,
    async execute(a, ctx) {
      const m = monthStart(a.month ?? ctx.today);
      const rows = await ctx.run((s) => budgetStatus(s, m));
      const daysLeft = m === monthStart(ctx.today) ? daysBetween(ctx.today, monthEnd(m)) + 1 : null;
      return centsToDollarsDeep({
        month: m.slice(0, 7),
        daysLeft,
        limits: rows.map((b) => ({
          category: b.categoryName,
          limitCents: b.limitCents,
          spentCents: b.spentCents,
          leftCents: Math.max(0, b.remainingCents),
          overCents: Math.max(0, -b.remainingCents),
        })),
        ...(rows.length ? {} : { note: "No limits set. They can set one by saying it, like keep food under $300 a month." }),
      });
    },
  }),
  defineTool({
    name: "set_budget",
    description:
      "Set or change a monthly spending limit for one of their categories (keep food under $300, eating out 150 a month). It holds this month and every month after until changed or removed. Use their words for the category; an unknown one saves nothing and lists theirs. Say it in one line with what it was before, if anything. Only when the person asked for that limit in this conversation; never one they didn't ask for, and never from a plan they haven't agreed to.",
    schema: z.object({
      category: z.string().min(1).max(80),
      monthlyLimit: moneyArg("Limit per month"),
    }),
    mutates: true,
    async execute(a, ctx) {
      return ctx.run(async (s) => {
        const cat = await resolveCategory(s, a.category);
        if (!cat) throw new ServiceError(await unknownCategory(s, a.category));
        const b = await setBudget(s, { month: ctx.today, categoryId: cat.category.id, limitCents: toCents(a.monthlyLimit) });
        return centsToDollarsDeep({
          saved: { category: cat.category.name, limitCents: b.limitCents, everyMonth: true, wasCents: b.previousCents },
          viewAt: "/money",
        });
      });
    },
  }),
  defineTool({
    name: "remove_budget",
    description:
      "End a monthly spending limit (stop the food limit, no more limit on shopping) from this month on. Earlier months keep theirs. Only when the person asked to end that limit in this conversation.",
    schema: z.object({ category: z.string().min(1).max(80) }),
    mutates: true,
    async execute(a, ctx) {
      return ctx.run(async (s) => {
        const cat = await resolveCategory(s, a.category);
        if (!cat) throw new ServiceError(await unknownCategory(s, a.category));
        const was = await removeBudget(s, { month: ctx.today, categoryId: cat.category.id });
        if (!was) return { removed: false, note: `${cat.category.name} has no limit to remove.` };
        return centsToDollarsDeep({ removed: { category: cat.category.name, wasCents: was.limitCents }, viewAt: "/money" });
      });
    },
  }),
  defineTool({
    name: "money_findings",
    description:
      "Scans their real bank feed for things they'd want to know: possible double charges, bank fees (overdraft, ATM, late), recurring charges and subscriptions found but not tracked, and charges that went up. Use it on your own whenever money comes up, and say what you found.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      return ctx.run(async (s) => {
        const [txns, recurring] = await series(
          () => queryAllTransactions(s, { from: addDaysStr(ctx.today, -400), to: ctx.today }),
          () => suggestRecurring(s, ctx.today),
        );
        const scan = scanTransactions(txns, ctx.today);
        return centsToDollarsDeep({
          period: `last 30 days to ${ctx.today}`,
          possibleDoubleCharges: scan.doubleCharges,
          bankFees: scan.fees,
          bankFeesTotalCents: scan.feesTotalCents,
          recurringNotTracked: recurring
            .filter((r) => r.latestAmountCents < 0)
            .map((r) => ({
              name: r.name,
              kind: r.kind,
              frequency: r.frequency,
              latestAmountCents: r.latestAmountCents,
              nextExpectedDate: r.nextExpectedDate,
              ...(r.variableAmount ? { amountVaries: true } : {}),
              // The latest change of price, from the first charge at the new one.
              ...(r.priceChange ? { priceChange: { fromCents: r.priceChange.fromCents, toCents: r.priceChange.toCents, since: r.priceChange.date } } : {}),
            })),
          viewAt: "/finances/transactions",
        });
      });
    },
  }),
  defineTool({
    name: "recurring_payments",
    description:
      "Tracked bills, subscriptions and recurring income, upcoming occurrences in the next 30 days, and newly detected recurring patterns not yet tracked.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      return ctx.run(async (s) => {
        const to = addDaysStr(ctx.today, 30);
        const [tracked, upcoming, detected] = await series(
          () => listRecurring(s),
          () => upcomingRecurring(s, ctx.today, to),
          () => suggestRecurring(s, ctx.today),
        );
        return centsToDollarsDeep({
          tracked: tracked.map((r) => ({
            id: r.id,
            name: r.name,
            amountCents: r.amountCents,
            frequency: r.frequency,
            nextDueDate: r.nextDueDate,
            kind: r.kind,
          })),
          upcoming30Days: upcoming,
          // Found in their transactions but not tracked yet: say these out loud and offer to track them.
          detectedNotTracked: detected.map((d) => ({
            name: d.name,
            kind: d.kind,
            frequency: d.frequency,
            latestAmountCents: d.latestAmountCents,
            ...(d.variableAmount ? { amountVaries: true, averageAmountCents: d.averageAmountCents } : {}),
            lastDate: d.lastDate,
            nextExpectedDate: d.nextExpectedDate,
            charges: d.occurrences,
          })),
        });
      });
    },
  }),
  defineTool({
    name: "check_affordability",
    description:
      "'Can I afford $X (by date)?': the verdict and the facts behind it. `verdict` is decided here from Available now (checking + cash, the number on Money) after the bills and usual spending to the date and the purchase: yes, only_with_savings (only by moving money from savings), no, or unknown (no accounts). " +
      "Say that verdict first, in plain words, with availableAfter; never recompute it, never turn a no into a yes, and never count savings, credit or future income as spendable. Then the one bill or number that makes it tight.",
    schema: z.object({
      amount: moneyArg("Purchase amount"),
      when: z
        .enum(AFFORD_WHEN)
        .optional()
        .describe('When it is spent, as they said it: "tonight" or "today" = today, "this weekend" = this_weekend, "this week", "this month"'),
      byDate: dateArg('Only for a specific date they named ("by the 20th"); otherwise use when').optional(),
    }),
    mutates: false,
    async execute(a, ctx) {
      // a phrase like "this weekend" becomes a date here, so the same question always covers the same days
      const by = a.when ? affordByDate(a.when, ctx.today) : a.byDate;
      return centsToDollarsDeep(await ctx.run((s) => affordability(s, toCents(a.amount), ctx.today, by)));
    },
  }),
  defineTool({
    name: "investment_holdings",
    description:
      "Investment accounts and any holdings on record (manual or synced). Holdings exist only if the user entered them or an investments-enabled integration synced them.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      return ctx.run(async (s) => {
        const accts = await listAccounts(s, { types: ["investment"] });
        const h = await s.tx.select().from(holdings).where(eq(holdings.userId, s.userId));
        return centsToDollarsDeep(
          {
            accounts: accts.map((a) => ({
              id: a.id,
              name: a.name,
              subtype: a.subtype,
              balanceCents: a.currentBalanceCents,
              source: a.source,
              asOf: a.balanceUpdatedAt,
            })),
            holdings: h.map((x) => ({
              accountId: x.accountId,
              symbol: x.symbol,
              name: x.name,
              quantity: Number(x.quantity),
              valueCents: x.valueCents,
              source: x.source,
              asOf: x.asOf,
            })),
            note: h.length ? undefined : "No holdings on record. Balances only.",
          },
          ctx.tz,
        );
      });
    },
  }),
];
