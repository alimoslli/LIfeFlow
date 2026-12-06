import { personPaymentApp } from "@/lib/vendor";
import { moneyGate } from "@/app/(app)/money-gate";
import type { Metadata } from "next";
import Link from "next/link";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { ActionButton, ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Card, EmptyState, Money, SourceBadge } from "@/components/ui/surface";
import { daysBetween, formatDateStr, isValidDateStr, todayIn } from "@/lib/dates";
import { PERIOD_KEYS, PERIOD_NAMES, resolvePeriod } from "@/lib/periods";
import { cn } from "@/lib/utils";
import { withCurrentUser } from "@/server/auth/current-user";
import { series } from "@/server/db/series";
import { listAccounts } from "@/server/services/finance/accounts";
import { listCategories } from "@/server/services/finance/categories";
import { TRANSACTION_KINDS, queryTransactions } from "@/server/services/finance/transactions";
import { cashflowTotals } from "@/server/services/finance/totals";
import {
  applyRuleAction,
  createTransactionAction,
  deleteRuleAction,
  deleteTransactionAction,
  importCsvAction,
  tidyTransactionsAction,
  updateTransactionAction,
} from "../actions";
import { listCategoryRules } from "@/server/services/finance/categorize";
import { RulesSheet } from "./rules-sheet";
import { AddTransactionDialog, CategoryOptions, ImportCsvDialog } from "../forms";
import { KIND_LABELS } from "@/lib/transaction-kinds";
import { categoryIcon } from "@/lib/category-icons";
import { HorizonHead } from "@/components/money/horizon";
import { SpendHorizon } from "@/components/money/spend-horizon";
import { cameAndWent, daySpent } from "@/server/services/finance/came-and-went";
import { FilterSheet } from "./filter-sheet";

export const metadata: Metadata = { title: "Transactions" };

type SP = {
  q?: string;
  period?: string;
  from?: string;
  to?: string;
  category?: string;
  kind?: string;
  account?: string;
  edit?: string;
  show?: string;
  rules?: string;
};

