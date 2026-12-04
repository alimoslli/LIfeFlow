import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { financialAccounts, financialGoals, transactions } from "../../db/schema";
import { resolveCategory } from "../../services/finance/categories";
import { applyRuleToPast, transactionsToReview } from "../../services/finance/categorize";
import { debtReport, emergencyFundPlan, planPaycheck, roundUps, subscriptionReport } from "../../services/finance/coach";
import { monthlyReport } from "../../services/finance/monthly-report";
import { budgetWarnings, cashForecast } from "../../services/finance/forecast";
import { contributeToGoal, goalTradeoff, goalsWithPlans } from "../../services/finance/goals";
import { GENERAL_INFO, investmentReport, LESSONS, projectInvesting } from "../../services/finance/investing";
import { createGoal, updateGoal } from "../../services/finance/planning";
import { applyBudgetPlan, BUDGET_METHODS, suggestBudgets } from "../../services/finance/smart-budgets";
import { TRANSACTION_KINDS, updateTransaction } from "../../services/finance/transactions";
import { notFound, ServiceError } from "../../services/errors";
import { moveToTrash } from "../../services/trash";
import { withPlaidSyncLock } from "../../db/job-lock";
import { BANK_UNAVAILABLE, listPlaidConnections, PlaidError, syncConnection } from "../../integrations/plaid";
import { centsToDollarsDeep } from "./finance";
import { billMoveDraft } from "../../services/drafts";
import { signName } from "./drafts";
import { dateArg, defineTool, idArg, moneyArg, toCents } from "../tool";

/**
 * The personal-finance coach. Every number comes from the user's records via
 * the finance services. Anything that changes an account, deletes money
 * records, or records money set aside waits for the user's Confirm.
 */

