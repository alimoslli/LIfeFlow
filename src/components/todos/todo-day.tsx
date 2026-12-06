"use client";
import Link from "next/link";
import { useEffect, useOptimistic, useState, useSyncExternalStore, useTransition, type CSSProperties, type ReactNode } from "react";
import { ActionButton } from "@/components/action-form";
import { celebrate } from "@/components/motion/burst";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import type { PixelName } from "@/components/pixel/art";
import { MySkyling } from "@/components/skylings/sprite";
import { OFFLINE_SAVED } from "@/components/task-check";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toaster";
import { haptic } from "@/lib/haptics";
import { isNetworkError, isOffline, offlineTaskDone, queueTaskStatus, subscribeQueue } from "@/lib/offline-queue";
import { countLayout, LIST_SCROLLS_AFTER, MAX_NAMED, namedLayout, CARD_H } from "@/lib/todo-sky";
import { cn } from "@/lib/utils";
import type { ActionState } from "@/server/actions";
import { DimPixel } from "./dim-pixel";
import "./todos.css";

/** One to-do as the sky draws it: plain data and the page's own server actions (each source ticks its own record). */
export type SkyTodo = {
  key: string;
  source: "task" | "assignment" | "event";
  id: string;
  title: string;
  done: boolean;
  /** the line under the name: its class, its time, "from yesterday", "done this morning" */
  detail: string;
  toggle: () => Promise<ActionState>;
  remove?: () => Promise<ActionState>;
  /** the sheet: what we know about it, one row each */
  rows: { icon: PixelName; label: string; value: string }[];
  openHref: string;
  openLabel: string;
};

/**
 * The day as a sky of stars (owner's yes, 2026-12-06). Up to five to-dos: each star carries its name. More: the stars are the
 * count and the names sit under them in two columns. A tick is the same one the tick box always made (its own server action
 * through `mutate`, the same star celebration, the same offline save); nothing refreshes the page by hand after it worked.
 */
