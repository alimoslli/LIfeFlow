"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { openSettings } from "@/components/settings/settings-sheet";
import { cn } from "@/lib/utils";
import { nameAtStart } from "@/lib/assistant";
import { ownsNight } from "@/lib/companions";
import type { LifeSlot } from "@/lib/life";
import { CompanionGlyph } from "@/components/sky/companion-glyph";
import { OPEN_PALETTE, useShell } from "./app-shell";
import { useLifeSlot } from "./life-areas";
import { AddSlot, addKindFor } from "./add-slot";
import { haptic } from "@/lib/haptics";

/**
 * Titles and back targets for the top bar. A back target is given only for a page deeper than a dock place or one of its
 * section tabs (owner, 2026-12-06, "one way to move"): the places themselves (Today, the skyling, Money, the life place) and
 * their tabs have none.
 */
const ROUTES: { test: RegExp; title: string; back?: string }[] = [
  { test: /^\/$/, title: "Today" },
  { test: /^\/plan$/, title: "Calendar", back: "/" },
  { test: /^\/calendar/, title: "Calendar", back: "/" },
  { test: /^\/tasks\/[^/]+$/, title: "To-do", back: "/tasks" },
  { test: /^\/tasks/, title: "To-dos", back: "/" },
  { test: /^\/work/, title: "Work", back: "/" },
  { test: /^\/jarvis\/says/, title: "Updates" },
  { test: /^\/jarvis\/memory\/import/, title: "Import memory", back: "/jarvis/memory" },
  { test: /^\/jarvis\/memory/, title: "Memory", back: "/jarvis/profile" },
  { test: /^\/jarvis\/ideas/, title: "Ideas", back: "/jarvis" },
  { test: /^\/jarvis\/profile/, title: "@assistant" },
  { test: /^\/jarvis/, title: "@assistant" },
  { test: /^\/inbox/, title: "Updates" },
  { test: /^\/habits/, title: "Health", back: "/" },
  { test: /^\/school\/courses\/[^/]+$/, title: "Class", back: "/school" },
  { test: /^\/school\/pack/, title: "Study pack", back: "/school" },
  { test: /^\/school\/due/, title: "Due" },
  { test: /^\/school/, title: "Classes" },
  { test: /^\/notes\/[^/]+$/, title: "Note", back: "/notes" },
  { test: /^\/notes/, title: "Notes" },
  { test: /^\/money/, title: "Money" },
  { test: /^\/finances\/transactions/, title: "Activity" },
  { test: /^\/finances\/budgets/, title: "Budget", back: "/money" },
  { test: /^\/finances\/bills/, title: "Bills" },
  { test: /^\/finances\/subscriptions/, title: "Subscriptions", back: "/finances/bills" },
  { test: /^\/goals/, title: "Goals", back: "/" },
  { test: /^\/milestones/, title: "Milestones", back: "/" },
  { test: /^\/finances\/accounts/, title: "Accounts" },
  { test: /^\/finances\/rules/, title: "Category rules", back: "/finances/transactions" },
  { test: /^\/wealth/, title: "Investments", back: "/finances/accounts" },
  { test: /^\/settings$/, title: "Settings", back: "/" },
  { test: /^\/settings\/profile/, title: "You and the look", back: "/settings" },
  { test: /^\/settings\/jarvis/, title: "@assistant", back: "/settings" },
  { test: /^\/settings\/notifications/, title: "Notifications", back: "/settings" },
  { test: /^\/settings\/security/, title: "Sign-in and locks", back: "/settings" },
  { test: /^\/settings\/plan/, title: "Plan", back: "/settings" },
  { test: /^\/settings\/text/, title: "Text @assistant", back: "/settings" },
  { test: /^\/settings\/integrations/, title: "Connected", back: "/settings" },
  { test: /^\/settings\/data/, title: "Privacy and your data", back: "/settings" },
  { test: /^\/settings\/trash/, title: "Recently deleted", back: "/settings" },
  { test: /^\/settings/, title: "Settings", back: "/settings" },
];

/** `slot`: Work is a dock place for someone with a job and no classes, so it has no way back; otherwise it is a door in More. */
export function routeInfo(pathname: string, slot: LifeSlot = "school"): { title: string; back?: string } {
  const found = ROUTES.find((r) => r.test.test(pathname)) ?? { title: "Skylings" };
  return slot === "work" && /^\/work/.test(pathname) ? { title: found.title } : found;
}