const PAGE = 50;

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const locked = await moneyGate();
  if (locked) return locked;
  const sp = await searchParams;
  const d = await withCurrentUser(async (s, u) => {
    const [accounts, categories] = await series(
      () => listAccounts(s),
      () => listCategories(s),
    );
    const kind = TRANSACTION_KINDS.find((k) => k === sp.kind);
    const today = todayIn(u.timezone);
    // Every total names its range. Default: this month, the same range Money and Today use.
    const period = resolvePeriod(sp.period, today, {
      from: sp.from && isValidDateStr(sp.from) ? sp.from : sp.to ? "2000-01-01" : undefined,
      to: sp.to && isValidDateStr(sp.to) ? sp.to : sp.from ? today : undefined,
    });
    const query = {
      search: sp.q?.slice(0, 100),
      from: period.from,
      to: period.to,
      categoryIds:
        sp.category && categories.some((c) => c.id === sp.category)
          ? categories.filter((c) => c.id === sp.category || c.parentId === sp.category).map((c) => c.id)
          : undefined,
      kinds: kind ? [kind] : undefined,
      accountId: accounts.some((a) => a.id === sp.account) ? sp.account : undefined,
      includeExcluded: true,
    };
    const rows = await queryTransactions(s, { ...query, phrase: true, limit: 5000 }); // the page's search box is a plain substring filter
    // Totals cover every matching row, not just the list's first 5,000.
    const summary = await cashflowTotals(s, query);
    // Category rules open over this page (the Rules page was folded in, owner's page map 2026-11-10); only read when asked.
    const rules = sp.rules ? await listCategoryRules(s) : [];
    return { accounts, categories, rows, summary, today, period, rules };
  });
  const summary = d.summary;
  const filtered = Boolean(sp.q || sp.category || sp.kind || sp.account);
  const qs = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `/finances/transactions?${p}`;
  };

  const show = Math.min(d.rows.length, Math.max(PAGE, Number(sp.show) || PAGE));
  const groups = new Map<string, typeof d.rows>();
  for (const t of d.rows.slice(0, show)) groups.set(t.date, [...(groups.get(t.date) ?? []), t]);
  const activeFilters = [sp.from, sp.to, sp.category, sp.kind, sp.account].filter(Boolean).length;
  const view = cameAndWent({
    incomeCents: summary.incomeCents,
    spentCents: summary.netSpendingCents,
    periodKey: d.period.key,
    periodLabel: d.period.label,
    hiddenCount: summary.excludedCount,
    filtered,
  });

  return (
    <div className="ms-page">
      <RulesSheet
        open={!!sp.rules}
        rules={d.rules.map((r) => ({ id: r.id, label: r.label, categoryName: r.categoryName, hits: r.hits }))}
        apply={applyRuleAction}
        remove={deleteRuleAction}
      />
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
        <h1 className="font-display text-[2.125rem] leading-tight font-medium tracking-tight">Transactions</h1>
        <div className="flex flex-1 items-center justify-between gap-2 max-sm:basis-full sm:justify-end sm:gap-4">
          <FilterSheet
            values={{ q: sp.q, from: sp.from, to: sp.to, category: sp.category, kind: sp.kind, account: sp.account }}
            period={d.period.key !== "month" && d.period.key !== "custom" ? d.period.key : undefined}
            categories={d.categories.filter((c) => !c.parentId).map((c) => ({ value: c.id, label: c.name }))}
            kinds={TRANSACTION_KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] }))}
            accounts={d.accounts.map((a) => ({ value: a.id, label: a.name }))}
            active={activeFilters + (sp.q ? 1 : 0)}
          />
          <div className="flex items-center gap-2">
            <details className="relative">
              <summary
                className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full hover:bg-surface-2 [&::-webkit-details-marker]:hidden"
                aria-label="More options"
              >
                <PixelIcon name="dots" className="h-4 w-4" />
              </summary>
              <div className="absolute right-0 z-30 mt-2 flex w-52 flex-col gap-1 rounded-2xl bg-surface p-2 shadow-lift">
                {d.accounts.length > 0 && <ImportCsvDialog action={importCsvAction} accounts={d.accounts} />}
                <a href="/api/export?format=transactions.csv" className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm hover:bg-surface-2">
                  <PixelIcon name="download" className="h-4 w-4 text-muted" /> Export CSV
                </a>
                <ActionButton
                  action={tidyTransactionsAction}
                  title="Simplify vendor names and fill in missing categories"
                  className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm hover:bg-surface-2"
                >
                  <PixelIcon name="wand" className="h-4 w-4 text-muted" /> Tidy up names
                </ActionButton>
                <Link href={qs({ rules: "1" })} scroll={false} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm hover:bg-surface-2">
                  <PixelIcon name="wand" className="h-4 w-4 text-muted" /> Category rules
                </Link>
              </div>
            </details>
            {/* adding a spend stays here until the new add sheet ships */}
            {d.accounts.length > 0 && <AddTransactionDialog action={createTransactionAction} accounts={d.accounts} categories={d.categories} today={d.today} />}
          </div>
        </div>
      </div>

      {/* the time range is horizon tabs, like every other switch between close views (owner, 2026-11-10) */}
      <nav aria-label="Time range" className="lf-horizon mb-1">
        {PERIOD_KEYS.map((k) => (
          <Link
            key={k}
            href={qs({ period: k === "month" ? undefined : k, from: undefined, to: undefined, show: undefined })}
            aria-current={d.period.key === k ? "page" : undefined}
          >
            {PERIOD_NAMES[k]}
          </Link>
        ))}
      </nav>

      {d.rows.length > 0 && <SpendHorizon cameIn={summary.incomeCents} spent={summary.netSpendingCents} view={view} filtered={filtered} />}

      {d.rows.length === 0 ? (
        <Card>
          <EmptyState icon={<PixelIcon name="bill" />} title={filtered ? "No transactions match these filters" : "No transactions yet"}>
            {d.accounts.length ? (
              "Add one manually or import a CSV from your bank."
            ) : (
              <Link href="/finances/accounts" className="inline-flex min-h-11 items-center text-accent hover:underline">
                Add an account first.
              </Link>
            )}
          </EmptyState>
        </Card>
      ) : (
        <div className="flex flex-col">
          {[...groups.entries()].map(([date, rows]) => (
            <section key={date}>
              <HorizonHead title={dayHeading(date, d.today)} aside={daySpent(rows) > 0 ? <Money cents={daySpent(rows)} /> : undefined} />
              <ul className="mt-5">
                {rows.map((t) => (
                  <li key={t.id} className={cn(t.excluded && "opacity-50")}>
                    <Link
                      href={sp.edit === t.id ? qs({ edit: undefined }) : qs({ edit: t.id })}
                      // opening a row's editor keeps your place in the list (it jumped to the top, owner, 2026-11-11)
                      scroll={false}
                      className="ms-row"
                    >
                      <PixelIcon name={categoryIcon(t.categoryName, t.kind)} className="h-8 w-8 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="ms-n line-clamp-2 break-words">{t.merchantName ?? t.description}</span>
                        <span className="ms-d line-clamp-2 break-words">
                          {t.categoryName ?? personPaymentApp(t.merchantName, t.description) ?? "Uncategorized"}
                          {d.accounts.length > 1 ? ` · ${t.accountName}` : ""}
                          {t.kind !== "expense" && t.kind !== "income" && KIND_LABELS[t.kind] ? ` · ${KIND_LABELS[t.kind]}` : ""}
                          {t.pending ? " · Pending" : ""}
                          {t.excluded ? " · Hidden" : ""}
                        </span>
                      </span>
                      <span className="ms-a">
                        {/* spending is plain, as in the day's total; money in is signed and green; a move between their own accounts is quiet */}
                        <Money
                          cents={t.amountCents < 0 || t.kind === "transfer" ? Math.abs(t.amountCents) : t.amountCents}
                          signed={t.amountCents > 0 && t.kind !== "transfer"}
                          className={cn("block text-[0.9375rem]", t.kind === "transfer" && "text-text-2")}
                        />
                      </span>
                    </Link>
                    {sp.edit === t.id && (
                      <div className="animate-fade-in rounded-2xl bg-surface-2 px-4 py-4">
                        <ActionForm action={updateTransactionAction.bind(null, t.id)} reset={false} showSuccess className="gap-3">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <label className="flex flex-col gap-1 text-xs text-text-2">
                              Type
                              <Select name="kind" defaultValue={t.kind}>
                                {TRANSACTION_KINDS.map((k) => (
                                  <option key={k} value={k}>
                                    {KIND_LABELS[k]}
                                  </option>
                                ))}
                              </Select>
                            </label>
                            <label className="flex flex-col gap-1 text-xs text-text-2">
                              Category
                              <Select name="categoryId" defaultValue={t.categoryId ?? ""}>
                                <CategoryOptions categories={d.categories} />
                              </Select>
                            </label>
                          </div>
                          <label className="flex items-center gap-1.5 text-sm text-text-2">
                            <input type="checkbox" name="applyToPast" className="accent-[var(--accent)]" /> If I change the category, also update past
                            transactions from {t.merchantName ?? t.description}
                          </label>
                          <label className="flex flex-col gap-1 text-xs text-text-2">
                            Note
                            <Input name="notes" defaultValue={t.notes ?? ""} />
                          </label>
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="flex items-center gap-1.5 text-sm text-text-2">
                              <input type="checkbox" name="excluded" defaultChecked={t.excluded} className="accent-[var(--accent)]" /> Hide from totals
                            </label>
                            {t.source !== "manual" && <SourceBadge source={t.source} />}
                            <span className="flex-1" />
                            <SubmitButton size="sm">Save</SubmitButton>
                          </div>
                        </ActionForm>
                        <div className="mt-2">
                          {["manual", "import", "jarvis"].includes(t.source) && (
                            <ActionButton
                              action={deleteTransactionAction.bind(null, t.id)}
                              title="Delete transaction"
                              className="flex items-center gap-1 rounded-full px-3 py-1.5 text-sm text-danger hover:bg-danger-soft"
                            >
                              <PixelIcon name="trash" className="h-4 w-4" /> Delete
                            </ActionButton>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {show < d.rows.length && (
            <Link href={qs({ show: String(show + PAGE) })} scroll={false} className="lf-sb lf-sb-app lf-sb-sm mx-auto">
              Show more
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

function dayHeading(date: string, today: string) {
  const diff = daysBetween(date, today);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return formatDateStr(date, "EEE, MMM d");
}
