import { formatCents } from "@/lib/money";
import type { PeriodKey } from "@/lib/periods";

/**
 * The picture on Transactions (owner's yes, 2026-12-06): what came in above the horizon with the skyling as the sun, what
 * was spent as its reflection below, and one plain line. The sun's height and the reflection's depth are a feeling, not a
 * chart: both numbers are always shown as text next to them. All of it is worked out here, never in the component.
 * Money is integer cents, income is counted only when it has landed (it is already a landed transaction), and moves
 * between their own accounts are not in either number (cashflowTotals leaves them out).
 */
export type CameAndWent = {
  /** The one plain line under the picture. */
  line: string;
  /** The small print under it. */
  note: string;
  /** 0 to 1: how high the sun stands. 0 means nothing came in and the sun stays at the horizon. */
  sun: number;
  /** 0 to 1: how deep the reflection goes. */
  depth: number;
  landed: boolean;
};

/** Whole dollars when it is $1 or more ("$899"), exact below that, so a small gap never reads as $0. */
function gap(cents: number): string {
  const c = Math.abs(cents);
  if (c < 100) return formatCents(c);
  return "$" + Math.round(c / 100).toLocaleString("en-US");
}

export function cameAndWent(input: {
  incomeCents: number;
  spentCents: number;
  periodKey: PeriodKey;
  periodLabel: string;
  hiddenCount?: number;
  filtered?: boolean;
}): CameAndWent {
  const income = Math.max(0, input.incomeCents);
  const spent = Math.max(0, input.spentCents);
  const top = Math.max(income, spent, 1);
  const sun = income === 0 ? 0 : Math.min(1, income / top);
  const depth = Math.min(1, spent / top);
  const hidden = input.hiddenCount ? ` · ${input.hiddenCount} hidden` : "";

  let line: string;
  if (income === 0) {
    line = input.filtered
      ? "Nothing came in for these filters."
      : input.periodKey === "month"
        ? "Nothing has landed yet this month."
        : input.periodKey === "last_month"
          ? "Nothing landed last month."
          : "Nothing landed in this time.";
  } else if (spent > income) line = `${gap(spent - income)} more went out than came in.`;
  else if (income > spent) line = `${gap(income - spent)} more came in than went out.`;
  else line = "The same came in as went out.";

  const tail = income === 0 && !input.filtered ? "Pay counts the day it lands, never before." : "Moves between your own accounts aren't counted.";
  return { line, note: `${input.filtered ? "Filtered. " : ""}${input.periodLabel}. ${tail}${hidden}`, sun, depth, landed: income > 0 };
}

/**
 * What went out on one day, by the same rules as the month's total (cashflow.ts): hidden rows and transfers are left out,
 * refunds and reimbursements take away from it. Zero or less means nothing went out that day.
 */
export function daySpent(rows: { amountCents: number; kind: string; excluded: boolean }[]): number {
  let out = 0;
  for (const t of rows) {
    if (t.excluded) continue;
    if (t.kind === "expense" || t.kind === "refund" || t.kind === "reimbursement") out -= t.amountCents;
  }
  return Math.max(0, out) || 0;
}
