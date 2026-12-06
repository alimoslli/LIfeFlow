import { pixel, type IconLike } from "@/components/pixel/pixel-icon";
import type { JarvisModule } from "@/server/db/schema";
import type { LifeSlot } from "@/lib/life";

/**
 * The places that are always in the dock. Today is the day clock; the planning pages (calendar, to-dos, goals, health, and
 * Work when it isn't the dock's life place) are doors in More. Settings is the gear in the top bar. A place's sections are
 * horizon tabs (place-tabs.tsx).
 */
export const NAV = [
  {
    href: "/",
    label: "Today",
    icon: pixel("today"),
    module: "home",
    match: ["/", "/plan", "/calendar", "/tasks", "/goals", "/milestones", "/habits", "/work"],
  },
  // The tab shows the user's name for their skyling (app-shell); "Skyling" until they choose one.
  { href: "/jarvis", label: "Skyling", icon: pixel("cloud"), module: "home", match: ["/jarvis", "/inbox"] },
  { href: "/money", label: "Money", icon: pixel("money"), module: "finances", match: ["/money", "/finances", "/wealth"] },
] as const satisfies readonly { href: string; label: string; icon: IconLike; module: JarvisModule; match: readonly string[] }[];

export type NavItem = { href: string; label: string; icon: IconLike; module: JarvisModule; match: readonly string[] };

const SCHOOL_TAB: NavItem = { href: "/school", label: "School", icon: pixel("school"), module: "school", match: ["/school", "/notes"] };
const WORK_TAB: NavItem = { href: "/work", label: "Work", icon: pixel("shift"), module: "work", match: ["/work"] };

/**
 * The dock's places (owner, 2026-12-06, "one way to move"): Today, the skyling, Money, then ONE life place, then More (which
 * is the dock's own button, not a place). The life place is School, Work or none (`lifeSlot`, decided on the server from real
 * records); what isn't in the dock is a door in More.
 */
export function tabsFor(slot: LifeSlot): NavItem[] {
  const mine = slot === "school" ? [SCHOOL_TAB] : slot === "work" ? [WORK_TAB] : [];
  return [...NAV, ...mine].map((t) => (t.href === "/" && slot === "work" ? { ...t, match: t.match.filter((m) => m !== "/work") } : t));
}

const MODULE_BY_PREFIX: [string, JarvisModule][] = [
  ["/school", "school"],
  ["/work", "work"],
  ["/calendar", "calendar"],
  ["/plan", "calendar"],
  ["/goals", "finances"],
  ["/tasks", "tasks"],
  ["/notes", "notes"],
  ["/money", "finances"],
  ["/finances", "finances"],
  ["/wealth", "wealth"],
  ["/settings", "settings"],
];

export function moduleForPath(pathname: string): JarvisModule {
  return MODULE_BY_PREFIX.find(([p]) => pathname.startsWith(p))?.[1] ?? "home";
}

export function isActive(pathname: string, item: NavItem) {
  return item.match.some((m) => (m === "/" ? pathname === "/" : pathname === m || pathname.startsWith(`${m}/`)));
}
