"use client";
import Link from "next/link";
import { Children, createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";

type Ctx = { at: number; current: number; titles: string[]; go: (n: number) => void };
const WeekNav = createContext<Ctx | null>(null);

/**
 * Weeks side by side; a swipe moves one week at a time (scroll snap). Opens on the week asked for (`open`), else the week you
 * are in. Each week's header carries arrows (for a mouse or a keyboard) and, away from this week, the way back to it.
 */
export function WeekScroller({ current, open, titles, children }: { current: number; open: number; titles: string[]; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(open);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollLeft = el.clientWidth * open;
    setAt(open);
    const onScroll = () => setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [open]);
  const go = (n: number) => {
    const el = ref.current;
    if (!el) return;
    const to = Math.max(0, Math.min(titles.length - 1, n));
    el.scrollTo({ left: el.clientWidth * to, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <WeekNav.Provider value={{ at, current, titles, go }}>
      <div ref={ref} className="lf-weeks" data-testid="weeks" data-at={at}>
        {Children.map(children, (c) => (
          <div className="lf-weeks-panel">{c}</div>
        ))}
      </div>
    </WeekNav.Provider>
  );
}

/** The previous and next week, beside the title of the week at `index`. */
export function WeekArrows({ index }: { index: number }) {
  const nav = useContext(WeekNav);
  if (!nav) return null;
  const { titles, go } = nav;
  const at = index;
  return (
    <span className="flex shrink-0 items-center">
      <button
        type="button"
        onClick={() => go(at - 1)}
        disabled={at === 0}
        aria-label={at > 0 ? `Earlier: ${titles[at - 1]}` : "Earlier"}
        className="tap flex items-center justify-center text-muted hover:text-text disabled:opacity-30"
      >
        <PixelIcon name="back" className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => go(at + 1)}
        disabled={at === titles.length - 1}
        aria-label={at < titles.length - 1 ? `Later: ${titles[at + 1]}` : "Later"}
        className="tap flex items-center justify-center text-muted hover:text-text disabled:opacity-30"
      >
        <PixelIcon name="back" className="h-4 w-4 -scale-x-100" />
      </button>
    </span>
  );
}

/** "This week", on the week in view when it isn't the one you are in. */
export function BackToThisWeek({ index }: { index: number }) {
  const nav = useContext(WeekNav);
  if (!nav || index !== nav.at || index === nav.current) return null;
  if (nav.current < 0)
    return (
      <Link href="/calendar" className="text-sm font-medium">
        This week
      </Link>
    );
  return (
    <button type="button" onClick={() => nav.go(nav.current)} className="text-sm font-medium">
      This week
    </button>
  );
}
