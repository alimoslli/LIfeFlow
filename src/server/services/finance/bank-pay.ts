import { and, eq, gte, inArray, isNotNull, isNull, lte, or, type SQL } from "drizzle-orm";
import { addDaysStr, daysBetween } from "@/lib/dates";
import { personPaymentApp } from "@/lib/vendor";
import { categories, employers, financialAccounts, paychecks, transactions } from "../../db/schema";
import type { UserScope } from "../../db/with-user";
import { nameRelation, trackedKeys } from "./bill-match";
import { merchantKeys } from "./recurring-detect";

/**
 * A bank deposit that is the person's pay lands as that job's paycheck by itself (owner, 2026-12-03). Only real, posted
 * money: a deposit that has landed (never pending, never in the future) is recorded as it came, net, with no gross, no hours
 * and no guess about the next one (hourly pay is never predicted). A deposit no job matches stays income only.
 */

/** How far back each sync looks. */
const LOOK_BACK_DAYS = 90;
/** A hand-typed paycheck for the same job and the same amount this close to the deposit is that deposit, not a second one. */
const ADOPT_DAYS = 4;

/** Words a bank puts on pay. */
const PAY_WORDS = /\b(?:payroll|paycheck|pay check|salary|wages|direct dep(?:osit)?|dir dep)\b/i;
/** Money that came back or was corrected is never pay, even from the employer's own name (a refund from Target, where she works). */
const NOT_PAY = /\b(?:refund|return(?:ed)?|reversal|reversed|cash ?back|reimburs\w*|rebate|adjustment|dispute|chargeback|interest)\b/i;
/** Category names a pay deposit may carry (the bank's own call or none); anything else the person or a rule chose is left alone. */
const PAY_CATEGORIES = new Set(["paycheck", "side income"]);
/** The shortest employer name matched by name: a one- or two-letter name sits inside too many lines. */
const MIN_NAME_LENGTH = 3;

export type PayDeposit = {
  id: string;
  date: string;
  amountCents: number;
  kind: string;
  pending: boolean;
  excluded: boolean;
  merchantName: string | null;
  description: string;
  categoryName: string | null;
  /** The account it landed in: pay lands in a bank account, never on a card (a card credit is a refund or a return). */
  accountType: string;
};
export type PayJob = { id: string; name: string };
/** The merchant keys of what the person buys, so a store they shop at isn't mistaken for their employer. */
export type SpendKeys = string[][];

const textOf = (t: Pick<PayDeposit, "merchantName" | "description">) => `${t.merchantName ?? ""} ${t.description}`;

/** Could this row be pay at all: money in a bank account, landed, not a person's payment, not a refund, and not put somewhere else by the person. */
export function couldBePay(t: PayDeposit, today: string): boolean {
  if (t.amountCents <= 0 || t.kind !== "income" || t.pending || t.excluded || t.date > today || t.accountType !== "depository") return false;
  if (personPaymentApp(t.merchantName, t.description) || personPaymentApp(null, t.description) || NOT_PAY.test(textOf(t))) return false;
  return !t.categoryName || PAY_CATEGORIES.has(t.categoryName.trim().toLowerCase());
}

/** Whether the deposit says it's pay in its own words or category. */
const saysPay = (t: PayDeposit) => t.categoryName?.trim().toLowerCase() === "paycheck" || PAY_WORDS.test(textOf(t));

/** The jobs whose name this deposit carries: "same" ones first (an exact name), else the ones the name sits inside. */
function namedJobs(t: PayDeposit, jobs: PayJob[]): PayJob[] {
  const keys = merchantKeys(t);
  const hits = jobs.flatMap((j) => {
    if (j.name.trim().length < MIN_NAME_LENGTH) return [];
    const rel = nameRelation(trackedKeys({ name: j.name }), keys);
    return rel ? [{ j, rel }] : [];
  });
  const exact = hits.filter((h) => h.rel === "same");
  return (exact.length ? exact : hits).map((h) => h.j);
}

/** Days roughly a week, two weeks, twice a month or a month apart (a day or two of slack for weekends and holidays). */
export function regularCadence(dates: string[]): boolean {
  const days = [...new Set(dates)].sort();
  if (days.length < 2) return false;
  const near = (g: number) => [7, 14, 15, 16].some((c) => Math.abs(g - c) <= 2) || (g >= 28 && g <= 32);
  return days.slice(1).every((d, i) => near(daysBetween(days[i], d)));
}