const usd = (dollars: number) => `$${dollars.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const PURPOSES = ["emergency", "travel", "car", "home", "debt", "investing", "education", "big_purchase", "other"] as const;

export const moneyCoachTools = [
  // Gamechanger 5 (owner, 2026-11-26): a bill due before the money comes in; a ready note, written by our code, never sent for them
  defineTool({
    name: "draft_bill_date_move",
    description:
      "Write a ready message asking a landlord or biller to move this month's due date to after the user's payday, from the real bill. Use when a bill lands before money comes in and they want to ask. Pass payday only as a date they told you or a deposit you can see; never guess one. Show the text exactly as returned so they can copy it; you never send it.",
    schema: z.object({
      billId: idArg("Bill (from recurring_payments)"),
      payday: z.string().max(40).optional().describe("When their money comes in, in plain words, only from them or a real deposit"),
    }),
    mutates: false,
    async execute(a, ctx) {
      const text = await ctx.run(async (s) => billMoveDraft(s, a.billId, { payday: a.payday, name: await signName(s) }));
      return { draft: text, note: "Show it exactly as written. You never send it." };
    },
  }),
  defineTool({
    name: "sync_bank_accounts",
    description:
      "Refresh the user's connected banks now (balances, transactions, holdings, card details) and report what changed. Only works for banks connected through Plaid; if none are connected, point them to Money, Accounts, Connect a bank.",
    schema: z.object({}),
    mutates: true,
    async execute(_a, ctx) {
      const items = await ctx.run((s) => listPlaidConnections(s));
      if (!items.length) return { connected: false, note: "No banks connected. The user can connect one on Money, Accounts." };
      const results = [];
      for (const i of items) {
        try {
          const run = await withPlaidSyncLock(i.id, (live) => syncConnection(ctx.userId, i.id, ctx.tz, undefined, { live }), { live: true, maxMs: 300_000 });
          // Skipped = another sync of this bank is already running and brings the data; say so instead of failing.
          results.push(run.skipped ? { bank: i.displayName, ok: true, alreadySyncing: true } : { bank: i.displayName, ok: true, ...run.value });
        } catch (e) {
          // Plaid's messages are already plain words; anything else is logged here and never reaches the model.
          if (!(e instanceof PlaidError)) console.error("[sync_bank_accounts]", e);
          results.push({
            bank: i.displayName,
            ok: false,
            error: e instanceof PlaidError ? e.message : BANK_UNAVAILABLE,
            needsReconnect: e instanceof PlaidError && e.reauth,
          });
        }
      }
      return { results, viewAt: "/finances/accounts" };
    },
  }),
  defineTool({
    name: "cash_forecast",
    description:
      "Day-by-day checking balance projection with known bills and typical spending, with and without expected pay. Warns before an overdraft or a bill that may not be covered.",
    schema: z.object({ days: z.number().int().min(7).max(90).default(30) }),
    mutates: false,
    async execute({ days }, ctx) {
      const f = await ctx.run((s) => cashForecast(s, ctx.today, days));
      // Weekly points are enough for the model; the page shows every day.
      return centsToDollarsDeep({ ...f, points: f.points.filter((_, i) => i % 7 === 0 || i === f.points.length - 1), viewAt: "/money" });
    },
  }),
  defineTool({
    name: "budget_check",
    description:
      "Every budget this month with its pace: on track, heading over (projected), or over, plus a specific fix such as which purchases to skip. Use for 'am I on track' and to warn early.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      const w = await ctx.run((s) => budgetWarnings(s, ctx.today));
      return centsToDollarsDeep({
        budgets: w.map(({ childIds: _c, color: _co, ...b }) => b),
        viewAt: "/money",
      });
    },
  }),
  defineTool({
    name: "suggest_budgets",
    description:
      "Build a budget plan from the user's last 3 full months: 'history' (recent averages), '50_30_20' (needs/wants/savings from income), or 'zero_based' (every dollar assigned). Show the plan and ask before applying; say the limits carry on every month until they're changed or removed.",
    schema: z.object({ method: z.enum(BUDGET_METHODS).default("history") }),
    mutates: false,
    async execute({ method }, ctx) {
      return centsToDollarsDeep(await ctx.run((s) => suggestBudgets(s, ctx.today, method)));
    },
  }),
  defineTool({
    name: "apply_budget_plan",
    description:
      "Save budget lines as standing monthly limits from that month on, carrying on every month until changed or removed (only after the user agreed to a plan from suggest_budgets in this conversation; never a limit they didn't agree to). Lines use category names and monthly dollars.",
    schema: z.object({
      month: dateArg("Any date in the month").optional(),
      lines: z
        .array(z.object({ category: z.string().min(1).max(80), monthlyLimit: moneyArg("Limit") }))
        .min(1)
        .max(40),
    }),
    mutates: true,
    async execute(a, ctx) {
      return ctx.run(async (s) => {
        const lines = [];
        for (const l of a.lines) {
          const c = await resolveCategory(s, l.category);
          if (!c) throw new ServiceError(`No category named "${l.category}". Use list_categories.`);
          lines.push({ categoryId: c.category.id, limitCents: toCents(l.monthlyLimit) });
        }
        const r = await applyBudgetPlan(s, { month: a.month ?? ctx.today, lines });
        return { saved: r.saved, everyMonth: true, note: "These limits carry on every month until changed or removed.", viewAt: "/money" };
      });
    },
  }),
  defineTool({
    name: "transactions_to_review",
    description:
      "Transactions you're not sure about: no category, money in filed as spending, or money out filed as income, each with your best guess. Show them as a short numbered list and ask the user to confirm or correct in their own words.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      const r = await ctx.run((s) => transactionsToReview(s, ctx.today, 12));
      return centsToDollarsDeep({ ...r, viewAt: "/finances/transactions" });
    },
  }),
  defineTool({
    name: "categorize_transactions",
    description:
      'Set categories for several transactions at once, from the user\'s reply to your list ("1 groceries, 3 rent, the rest are right" → one entry per transaction, using your best guess for the ones they accepted). Learns each merchant so future charges follow, and fixes earlier ones from the same merchant.',
    schema: z.object({
      items: z
        .array(z.object({ id: idArg("Transaction"), category: z.string().min(1).max(80), kind: z.enum(TRANSACTION_KINDS).optional() }))
        .min(1)
        .max(25),
    }),
    mutates: true,
    async execute(a, ctx) {
      return ctx.run(async (s) => {
        const done: { description: string; category: string }[] = [];
        const failed: { id: string; reason: string }[] = [];
        let pastUpdated = 0;
        for (const it of a.items) {
          const c = await resolveCategory(s, it.category);
          if (!c) {
            failed.push({ id: it.id, reason: `No category named "${it.category}". Use list_categories.` });
            continue;
          }
          const row = await updateTransaction(s, it.id, { categoryId: c.category.id, kind: it.kind }, { learn: true });
          if (row.learnedRule) pastUpdated += await applyRuleToPast(s, row.learnedRule.id);
          done.push({ description: row.merchantName || row.description, category: c.category.name });
        }
        return { updated: done, failed, earlierFromSameMerchantsUpdated: pastUpdated, viewAt: "/finances/transactions" };
      });
    },
  }),
  defineTool({
    name: "recategorize_transaction",
    description:
      "Change a transaction's category (and optionally its type). LifeFlow learns the merchant as a rule for future transactions. Set applyToPast to also fix earlier transactions from the same merchant.",
    schema: z.object({
      id: idArg("Transaction"),
      category: z.string().min(1).max(80),
      kind: z.enum(TRANSACTION_KINDS).optional(),
      applyToPast: z.boolean().default(false),
    }),
    mutates: true,
    async execute(a, ctx) {
      return ctx.run(async (s) => {
        const c = await resolveCategory(s, a.category);
        if (!c) throw new ServiceError(`No category named "${a.category}". Use list_categories.`);
        const row = await updateTransaction(s, a.id, { categoryId: c.category.id, kind: a.kind }, { learn: true });
        const past = a.applyToPast && row.learnedRule ? await applyRuleToPast(s, row.learnedRule.id) : 0;
        return {
          updated: { id: row.id, description: row.description, category: c.category.name, kind: row.kind },
          ruleLearned: row.learnedRule ? `Future ${row.learnedRule.merchant} transactions will be ${c.category.name}.` : null,
          pastUpdated: past,
          pastNotUpdated: !a.applyToPast ? (row.learnedRule?.othersToUpdate ?? 0) : 0,
          viewAt: "/finances/transactions",
        };
      });
    },
  }),
  defineTool({
    name: "edit_transaction",
    description: "Change a transaction's note, merchant name, or whether it's hidden from totals. Use recategorize_transaction for categories.",
    schema: z.object({
      id: idArg("Transaction"),
      notes: z.string().max(2000).optional(),
      merchantName: z.string().max(200).optional(),
      hidden: z.boolean().optional(),
    }),
    mutates: true,
    async execute(a, ctx) {
      const row = await ctx.run((s) => updateTransaction(s, a.id, { notes: a.notes, merchantName: a.merchantName, excluded: a.hidden }));
      return { updated: { id: row.id, description: row.description, notes: row.notes, hidden: row.excluded }, viewAt: "/finances/transactions" };
    },
  }),
  defineTool({
    name: "delete_transaction",
    description: "Delete a manually entered or imported transaction (synced bank transactions can only be hidden). Requires the user's confirmation.",
    schema: z.object({ id: idArg("Transaction") }),
    mutates: true,
    async confirm({ id }, ctx) {
      const t = await ctx.run(async (s) => {
        const [row] = await s.tx
          .select()
          .from(transactions)
          .where(and(eq(transactions.id, id), eq(transactions.userId, s.userId)));
        if (!row) throw notFound("Transaction");
        return row;
      });
      return `Delete "${t.description}" (${usd(t.amountCents / 100)}) from ${t.date}?`;
    },
    async execute({ id }, ctx) {
      await ctx.run((s) => moveToTrash(s, "transaction", id));
      return { deleted: id, viewAt: "/finances/transactions" };
    },
  }),
  defineTool({
    name: "list_goals",
    description: "The user's goals with saved amount, monthly pace, projected finish date, whether they're on track, and any milestone to celebrate.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      const g = await ctx.run((s) => goalsWithPlans(s, ctx.today));
      return centsToDollarsDeep({ goals: g.map(({ recentContributions: _r, userId: _u, ...x }) => x), viewAt: "/goals" });
    },
  }),
  defineTool({
    name: "create_goal",
    description:
      "Create a savings, debt or investing goal (emergency fund, travel, car, apartment, laptop...). Ask for the target and date if unknown; a monthly plan helps the projection.",
    schema: z.object({
      name: z.string().min(1).max(120),
      target: moneyArg("Target amount"),
      targetDate: dateArg().optional(),
      monthlyPlan: moneyArg("How much they plan to put in each month").optional(),
      alreadySaved: moneyArg("Already saved").optional(),
      purpose: z.enum(PURPOSES).default("other"),
      kind: z.enum(["savings", "debt", "investment"]).default("savings"),
    }),
    mutates: true,
    async execute(a, ctx) {
      const g = await ctx.run((s) =>
        createGoal(s, {
          name: a.name,
          targetCents: toCents(a.target),
          targetDate: a.targetDate,
          monthlyPlanCents: a.monthlyPlan != null ? toCents(a.monthlyPlan) : null,
          savedCents: a.alreadySaved ? toCents(a.alreadySaved) : 0,
          purpose: a.purpose,
          kind: a.kind,
        }),
      );
      return centsToDollarsDeep({
        created: { id: g.id, name: g.name, targetCents: g.targetCents, targetDate: g.targetDate, monthlyPlanCents: g.monthlyPlanCents },
        viewAt: "/goals",
      });
    },
  }),
  defineTool({
    name: "update_goal",
    description: "Change a goal's name, target, date or monthly plan, or mark it achieved/archived.",
    schema: z.object({
      id: idArg("Goal"),
      name: z.string().min(1).max(120).optional(),
      target: moneyArg("Target").optional(),
      targetDate: dateArg().nullable().optional(),
      monthlyPlan: moneyArg("Monthly plan").nullable().optional(),
      status: z.enum(["active", "achieved", "archived"]).optional(),
    }),
    mutates: true,
    async execute(a, ctx) {
      const g = await ctx.run((s) =>
        updateGoal(s, a.id, {
          name: a.name,
          ...(a.target != null && { targetCents: toCents(a.target) }),
          ...(a.targetDate !== undefined && { targetDate: a.targetDate }),
          ...(a.monthlyPlan !== undefined && { monthlyPlanCents: a.monthlyPlan == null ? null : toCents(a.monthlyPlan) }),
          status: a.status,
        }),
      );
      return centsToDollarsDeep({
        updated: { id: g.id, name: g.name, targetCents: g.targetCents, targetDate: g.targetDate, monthlyPlanCents: g.monthlyPlanCents, status: g.status },
        viewAt: "/goals",
      });
    },
  }),
  defineTool({
    name: "delete_goal",
    description: "Delete a goal and its contribution history. Requires the user's confirmation.",
    schema: z.object({ id: idArg("Goal") }),
    mutates: true,
    async confirm({ id }, ctx) {
      const [g] = await ctx.run((s) =>
        s.tx
          .select()
          .from(financialGoals)
          .where(and(eq(financialGoals.id, id), eq(financialGoals.userId, s.userId))),
      );
      if (!g) throw notFound("Goal");
      return `Delete the goal "${g.name}" and its history?`;
    },
    async execute({ id }, ctx) {
      const g = await ctx.run((s) => moveToTrash(s, "goal", id));
      return { deleted: g.label, restorableFromTrash: true, viewAt: "/goals" };
    },
  }),
  defineTool({
    name: "contribute_to_goal",
    description:
      "Record money the user set aside for a goal ('move $50 to my savings goal'). LifeFlow records it; it does not move money between banks, so remind them to make the transfer themselves if they haven't. Requires confirmation. Negative amounts record a withdrawal.",
    schema: z.object({ goalId: idArg("Goal"), amount: moneyArg("Amount set aside"), date: dateArg().optional(), note: z.string().max(300).optional() }),
    mutates: true,
    async confirm(a, ctx) {
      const [g] = await ctx.run((s) =>
        s.tx
          .select()
          .from(financialGoals)
          .where(and(eq(financialGoals.id, a.goalId), eq(financialGoals.userId, s.userId))),
      );
      if (!g) throw notFound("Goal");
      return a.amount >= 0 ? `Record ${usd(a.amount)} set aside for "${g.name}"?` : `Record a ${usd(-a.amount)} withdrawal from "${g.name}"?`;
    },
    async execute(a, ctx) {
      const r = await ctx.run((s) =>
        contributeToGoal(s, { goalId: a.goalId, amountCents: toCents(a.amount), date: a.date ?? ctx.today, note: a.note }, "jarvis"),
      );
      return centsToDollarsDeep({
        recorded: { amountCents: r.contribution.amountCents, date: r.contribution.date },
        savedCents: r.savedCents,
        targetCents: r.targetCents,
        achieved: r.achieved,
        note: "Recorded in LifeFlow. No money was moved between accounts.",
        viewAt: "/goals",
      });
    },
  }),
  defineTool({
    name: "goal_tradeoff",
    description:
      "How much sooner a goal finishes if the user puts in more each month (e.g. 'cutting $60 a month on dining gets you to Japan 3 months sooner').",
    schema: z.object({ goalId: idArg("Goal"), extraMonthly: moneyArg("Extra per month (negative for less)") }),
    mutates: false,
    async execute(a, ctx) {
      const goals = await ctx.run((s) => goalsWithPlans(s, ctx.today));
      const g = goals.find((x) => x.id === a.goalId);
      if (!g) throw notFound("Goal");
      return centsToDollarsDeep({
        goal: g.name,
        currentMonthlyCents: g.monthlyPaceCents,
        extraMonthlyCents: toCents(a.extraMonthly),
        ...goalTradeoff(g, g.monthlyPaceCents, toCents(a.extraMonthly)),
      });
    },
  }),
  defineTool({
    name: "plan_paycheck",
    description: "Split a paycheck across bills due before the next one, budgets for that stretch, goal plans and savings, and show what's free to spend.",
    schema: z.object({
      amount: moneyArg("Paycheck amount"),
      nextPayDate: dateArg("Date of the following paycheck").optional(),
      savingsPercent: z.number().min(0).max(80).optional(),
    }),
    mutates: false,
    async execute(a, ctx) {
      return centsToDollarsDeep(
        await ctx.run((s) => planPaycheck(s, ctx.today, toCents(a.amount), { nextPayDate: a.nextPayDate, savingsPercent: a.savingsPercent })),
      );
    },
  }),
  defineTool({
    name: "find_subscriptions",
    description:
      "Recurring charges with yearly cost, the subscriptions' total a month and a year (subscriptionsMonthly, subscriptionsYearly) and how many there are (subscriptionCount), price increases, overlapping services and student plans to check. Quote the totals and the count as given, never add them up yourself. Suggest what to cancel based on use, never decide for them.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      const r = await ctx.run((s) => subscriptionReport(s, ctx.today));
      return centsToDollarsDeep({ ...r, items: r.items.map(({ merchantKey: _m, ...i }) => i), viewAt: "/finances/bills" });
    },
  }),
  defineTool({
    name: "debt_plan",
    description:
      "Debts with rates and minimums, credit utilization, avalanche and snowball order, a payoff timeline with an optional extra monthly payment, and credit basics.",
    schema: z.object({ extraMonthly: moneyArg("Extra paid toward debt each month").optional() }),
    mutates: false,
    async execute(a, ctx) {
      return centsToDollarsDeep(await ctx.run((s) => debtReport(s, ctx.today, a.extraMonthly ? toCents(a.extraMonthly) : 0)));
    },
  }),
  defineTool({
    name: "update_account_details",
    description:
      "Update an account's balance, credit limit, interest rate (APR %), minimum payment or next due date. Changing accounts requires the user's confirmation.",
    schema: z.object({
      id: idArg("Account"),
      balance: moneyArg("Current balance (amount owed for cards/loans)").optional(),
      creditLimit: moneyArg("Credit limit").optional(),
      aprPercent: z.number().min(0).max(100).optional(),
      minimumPayment: moneyArg("Minimum payment").optional(),
      nextDueDate: dateArg().optional(),
    }),
    mutates: true,
    async confirm(a, ctx) {
      const [acct] = await ctx.run((s) =>
        s.tx
          .select()
          .from(financialAccounts)
          .where(and(eq(financialAccounts.id, a.id), eq(financialAccounts.userId, s.userId))),
      );
      if (!acct) throw notFound("Account");
      const parts = [
        a.balance != null && `balance ${usd(a.balance)}`,
        a.creditLimit != null && `limit ${usd(a.creditLimit)}`,
        a.aprPercent != null && `APR ${a.aprPercent}%`,
        a.minimumPayment != null && `minimum ${usd(a.minimumPayment)}`,
        a.nextDueDate && `due ${a.nextDueDate}`,
      ].filter(Boolean);
      return `Update ${acct.name}: ${parts.join(", ")}?`;
    },
    async execute(a, ctx) {
      const row = await ctx.run(async (s) => {
        const [r] = await s.tx
          .update(financialAccounts)
          .set({
            ...(a.balance != null && { currentBalanceCents: toCents(a.balance), balanceUpdatedAt: new Date() }),
            ...(a.creditLimit != null && { creditLimitCents: toCents(a.creditLimit) }),
            ...(a.aprPercent != null && { aprBps: Math.round(a.aprPercent * 100) }),
            ...(a.minimumPayment != null && { minPaymentCents: toCents(a.minimumPayment) }),
            ...(a.nextDueDate && { nextPaymentDueDate: a.nextDueDate }),
          })
          .where(and(eq(financialAccounts.id, a.id), eq(financialAccounts.userId, s.userId), eq(financialAccounts.source, "manual")))
          .returning();
        if (!r) throw new ServiceError("Account not found, or it's synced from a bank (its balance updates automatically).");
        return r;
      });
      return centsToDollarsDeep({
        updated: { id: row.id, name: row.name, currentBalanceCents: row.currentBalanceCents, aprPercent: row.aprBps != null ? row.aprBps / 100 : null },
        viewAt: "/finances/accounts",
      });
    },
  }),
  defineTool({
    name: "emergency_fund_plan",
    description:
      "Essential monthly costs from real spending, a 3-month emergency fund target, how much is covered, the monthly amount to finish in a year, savings challenges, and last month's round-up total.",
    schema: z.object({ months: z.number().int().min(1).max(12).default(3) }),
    mutates: false,
    async execute({ months }, ctx) {
      return centsToDollarsDeep(await ctx.run(async (s) => ({ ...(await emergencyFundPlan(s, ctx.today, months)), roundUps: await roundUps(s, ctx.today) })));
    },
  }),
  defineTool({
    name: "investment_overview",
    description: `Holdings, allocation, return, concentration, fund fees and plain-language notes. ${GENERAL_INFO} Never recommend buying or selling a specific security.`,
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      return centsToDollarsDeep({ ...(await ctx.run((s) => investmentReport(s))), viewAt: "/finances/accounts#investments" });
    },
  }),
  defineTool({
    name: "investing_projection",
    description:
      "Compound growth of a starting amount plus a monthly contribution over N years at a range of assumed returns (e.g. '$100 a month from age 20'). Always present the rates as assumptions.",
    schema: z.object({
      start: moneyArg("Starting amount").default(0),
      monthly: moneyArg("Monthly contribution"),
      years: z.number().int().min(1).max(60),
      ratesPercent: z.array(z.number().min(0).max(15)).max(4).optional(),
    }),
    mutates: false,
    async execute(a) {
      return centsToDollarsDeep(
        projectInvesting({ startCents: toCents(a.start), monthlyCents: toCents(a.monthly), years: a.years, ratesPercent: a.ratesPercent }),
      );
    },
  }),
  defineTool({
    name: "monthly_money_report",
    description:
      "A month's money report: income, spending, amount saved and savings rate, top categories vs the month before, budgets, goals and net worth change. Defaults to last month.",
    schema: z.object({
      month: z
        .string()
        .regex(/^\d{4}-\d{2}$/)
        .optional()
        .describe("YYYY-MM"),
    }),
    mutates: false,
    async execute(a, ctx) {
      return centsToDollarsDeep({ ...(await ctx.run((s) => monthlyReport(s, ctx.today, a.month ? `${a.month}-01` : undefined))), viewAt: "/money" });
    },
  }),
  defineTool({
    name: "money_lesson",
    description:
      "A short plain-language lesson (compounding, index funds, risk, Roth IRA, fees, emergency fund, credit utilization, 50/30/20). Tie it to the user's own numbers when you can.",
    schema: z.object({ topic: z.enum(LESSONS.map((l) => l.id) as [string, ...string[]]) }),
    mutates: false,
    async execute({ topic }) {
      const l = LESSONS.find((x) => x.id === topic)!;
      return { ...l, disclaimer: GENERAL_INFO };
    },
  }),
];
