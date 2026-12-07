"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const PAGES = ["home", "team", "growth"] as const;
const HREF = { home: "/hq", team: "/hq/team", growth: "/hq/growth" } as const;

/** A swipe counts when it is this far sideways, and clearly more sideways than up or down. */
const FAR = 64;

/**
 * HQ's pages (owner, 2026-11-30): Home, where he runs the business, Team, one swipe to the side, and Growth (2026-12-07), one more. The words on the
 * horizon line switch too, so a mouse and a screen reader have the same way across. A swipe never starts on something
 * that moves sideways itself (the To: row, Talk's slide to drop it) or under an open sheet.
 */
export function PageTabs({ page, needs, working = null }: { page: "home" | "team" | "growth"; needs: number; working?: number | null }) {
  const router = useRouter();
  useEffect(() => {
    let from: { x: number; y: number } | null = null;
    const start = (e: TouchEvent) => {
      const t = e.target as Element | null;
      from =
        e.touches.length !== 1 || !t || t.closest("dialog, .hq-to, .hq-talk, .hq-talkbar[data-rec], textarea, input, [data-noswipe]")
          ? null
          : { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const end = (e: TouchEvent) => {
      const a = from;
      from = null;
      const b = e.changedTouches[0];
      if (!a || !b) return;
      const dx = b.clientX - a.x;
      const dy = b.clientY - a.y;
      if (Math.abs(dx) < FAR || Math.abs(dx) < Math.abs(dy) * 2) return;
      // Team sits to the right of Home and Growth to the right of Team: a finger moving left brings the next one in, moving right goes back.
      const at = PAGES.indexOf(page);
      const to = PAGES[at + (dx < 0 ? 1 : -1)];
      if (to) router.push(HREF[to]);
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchend", end, { passive: true });
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchend", end);
    };
  }, [page, router]);
  return (
    <nav className="hq-pages" aria-label="Headquarters pages" data-testid="hq-pages">
      <Link href="/hq" className="hq-page-tab" aria-current={page === "home" ? "page" : undefined}>
        Home
        {needs > 0 && page !== "home" && <span className="hq-page-count">{needs}</span>}
      </Link>
      <Link href="/hq/team" className="hq-page-tab" aria-current={page === "team" ? "page" : undefined}>
        Team
        {working != null && working > 0 && <span className="hq-page-working">· {working} working</span>}
      </Link>
      <Link href="/hq/growth" className="hq-page-tab" aria-current={page === "growth" ? "page" : undefined}>
        Growth
      </Link>
    </nav>
  );
}
