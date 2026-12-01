import { addDaysStr, todayIn } from "@/lib/dates";
import { categoryFor } from "@/lib/day-clock";
import type { UserScope } from "@/server/db/with-user";
import { getAgenda } from "./calendar";

/**
 * The classes and shifts around now (yesterday to tomorrow), as plain start and end instants, so the skyling's window can tell
 * on its own clock when the person is in one (it reads while they are in class, sips from a mug on a shift). From the one
 * agenda, only timed blocks; nothing guessed. The window asks again every minute with the page.
 */
export async function liveBlocks(scope: UserScope, tz: string, now = new Date()) {
  const today = todayIn(tz, now);
  const items = await getAgenda(scope, tz, addDaysStr(today, -1), addDaysStr(today, 1), { now, include: ["event", "shift"] });
  const out: { cat: "class" | "work"; start: number; end: number }[] = [];
  for (const a of items) {
    if (a.allDay || !a.endsAt) continue;
    const cat = categoryFor(a.kind, a.origin);
    if (cat !== "class" && cat !== "work") continue;
    out.push({ cat, start: a.startsAt.getTime(), end: a.endsAt.getTime() });
  }
  return out;
}
