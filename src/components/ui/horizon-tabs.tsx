"use client";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { useEdgeFade } from "@/components/shell/place-tabs";

/**
 * Horizon tabs for a row that can be wider than the screen (the days of the week): the same `.lf-horizon` look as
 * SegmentedNav, and the tab you are on is brought into view when the page opens, so it never waits off to the side.
 */
export function HorizonTabs({
  label,
  items,
  active,
  className,
}: {
  label: string;
  items: { key: string; href: string; label: ReactNode }[];
  active: string;
  className?: string;
}) {
  const nav = useRef<HTMLElement>(null);
  // the edge that has more behind it fades, so a cut word reads as "more this way"
  useEdgeFade(nav, [active]);
  useEffect(() => {
    const n = nav.current;
    const on = n?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!n || !on) return;
    // sideways only: the page itself never moves
    n.scrollLeft = Math.max(0, on.offsetLeft - (n.clientWidth - on.offsetWidth) / 2);
  }, [active]);
  return (
    <nav ref={nav} aria-label={label} className={className ? `lf-horizon ${className}` : "lf-horizon"}>
      {items.map((i) => (
        <Link key={i.key} href={i.href} prefetch={false} aria-current={active === i.key ? "page" : undefined}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