/** "@assistant" in a title is the user's name for their assistant ("Your skyling" as the whole title until they choose one). */
function titleWithName(title: string, name: string) {
  const at = "@assistant";
  return title.startsWith(at) ? nameAtStart(name) + title.slice(at.length) : title.replace(at, name);
}

/**
 * The one top bar, on every page and at every width (owner, 2026-12-06, "one way to move"): the round pixel-arrow back button
 * only on a page deeper than a dock place, the page's name, search and settings, in the same places everywhere. The name shows
 * once the page's own title has scrolled away, or at once when there is a way back. The demo account's "Sample data" mark is not
 * here (people never see it). On a laptop the ask field sits between the name's place and the icons, except on Today, which has
 * its own bar. The top safe area (notch, Dynamic Island) pads the bar from above and the left and right ones keep its buttons clear
 * of a landscape notch (`--lf-inset-*` default to the real insets; the e2e check overrides them). The add control's place is
 * `AddSlot`, left of search, on adding pages only.
 */
export function AppBar({ flush = false }: { /** Inside a column that has no side padding of its own (the chat page). */ flush?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const slot = useLifeSlot();
  const { openJarvis, assistantName, skyling } = useShell();
  const info = routeInfo(pathname, slot);
  const [scrolled, setScrolled] = useState(false);
  const hasBack = !!info.back;
  const add = addKindFor(pathname);
  useEffect(() => {
    // A page with a way back shows its small title from the start, so its bar is frosted as soon as the page moves: left
    // clear for the first 44 px, the page's big title slid under the back button and its own small title (the test user,
    // 2026-11-16, on Bills). Elsewhere the bar stays clear until the big title has gone under it.
    const on = () => {
      setScrolled(window.scrollY > (hasBack ? 0 : 44));
      // the page has moved at all: the pinned section pills turn solid at once, so no word reads through them (globals.css)
      document.documentElement.toggleAttribute("data-moved", window.scrollY > 0);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [pathname, hasBack]);

  return (
    <header
      data-app-bar
      className={cn(
        "lf-appbar sticky top-0 z-30 mb-1 flex items-center gap-1 pt-[var(--lf-inset-top)] pr-[max(0.5rem,var(--lf-inset-right))] pl-[max(0.5rem,var(--lf-inset-left))] transition-[background,box-shadow] duration-200 md:pr-[max(1rem,var(--lf-inset-right))] md:pl-[max(1rem,var(--lf-inset-left))]",
        !flush && "-mx-5 sm:-mx-8 md:-mx-6",
        scrolled && "lf-appbar-scrolled",
      )}
    >
      {/* No sun in this corner: Today is in the dock, and a logo here only looked like a button (owner, 2026-11-11). */}
      <div className="flex h-12 min-w-11 items-center">
        {info.back && (
          <button
            type="button"
            data-back
            onClick={() => {
              document.documentElement.dataset.nav = "back";
              if (window.history.length > 1) router.back();
              else router.push(info.back!);
            }}
            className="tap -ml-0.5 flex h-11 w-11 items-center justify-center rounded-full bg-surface text-text-2 shadow-soft"
            aria-label="Back"
          >
            {/* our own way back: a soft round button with the pixel arrow, not a blue "< Back" (owner, 2026-11-10) */}
            <PixelIcon name="back" className="h-[1.125rem] w-[1.125rem]" />
          </button>
        )}
      </div>
      <p
        data-bar-title
        className={cn(
          "pointer-events-none absolute bottom-0 left-[5.5rem] flex h-12 items-center justify-center-safe text-[1rem] font-semibold transition-opacity duration-200 md:hidden",
          // with the add control beside search the title is centred in the room left of it (owner's picture v7-1)
          add ? "right-[9.25rem]" : "right-[5.5rem]",
          scrolled || info.back ? "opacity-100" : "opacity-0",
        )}
        aria-hidden={!scrolled && !info.back}
      >
        {/* a span of its own, so a long title is cut with dots at its end and never loses its first letters at the left */}
        <span className="min-w-0 truncate">{titleWithName(info.title, assistantName)}</span>
      </p>
      {pathname === "/" ? (
        <span className="flex-1" />
      ) : (
        <button
          type="button"
          onClick={() => openJarvis()}
          className="mx-auto hidden h-11 w-full max-w-md items-center gap-2.5 rounded-full bg-surface px-4 text-sm text-muted shadow-soft transition-colors hover:text-text md:flex"
        >
          <CompanionGlyph companion={skyling} night={ownsNight(skyling)} className="lf-pixel h-6 w-6" />
          Ask {assistantName} anything…
          <kbd className="ml-auto rounded-md bg-surface-3 px-1.5 py-0.5 font-sans text-[0.6875rem] text-text-2">⌘J</kbd>
        </button>
      )}
      <div className="ml-auto flex items-center">
        {add && <AddSlot kind={add} />}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE))}
          aria-label="Search and ask"
          className="tap flex items-center justify-center rounded-full text-text-2"
        >
          <PixelIcon name="find" className="h-6 w-6" />
        </button>
        {/* not on Settings itself: the gear there only led to where you already are (the audit, 2026-12-08) */}
        {!pathname.startsWith("/settings") && (
          <Link
            href="/settings"
            data-tour="settings"
            aria-label="Settings"
            onClick={openSettings}
            aria-current={pathname.startsWith("/settings") ? "page" : undefined}
            className={cn("tap flex items-center justify-center rounded-full", pathname.startsWith("/settings") ? "text-accent" : "text-text-2")}
          >
            <PixelIcon name="cog" className="h-6 w-6" />
          </Link>
        )}
      </div>
    </header>
  );
}

