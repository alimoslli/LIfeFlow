"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { celebrate } from "@/components/motion/burst";
import { cheerSkylings } from "@/components/skylings/night";
import type { DesktopMoment } from "./bridge";

const POLL_MS = 4000;

/**
 * Keeps a window of LifeFlow for Mac current and lets it feel what happens (ADR 0036).
 * - Focus and every minute: a fresh render from the server (the skyling "changes with the sky", the wheel and line stay live).
 * - Every few seconds: the feed of what the app really earned (/api/desktop/moments: stars and suns from its own records). A
 *   moment cheers the skylings in this window, refreshes the page so the sky shows it, and, in the skyling's window (`at`),
 *   plays the app's own star or sun animation next to the character. The windows that hold the day clock play nothing extra:
 *   its own card already celebrates what was ticked there.
 */
export function useMoments(opts: { at?: () => DOMRect | null } = {}) {
  const router = useRouter();
  const { at } = opts;
  useEffect(() => {
    const id = window.setInterval(() => router.refresh(), 60_000);
    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [router]);

  useEffect(() => {
    let stop = false;
    let cursor: string | null = null;
    let changed: string | null | undefined;
    const seen = new Set<string>();
    let timer: number | undefined;
    const tick = async () => {
      try {
        const res = await fetch(cursor ? `/api/desktop/moments?since=${encodeURIComponent(cursor)}` : "/api/desktop/moments", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { moments: DesktopMoment[]; now: string; changedAt?: string | null };
          cursor = data.now;
          // anything saved anywhere (the app, another widget, the skyling) changes this stamp: draw the page again from the server
          if (changed !== undefined && data.changedAt !== changed && !stop) router.refresh();
          changed = data.changedAt ?? null;
          const fresh = data.moments.filter((m) => !seen.has(m.id));
          fresh.forEach((m) => seen.add(m.id));
          if (fresh.length && !stop) {
            cheerSkylings();
            router.refresh();
            if (at) fresh.forEach((m, i) => window.setTimeout(() => celebrate(at(), m.size, m.label), i * 700));
          }
        }
      } catch {
        // offline for a moment: the next look tries again
      }
      if (!stop) timer = window.setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [router, at]);
}