/** Amounts within 15% of each other (a salary or a steady run of shifts; never a pile of different refunds). */
export function similarAmounts(cents: number[]): boolean {
  return cents.length >= 2 && Math.max(...cents) <= Math.min(...cents) * 1.15;
}

/**
 * The job a deposit is the paycheck of, or null (then it's income only, never a made-up job). A job matches by the employer's
 * name in the deposit. A name alone isn't pay (a refund, a card credit, a friend who shares the name), so the deposit also needs
 * the bank's own words ("PAYROLL", "DIRECT DEP", the Paycheck category), or all of: it landed in a bank account, it repeats
 * (other landed deposits under that name within `LOOK_BACK_DAYS`) at similar amounts or a regular pay cadence, and the person
 * doesn't also spend at that name. In doubt it stays income only. A payroll deposit that names no job ("ADP PAYROLL") goes to
 * the job only when the person has exactly one.
 */
export function payJobFor(t: PayDeposit, all: PayDeposit[], jobs: PayJob[], today: string, spend: SpendKeys = []): PayJob | null {
  if (!couldBePay(t, today) || !jobs.length) return null;
  const named = namedJobs(t, jobs);
  if (named.length > 1) return null; // two jobs the name could be: never a guess
  if (named.length === 1) {
    const job = named[0];
    if (saysPay(t)) return job;
    const jobKeys = trackedKeys({ name: job.name });
    if (spend.some((k) => nameRelation(jobKeys, k))) return null; // they shop there too: a card credit or a return, not pay
    const same = all.filter((o) => o.id !== t.id && couldBePay(o, today) && namedJobs(o, jobs).some((j) => j.id === job.id));
    same.push(t);
    if (same.length < 2) return null;
    return similarAmounts(same.map((o) => o.amountCents)) || regularCadence(same.map((o) => o.date)) ? job : null;
  }
  return saysPay(t) && jobs.length === 1 ? jobs[0] : null;
}

const depositColumns = {
  id: transactions.id,
  date: transactions.date,
  amountCents: transactions.amountCents,
  kind: transactions.kind,
  pending: transactions.pending,
  excluded: transactions.excluded,
  merchantName: transactions.merchantName,
  description: transactions.description,
  categoryName: categories.name,
  accountType: financialAccounts.type,
};

/**
 * Makes each recent pay deposit its job's paycheck: the amount that landed, its day, linked to the bank row. A paycheck the
 * person typed for the same job and amount within a few days is linked to the deposit instead of a second one being made, and
 * a paycheck the person removed (made or typed, once linked to a deposit) stays removed for good. A bank-made paycheck follows
 * its deposit if the bank changes its amount or day, and goes when the deposit stops qualifying (re-categorized, excluded, made a
 * transfer); a typed or adopted one stays. Safe to run again. Returns how many paychecks it made, linked, changed or took away.
 */
