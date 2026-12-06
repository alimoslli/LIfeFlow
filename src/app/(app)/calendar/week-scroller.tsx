"use client";
import { Children, useEffect, useRef, type ReactNode } from "react";

/** Weeks side by side; a swipe moves one week at a time. Opens on the current week (PROPOSAL, see week-view.tsx). */
export function WeekScroller({ current, children }: { current: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollLeft = el.clientWidth * current;
  }, [current]);
  return (
    <div ref={ref} className="lf-weeks" data-testid="weeks">
      {Children.map(children, (c) => (
        <div className="lf-weeks-panel">{c}</div>
      ))}
    </div>
  );
}