export function TodoDay({
  items,
  heading,
  sub,
  empty,
  children,
}: {
  items: SkyTodo[];
  heading: string;
  sub?: string;
  /** shown in the sky when the day has nothing */
  empty?: string;
  /** the add line, which sits in the water under the horizon */
  children?: ReactNode;
}) {
  const [optimistic, setOptimistic] = useOptimistic<Record<string, boolean>, [string, boolean]>({}, (m, [k, v]) => ({ ...m, [k]: v }));
  const local = useSyncExternalStore(
    subscribeQueue,
    () =>
      items
        .map((i) => (i.source === "task" ? offlineTaskDone(i.id) : undefined))
        .map((v) => (v === undefined ? "-" : v ? "1" : "0"))
        .join(""),
    () => "",
  );
  const [, start] = useTransition();
  const [open, setOpen] = useState<string | null>(null);
  const [popped, setPopped] = useState<string | null>(null);

  const checked = (it: SkyTodo, idx: number) => {
    const l = local[idx];
    if (l === "1") return true;
    if (l === "0") return false;
    return optimistic[it.key] ?? it.done;
  };

  const tick = (it: SkyTodo, idx: number, at: DOMRect | null) => {
    const next = !checked(it, idx);
    setPopped(it.key);
    if (next) {
      haptic("success");
      // finishing something gets its moment: a star from where it was tapped
      celebrate(at, "small");
    }
    const offline = async () => {
      if (it.source !== "task") return toast("You're offline. Try again when you're connected.", { tone: "danger" });
      await queueTaskStatus(it.id, next);
      toast(OFFLINE_SAVED);
    };
    if (isOffline()) return void offline();
    start(async () => {
      setOptimistic([it.key, next]);
      try {
        const r = await it.toggle();
        if (r && !r.ok) toast(r.error ?? "Couldn't update.", { tone: "danger" });
        else if (r?.message && (next || r.message.includes("Next"))) toast(r.message);
      } catch (e) {
        if (!isNetworkError(e)) throw e;
        await offline();
      }
    });
  };

  // a saved action inside the sheet closes it
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    window.addEventListener("lf:saved", close);
    return () => window.removeEventListener("lf:saved", close);
  }, [open]);

  const n = items.length;
  const named = n > 0 && n <= MAX_NAMED;
  const heavy = n > MAX_NAMED;
  const lit = items.filter((it, i) => checked(it, i)).length;
  const detailOf = items.find((i) => i.key === open);
  const detailIdx = items.findIndex((i) => i.key === open);

  // the page hands them in done first (those are the lit stars); a tick never reorders under a finger, the next render does
  const order = items.map((it, i) => ({ it, i }));

  const nl = named ? namedLayout(n) : null;
  const cl = heavy ? countLayout(n) : null;
  const starsH = nl ? nl.height : cl ? cl.height : 0;

  return (
    <section aria-label="Stars" className="td-sky" data-mode={named ? "named" : heavy ? "count" : "none"} data-testid="todo-sky">
      <div className="td-head">
        <h2 className="td-title" data-testid="todo-heading">
          {heading}
        </h2>
        {sub && <p className="td-sub">{sub}</p>}
        {n === 0 && empty && <p className="td-sub">{empty}</p>}
      </div>

      <div className="td-field" style={{ "--td-stars": `${starsH}px`, "--td-ray": heavy ? "48px" : "72px" } as CSSProperties}>
        <span className="td-glow" aria-hidden />
        {named &&
          order.map(({ it, i }, k) => {
            const slot = nl!.slots[k];
            const on = checked(it, i);
            return (
              <div
                key={it.key}
                data-source={it.source}
                data-done={on}
                className="td-slot"
                style={{ left: `${slot.left * 100}%`, width: `${slot.width * 100}%`, top: slot.top, height: CARD_H } as CSSProperties}
              >
                <StarButton it={it} on={on} popped={popped === it.key} onTick={(rect) => tick(it, i, rect)} />
                <button type="button" onClick={() => setOpen(it.key)} className="td-name" aria-label={`Details: ${it.title}`}>
                  <b className={cn(on && "td-struck")}>{it.title}</b>
                  <span>{it.detail}</span>
                </button>
              </div>
            );
          })}
        {heavy &&
          cl!.stars.map((s, k) => (
            <span key={k} className="td-count-star" style={{ left: `${s.left * 100}%`, top: s.top }} aria-hidden>
              {k < lit ? <LitStar /> : <DimPixel name="star" className="h-7 w-7" />}
            </span>
          ))}
        <div className="td-ray" aria-hidden>
          <MySkyling className={heavy ? "h-12 w-12" : "h-[4.5rem] w-[4.5rem]"} />
        </div>
      </div>
      <div className="td-horizon" aria-hidden />
      <div className="td-water">
        {heavy && (
          <ul className={cn("td-names", n > LIST_SCROLLS_AFTER && "td-names-scroll")} aria-label="To-dos">
            {order.map(({ it, i }) => {
              const on = checked(it, i);
              return (
                <li key={it.key} data-source={it.source} data-done={on} className="td-line">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    aria-label={`Mark "${it.title}" ${on ? "not done" : "done"}`}
                    onClick={(e) => tick(it, i, e.currentTarget.getBoundingClientRect())}
                    className="td-box"
                  >
                    <span className={cn("flex h-6 w-6 items-center justify-center", popped === it.key && on && "lf-pop")}>
                      <PixelIcon name={on ? "todo" : "box"} className={cn("h-6 w-6", !on && "lf-box")} />
                    </span>
                  </button>
                  <button type="button" onClick={() => setOpen(it.key)} className="td-line-name" aria-label={`Details: ${it.title}`}>
                    <b className={cn(on && "td-struck")}>{it.title}</b>
                    <span>{it.detail}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {children}
      </div>

      <Sheet open={!!detailOf} onClose={() => setOpen(null)} title={detailOf?.title}>
        {detailOf && (
          <div className="flex flex-col gap-1" data-testid="todo-details">
            <dl className="td-rows">
              {detailOf.rows.map((r) => (
                <div key={r.label} className="td-row">
                  <PixelIcon name={r.icon} className="h-4 w-4 text-text-2" />
                  <dt>{r.label}</dt>
                  <dd>{r.value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                className="lf-sb lf-sb-sun min-h-12 flex-1 whitespace-nowrap"
                onClick={(e) => {
                  tick(detailOf, detailIdx, e.currentTarget.getBoundingClientRect());
                  setOpen(null);
                }}
              >
                <PixelIcon name="check" className="h-4 w-4" /> {checked(detailOf, detailIdx) ? "Not done after all" : "Done, light its star"}
              </button>
              {detailOf.remove && (
                <ActionButton
                  action={detailOf.remove}
                  title={`Delete ${detailOf.title}`}
                  className="lf-sb lf-sb-app min-h-12 whitespace-nowrap"
                  onSuccess={() => setOpen(null)}
                >
                  <PixelIcon name="trash" className="h-4 w-4" /> Delete
                </ActionButton>
              )}
            </div>
            <Link href={detailOf.openHref} className="lf-sb-link mt-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium text-text-2">
              {detailOf.openLabel} <PixelIcon name="open" className="h-4 w-4" />
            </Link>
          </div>
        )}
      </Sheet>
    </section>
  );
}

function LitStar() {
  return (
    <span className="td-lit">
      <PixelIcon name="star" className="h-7 w-7" />
    </span>
  );
}

function StarButton({ it, on, popped, onTick }: { it: SkyTodo; on: boolean; popped: boolean; onTick: (r: DOMRect) => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={`Mark "${it.title}" ${on ? "not done" : "done"}`}
      onClick={(e) => onTick(e.currentTarget.getBoundingClientRect())}
      className="td-star"
    >
      {on ? (
        <span className={cn("td-lit", popped && "lf-pop")}>
          <PixelIcon name="star" className="h-12 w-12" />
        </span>
      ) : (
        <DimPixel name="star" className="h-12 w-12" />
      )}
    </button>
  );
}
