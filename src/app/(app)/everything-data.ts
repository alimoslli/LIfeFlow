import { assistantProfile, nameAtStart } from "@/lib/assistant";
import { addDaysStr, formatIn, todayIn } from "@/lib/dates";
import { lifeSlotFor } from "@/server/services/life-slot";
import { withCurrentUser } from "@/server/auth/current-user";
import { series } from "@/server/db/series";
import { unreadCount } from "@/server/services/proactive/engine";
import { openDueCount } from "@/server/services/due";
import { listShifts } from "@/server/services/work";
import type { Door } from "@/components/settings/door-grid";

export type EverythingDoors = { doors: Door[] };

/** "Today at 5:00 PM", "Tomorrow at 9:00 AM" or "Thursday": when the next shift starts, never what it pays. */
export function nextShiftLine(startsAt: Date, tz: string, today: string) {
  const day = formatIn(startsAt, tz, "yyyy-MM-dd");
  const at = formatIn(startsAt, tz, "h:mm a");
  if (day === today) return `Today at ${at}`;
  if (day === addDaysStr(today, 1)) return `Tomorrow at ${at}`;
  return `Next shift ${formatIn(startsAt, tz, "EEEE")}`;
}

/**
 * Everything that isn't one of the three places (owner, 2026-11-10, navigation concept A): one short sheet of doors,
 * each with a line about what's happening in it, in place of the rows of pills. Real records only; a door with nothing
 * to say keeps a plain line about what it is.
 */
export async function everythingDoors(now = new Date()): Promise<EverythingDoors> {
  return withCurrentUser(async (s, u) => {
    const tz = u.timezone;
    const today = todayIn(tz);
    const slot = await lifeSlotFor(s, u.preferences?.lifeStage);
    const name = assistantProfile(u.preferences, tz).name;
    const [todos, unread, shifts] = await series(
      () => openDueCount(s, tz, now),
      () => unreadCount(s),
      () => listShifts(s, tz, today, addDaysStr(today, 14)),
    );
    const next = shifts.find((x) => x.status === "scheduled" && x.startsAt.getTime() > now.getTime());
    const doors: Door[] = [
      { href: "/plan", icon: "calendar", label: "Calendar", detail: "Your week and your month" },
      { href: "/tasks", icon: "todo", label: "To-dos", detail: todos ? `${todos} open` : "Nothing open" },
      { href: "/goals", icon: "goal", label: "Goals", detail: "What you're aiming for, and what's done" },
      { href: "/habits", icon: "health", label: "Health", detail: "Sleep, steps and active days" },
      // whichever life place isn't in the dock stays here, so both are always reachable (owner, 2026-12-06)
      ...(slot !== "work"
        ? [{ href: "/work", icon: "shift", label: "Work", detail: next ? nextShiftLine(next.startsAt, tz, today) : "Shifts and paid hours" } satisfies Door]
        : []),
      ...(slot !== "school" ? [{ href: "/school", icon: "school", label: "School", detail: "Classes, what's due, notes" } satisfies Door] : []),
      { href: "/jarvis/says", icon: "bell", label: "Updates", detail: unread ? `${unread} new` : `What ${name} noticed` },
      { href: "/jarvis/profile", icon: "skyling", label: nameAtStart(name), detail: `What ${name} knows about you` },
      { href: "/settings", icon: "cog", label: "Settings", detail: "You, the look, what's connected" },
    ];
    return { doors };
  });
}
