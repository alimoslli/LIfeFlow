"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { whenIdle } from "@/lib/idle";
import { isChatPage } from "@/lib/app-routes";
import { cn } from "@/lib/utils";

type Tab = {
  href: string;
  label: string;
  /** Lives on the same page as its neighbour, told apart by the address's #hash (School's Due). */ hash?: string;
  /** Exactly these paths (a page deeper than a tab gets the back button instead). */ on: string[];
};
export type Place = "jarvis" | "money" | "school";

/**
 * A place's sections (owner, 2026-12-06, "one way to move"): the app's horizon tabs, directly under the top bar, in the same
 * spot and size on every page. Today has none (one screen); Work, when it is the dock's place, is one page.
 */
export const PLACES: Record<Place, { name: string; tabs: Tab[] }> = {
  jarvis: {
    name: "Skyling",
    tabs: [
      { href: "/jarvis", label: "Chat", on: ["/jarvis"] },
      { href: "/jarvis/says", label: "Updates", on: ["/jarvis/says", "/inbox"] },
      { href: "/jarvis/profile", label: "Profile", on: ["/jarvis/profile"] },
    ],
  },
  money: {
    name: "Money",
    tabs: [
      { href: "/money", label: "Overview", on: ["/money"] },
      { href: "/finances/transactions", label: "Activity", on: ["/finances/transactions"] },
      { href: "/finances/bills", label: "Bills", on: ["/finances/bills"] },
      { href: "/finances/accounts", label: "Accounts", on: ["/finances/accounts"] },
    ],
  },
  school: {
    name: "School",
    tabs: [
      { href: "/school", label: "Classes", on: ["/school"] },
      { href: "/school#due", label: "Due", on: ["/school"], hash: "#due" },
      { href: "/notes", label: "Notes", on: ["/notes"] },
    ],
  },
};

const norm = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") : p);

/** The place a path is a section page of (not a page deeper than its tab), and which tab it is. */
export function placeFor(pathname: string, hash = ""): { place: Place; tab: Tab } | null {
  const path = norm(pathname);
  for (const place of Object.keys(PLACES) as Place[]) {
    const here = PLACES[place].tabs.filter((t) => t.on.includes(path));
    const tab = here.find((t) => t.hash && t.hash === hash) ?? here.find((t) => !t.hash);
    if (tab) return { place, tab };
  }
  return null;
}

/** Marks which edges of a sideways-scrolling row have more behind them, so the edge fades (CSS `.lf-horizon[data-fade-*]`). */
export function useEdgeFade(ref: React.RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      el.toggleAttribute("data-fade-start", el.scrollLeft > 2);
      el.toggleAttribute("data-fade-end", el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", sync);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** The horizon tabs of the place this page belongs to; nothing on a page that isn't a section. */
export function PlaceTabs({ className }: { className?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const hash = useSyncExternalStore(
    (on) => (window.addEventListener("hashchange", on), () => window.removeEventListener("hashchange", on)),
    () => window.location.hash,
    () => "",
  );
  const found = placeFor(pathname, hash);
  const row = useRef<HTMLElement>(null);
  const active = useRef<HTMLAnchorElement>(null);
  useEdgeFade(row, [found?.place]);
  useEffect(() => {
    // the tab you are on is brought into view, so a long row never opens with it cut off
    const el = row.current;
    const on = active.current;
    if (el && on) el.scrollLeft = Math.max(0, on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2);
  }, [pathname, hash]);
  // Warm this place's other pages once the screen is idle, so the next tab opens instantly (never the chat: isChatPage).
  const place = found?.place;
  useEffect(() => {
    if (!place) return;
    return whenIdle(() => PLACES[place].tabs.filter((t) => !isChatPage(t.href)).forEach((t) => router.prefetch(t.href)));
  }, [place, pathname, router]);
  if (!found) return null;
  return (
    <nav ref={row} aria-label={`${PLACES[found.place].name} sections`} data-place-tabs className={cn("lf-horizon lf-placetabs", className)}>
      {PLACES[found.place].tabs.map((t) => {
        const on = t === found.tab;
        return (
          <Link
            key={t.href}
            ref={on ? active : undefined}
            href={t.href}
            prefetch={isChatPage(t.href) ? false : undefined}
            aria-current={on ? "page" : undefined}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
