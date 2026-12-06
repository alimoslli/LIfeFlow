"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { LiveSearchInput } from "@/components/ui/live-search";
import { Sheet } from "@/components/ui/sheet";

type Option = { value: string; label: string };

/**
 * "Find or filter" (owner's yes, 2026-12-06): one quiet link by the title that opens the page's search and filters in the
 * shared sheet. The same fields as before (search, dates, category, type, account); the search filters as you type, the
 * rest apply with "Show". The time range stays on the page's own tabs and is kept.
 */
export function FilterSheet({
  values,
  period,
  categories,
  kinds,
  accounts,
  active,
}: {
  values: { q?: string; from?: string; to?: string; category?: string; kind?: string; account?: string };
  period?: string;
  categories: Option[];
  kinds: Option[];
  accounts: Option[];
  active: number;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const p = new URLSearchParams();
    if (period) p.set("period", period);
    for (const k of ["q", "from", "to", "category", "kind", "account"]) {
      const v = String(f.get(k) ?? "").trim();
      if (v) p.set(k, v);
    }
    setOpen(false);
    router.push(p.size ? `/finances/transactions?${p}` : "/finances/transactions", { scroll: false });
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="ms-link" aria-haspopup="dialog">
        <PixelIcon name="sliders" className="h-4 w-4" /> Find or filter{active ? ` · ${active}` : ""}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Find or filter">
        <form onSubmit={apply} className="flex flex-col gap-3" action="/finances/transactions">
          {period && <input type="hidden" name="period" value={period} />}
          <div className="flex items-center gap-2.5 rounded-full bg-surface-2 px-4">
            <PixelIcon name="find" className="h-4 w-4 shrink-0 text-muted" />
            <LiveSearchInput
              name="q"
              defaultValue={values.q ?? ""}
              placeholder="A shop, a person or a note"
              aria-label="Search"
              className="min-h-12 min-w-0 flex-1 bg-transparent text-[0.9375rem] placeholder:text-muted focus:outline-none"
            />
          </div>
          <label className="flex flex-col gap-1 text-xs text-text-2">
            What for
            <Select name="category" defaultValue={values.category ?? ""} aria-label="Category">
              <option value="">Any</option>
              {categories.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-text-2">
            Type
            <Select name="kind" defaultValue={values.kind ?? ""} aria-label="Type">
              <option value="">All types</option>
              {kinds.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
          </label>
          {accounts.length > 1 && (
            <label className="flex flex-col gap-1 text-xs text-text-2">
              Which account
              <Select name="account" defaultValue={values.account ?? ""} aria-label="Account">
                <option value="">All {accounts.length}</option>
                {accounts.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs text-text-2">
              From
              <Input name="from" type="date" defaultValue={values.from} aria-label="From date" />
            </label>
            <label className="flex flex-col gap-1 text-xs text-text-2">
              To
              <Input name="to" type="date" defaultValue={values.to} aria-label="To date" />
            </label>
          </div>
          <div className="mt-1 flex items-center gap-4">
            <Button type="submit" className="h-12 flex-1">
              Show
            </Button>
            {active > 0 || values.q ? (
              <button
                type="button"
                className="min-h-11 px-2 text-sm font-semibold"
                onClick={() => {
                  setOpen(false);
                  router.push(period ? `/finances/transactions?period=${period}` : "/finances/transactions", { scroll: false });
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
          <p className="text-[0.8125rem] leading-relaxed text-text-2">
            Also here: bring in a file, download, tidy names and your category rules are under the three dots.
          </p>
        </form>
      </Sheet>
    </>
  );
}
