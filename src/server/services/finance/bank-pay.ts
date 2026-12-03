import { and, eq, gte, inArray, isNull, lte, type SQL } from "drizzle-orm";
import { addDaysStr, daysBetween } from "@/lib/dates";
import { personPaymentApp } from "@/lib/vendor";
import { categories, employers, paychecks, transactions } from "../../db/schema";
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
};
export type PayJob = { id: string; name: string };

const textOf = (t: Pick<PayDeposit, "merchantName" | "description">) => `${t.merchantName ?? ""} ${t.description}`;

/** Could this row be pay at all: money in, landed, not a person's payment, not a refund, and not put somewhere else by the person. */
export function couldBePay(t: PayDeposit, today: string): boolean {
  if (t.amountCents <= 0 || t.kind !== "income" || t.pending || t.excluded || t.date > today) return false;
  if (personPaymentApp(t.merchantName, t.description) || personPaymentApp(null, t.description) || NOT_PAY.test(textOf(t))) return false;
  return !t.categoryName || PAY_CATEGORIES.has(t.categoryName.trim().toLowerCase());
}

/** Whether the deposit says it's pay in its own words or category. */
const saysPay = (t: PayDeposit) => t.categoryName?.trim().toLowerCase() === "paycheck" || PAY_WORDS.test(textOf(t));

/** The jobs whose name this deposit carries: "same" ones first (an exact name), else the ones the name sits inside. */
function namedJobs(t: PayDeposit, jobs: PayJob[]): PayJob[] {
  const keys = merchantKeys(t);
  const hits = jobs.flatMap((j) => {
    const rel = nameRelation(trackedKeys({ name: j.name }), keys);
    return rel ? [{ j, rel }] : [];
  });
  const exact = hits.filter((h) => h.rel === "same");
  return (exact.length ? exact : hits).map((h) => h.j);
}

/**
 * The job a deposit is the paycheck of, or null (then it's income only, never a made-up job). A job matches by the employer's
 * name in the deposit. A name alone isn't pay (a refund, a friend who shares the name), so the deposit also needs the bank's
 * own words ("PAYROLL", "DIRECT DEP", the Paycheck category) or to repeat: another landed deposit from that name within
 * `LOOK_BACK_DAYS`. A payroll deposit that names no job ("ADP PAYROLL") goes to the job only when the person has exactly one.
 */
export function payJobFor(t: PayDeposit, all: PayDeposit[], jobs: PayJob[], today: string): PayJob | null {
  if (!couldBePay(t, today) || !jobs.length) return null;
  const named = namedJobs(t, jobs);
  if (named.length > 1) return null; // two jobs the name could be: never a guess
  if (named.length === 1) {
    const job = named[0];
    if (saysPay(t)) return job;
    const sameName = (o: PayDeposit) => o.id !== t.id && couldBePay(o, today) && namedJobs(o, jobs).some((j) => j.id === job.id);
    return all.some(sameName) ? job : null;
  }
  return saysPay(t) && jobs.length === 1 ? jobs[0] : null;
}

/**
 * Makes each recent pay deposit its job's paycheck: the amount that landed, its day, linked to the bank row. A paycheck the
 * person typed for the same job and amount within a few days is linked to the deposit instead of a second one being made, one
 * the person removed stays removed, and a linked one follows the deposit if the bank changes its amount or day. Safe to run again.
 * Returns how many paychecks it made or linked.
 */
export async function settleBankPay(scope: UserScope, today: string): Promise<number> {
  const jobs = await scope.tx
    .select({ id: employers.id, name: employers.name })
    .from(employers)
    .where(and(eq(employers.userId, scope.userId), isNull(employers.archivedAt)));
  if (!jobs.length) return 0;
  const rows = await scope.tx
    .select({
      id: transactions.id,
      date: transactions.date,
      amountCents: transactions.amountCents,
      kind: transactions.kind,
      pending: transactions.pending,
      excluded: transactions.excluded,
      merchantName: transactions.merchantName,
      description: transactions.description,
      categoryName: categories.name,
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(
      and(
        eq(transactions.userId, scope.userId),
        eq(transactions.source, "plaid"),
        gte(transactions.date, addDaysStr(today, -LOOK_BACK_DAYS)),
        lte(transactions.date, today),
        eq(transactions.kind, "income"),
      ),
    );
  const pay = rows.filter((t) => payJobFor(t, rows, jobs, today));
  const linked = await scope.tx
    .select()
    .from(paychecks)
    .where(and(eq(paychecks.userId, scope.userId), gte(paychecks.payDate, addDaysStr(today, -(LOOK_BACK_DAYS + ADOPT_DAYS)))));
  const byTxn = new Map(linked.flatMap((p) => (p.transactionId ? [[p.transactionId, p] as const] : [])));
  const loose = linked.filter((p) => !p.transactionId && !p.dismissedAt);
  let changed = 0;
  for (const t of pay) {
    const job = payJobFor(t, rows, jobs, today)!;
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

/**
 * The bank took these deposits away (removed by the bank, or their account is no longer shared): the paychecks it made from
 * them go too. `where` picks the bank rows; a paycheck typed by hand stays.
 */
export async function dropBankPay(scope: UserScope, where: SQL | undefined): Promise<void> {
  const gone = scope.tx
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.userId, scope.userId), where));
  await scope.tx.delete(paychecks).where(and(eq(paychecks.userId, scope.userId), eq(paychecks.source, "plaid"), inArray(paychecks.transactionId, gone)));
}
