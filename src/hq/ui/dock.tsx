"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import type { PixelName } from "@/components/pixel/art";

/**
 * Headquarters' places (v6 pictures): Home, Room, Team, Work, More. A bottom dock on a phone, a frosted rail with the sun
 * on top on a laptop. Team and Work open today's office pages until their own HQ screens are built (Track 1 step 4).
 */
const PLACES: { href: string; label: string; icon: PixelName; match: (p: string) => boolean }[] = [
  { href: "/hq", label: "Home", icon: "today", match: (p) => p === "/hq" },
  { href: "/hq/room", label: "Room", icon: "chat", match: (p) => p.startsWith("/hq/room") || p.startsWith("/hq/chat") },
  { href: "/admin", label: "Team", icon: "person", match: () => false },
  { href: "/admin/work", label: "Work", icon: "bag", match: () => false },
  { href: "/hq/more", label: "More", icon: "more", match: (p) => p.startsWith("/hq/more") },
];

export function HqDock({ unread }: { unread: number }) {
  const path = usePathname() ?? "/hq";
  return (
    <nav aria-label="Headquarters" className="hq-dock" data-room={path.startsWith("/hq/room") || path.startsWith("/hq/chat") ? "" : undefined}>
      <Link href="/hq" className="hq-rail-mark" aria-label="Headquarters home">
        <PixelIcon name="today" className="h-8 w-8" />
        <span>Headquarters</span>
      </Link>
      <ul>
        {PLACES.map((p) => {
          const on = p.match(path);
          return (
            <li key={p.label}>
              <Link href={p.href} aria-current={on ? "page" : undefined} className="hq-dock-item">
                <span className="relative">
                  <PixelIcon name={p.icon} className="h-8 w-8" />
                  {p.label === "Room" && unread > 0 && (
                    <span className="hq-badge" aria-label={`${unread} new`}>
                      {unread}
                    </span>
                  )}
                </span>
                <span>{p.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