export async function settleBankPay(scope: UserScope, today: string): Promise<number> {
  let changed = await retireBankPay(scope, today);
  const jobs = await scope.tx
    .select({ id: employers.id, name: employers.name })
    .from(employers)
    .where(and(eq(employers.userId, scope.userId), isNull(employers.archivedAt)));
  if (!jobs.length) return changed;
  const inWindow = and(
    eq(transactions.userId, scope.userId),
    eq(transactions.source, "plaid"),
    gte(transactions.date, addDaysStr(today, -LOOK_BACK_DAYS)),
    lte(transactions.date, today),
  );
  const rows = await scope.tx
    .select(depositColumns)
    .from(transactions)
    .innerJoin(financialAccounts, eq(financialAccounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(inWindow, eq(transactions.kind, "income")));
  const spent = await scope.tx
    .select({ merchantName: transactions.merchantName, description: transactions.description })
    .from(transactions)
    .where(and(inWindow, eq(transactions.kind, "expense")));
  const spend: SpendKeys = spent.map((t) => merchantKeys(t));
  const pay = rows.flatMap((t) => {
    const job = payJobFor(t, rows, jobs, today, spend);
    return job ? [{ t, job }] : [];
  });
  // by the deposit a paycheck is linked to (never by date: a removed one stays removed whatever its age), plus the typed ones nothing is linked to yet
  const linked = await scope.tx
    .select()
    .from(paychecks)
    .where(
      and(
        eq(paychecks.userId, scope.userId),
        or(
          pay.length
            ? inArray(
                paychecks.transactionId,
                pay.map((x) => x.t.id),
              )
            : undefined,
          and(isNull(paychecks.transactionId), gte(paychecks.payDate, addDaysStr(today, -(LOOK_BACK_DAYS + ADOPT_DAYS)))),
        ),
      ),
    );
  const byTxn = new Map(linked.flatMap((p) => (p.transactionId ? [[p.transactionId, p] as const] : [])));
  const loose = linked.filter((p) => !p.transactionId && !p.dismissedAt);
  // removed notes whose deposit is gone from the bank rows (an account turned off and on brings its deposits back under new ids): the same
  // deposit (job, amount, near day) is recognised again and stays removed
  const removed = await scope.tx
    .select()
    .from(paychecks)
    .where(and(eq(paychecks.userId, scope.userId), isNotNull(paychecks.dismissedAt), isNull(paychecks.transactionId)));
  for (const { t, job } of pay) {
    const have = byTxn.get(t.id);
    if (have) {
      // the bank changed the amount or day of a deposit that already is a paycheck: the paycheck follows it (never one the person removed)
      if (have.source === "plaid" && !have.dismissedAt && (have.netCents !== t.amountCents || have.payDate !== t.date)) {
        await scope.tx
          .update(paychecks)
          .set({ netCents: t.amountCents, payDate: t.date })
          .where(and(eq(paychecks.id, have.id), eq(paychecks.userId, scope.userId)));
        changed++;
      }
      continue;
    }
    const again = removed.find((p) => p.employerId === job.id && p.netCents === t.amountCents && Math.abs(daysBetween(p.payDate, t.date)) <= ADOPT_DAYS);
    if (again) {
      removed.splice(removed.indexOf(again), 1);
      await scope.tx
        .update(paychecks)
        .set({ transactionId: t.id })
        .where(and(eq(paychecks.id, again.id), eq(paychecks.userId, scope.userId)));
      continue;
    }
    const typed = loose.find((p) => p.employerId === job.id && p.netCents === t.amountCents && Math.abs(daysBetween(p.payDate, t.date)) <= ADOPT_DAYS);
    if (typed) {
      loose.splice(loose.indexOf(typed), 1);
      await scope.tx
        .update(paychecks)
        .set({ transactionId: t.id })
        .where(and(eq(paychecks.id, typed.id), eq(paychecks.userId, scope.userId)));
      changed++;
      continue;
    }
    await scope.tx
      .insert(paychecks)
      .values({ userId: scope.userId, employerId: job.id, payDate: t.date, netCents: t.amountCents, transactionId: t.id, source: "plaid" });
    changed++;
  }
  return changed;
}

/** A paycheck the bank made whose deposit no longer qualifies (re-categorized, excluded, a transfer now) goes. Typed and adopted ones stay. */
async function retireBankPay(scope: UserScope, today: string): Promise<number> {
  const made = await scope.tx
    .select({ id: paychecks.id, t: depositColumns })
    .from(paychecks)
    .innerJoin(transactions, eq(transactions.id, paychecks.transactionId))
    .innerJoin(financialAccounts, eq(financialAccounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(eq(paychecks.userId, scope.userId), eq(paychecks.source, "plaid"), isNull(paychecks.dismissedAt)));
  const gone = made.filter((m) => !couldBePay(m.t, today)).map((m) => m.id);
  if (gone.length) await scope.tx.delete(paychecks).where(and(eq(paychecks.userId, scope.userId), inArray(paychecks.id, gone)));
  return gone.length;
}

/**
 * The bank took these deposits away (removed by the bank, or their account is no longer shared): the paychecks it made from
 * them go too. `where` picks the bank rows; a paycheck typed by hand stays, and so does a removed note (it is how the same deposit
 * is recognised if it comes back).
 */
export async function dropBankPay(scope: UserScope, where: SQL | undefined): Promise<void> {
  const gone = scope.tx
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.userId, scope.userId), where));
  await scope.tx
    .delete(paychecks)
    .where(and(eq(paychecks.userId, scope.userId), eq(paychecks.source, "plaid"), isNull(paychecks.dismissedAt), inArray(paychecks.transactionId, gone)));
}