/**
 * Pull down at the top of a page to refresh it. Works in installed apps,
 * where browsers don't provide their own. Touch only; skipped while typing.
 */
export function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef<number | null>(null);
  const pullRef = useRef(0);
  useEffect(() => {
    const THRESHOLD = 70;
    const onStart = (e: TouchEvent) => {
      if (window.scrollY > 0 || busy || document.documentElement.dataset.typing === "true") return;
      if ((e.target as HTMLElement).closest("dialog,[data-no-ptr]")) return;
      start.current = e.touches[0].clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current == null) return;
      const dy = e.touches[0].clientY - start.current;
      if (dy <= 0 || window.scrollY > 0) {
        pullRef.current = 0;
        setPull(0);
        return;
      }
      const eased = Math.min(110, dy * 0.5);
      if (pullRef.current < THRESHOLD && eased >= THRESHOLD) haptic("light");
      pullRef.current = eased;
      setPull(eased);
    };
    const onEnd = () => {
      if (start.current == null) return;
      start.current = null;
      if (pullRef.current >= THRESHOLD) {
        setBusy(true);
        setPull(56);
        router.refresh();
        setTimeout(() => {
          setBusy(false);
          setPull(0);
        }, 900);
      } else setPull(0);
      pullRef.current = 0;
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };
  }, [router, busy]);
  if (!pull && !busy) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] z-50 flex justify-center md:hidden"
      style={{ transform: `translateY(${Math.max(0, pull - 30)}px)`, opacity: Math.min(1, pull / 60) }}
      role="status"
      aria-label={busy ? "Refreshing" : undefined}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface shadow-lift">
        <Loader2 className={cn("h-4 w-4 text-accent", busy && "animate-spin")} style={busy ? undefined : { transform: `rotate(${pull * 4}deg)` }} />
      </span>
    </div>
  );
}

/**
 * Keeps inputs visible above the on-screen keyboard: marks the page while
 * typing (the tab bar hides) and exposes the keyboard height as --kb.
 */
export function KeyboardWatcher() {
  useEffect(() => {
    const root = document.documentElement;
    const isField = (el: Element | null) =>
      !!el &&
      (el.matches("textarea, [contenteditable=true], select") ||
        (el.matches("input") && !/^(checkbox|radio|button|submit|range|color|file)$/i.test((el as HTMLInputElement).type)));
    const sync = () => {
      const vv = window.visualViewport;
      const kb = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      root.style.setProperty("--kb", `${Math.round(kb)}px`);
      // a keyboard really takes room (not just a focused field): Today's chat bar rides on it (day-clock.css)
      if (kb > 40) root.dataset.kb = "open";
      else delete root.dataset.kb;
      root.dataset.typing = isField(document.activeElement) && window.matchMedia("(pointer: coarse)").matches ? "true" : "false";
    };
    const onFocus = () => {
      sync();
      const el = document.activeElement as HTMLElement | null;
      if (isField(el)) setTimeout(() => el?.scrollIntoView({ block: "center", behavior: "smooth" }), 250);
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", () => setTimeout(sync, 50));
    window.visualViewport?.addEventListener("resize", sync);
    return () => {
      document.removeEventListener("focusin", onFocus);
      window.visualViewport?.removeEventListener("resize", sync);
    };
  }, []);
  return null;
}
