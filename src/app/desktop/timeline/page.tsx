import { cookies } from "next/headers";
import { requireUser, withCurrentUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { readOnce } from "@/server/db/with-user";
import { dayClockData } from "@/server/services/day-clock";
import { parseTodayMode, TODAY_COOKIE } from "@/lib/theme";
import { DesktopClock } from "@/components/desktop/desktop-clock";

export const dynamic = "force-dynamic";

/** The day as a line on its own floating window (ADR 0036): the same data and component as Today, open. */
export default async function DesktopTimelinePage() {
  const me = await requireUser();
  const locked = await moneyLocked(me);
  const clock = await withCurrentUser(async (scope, user) => {
    readOnce(scope);
    return dayClockData(scope, user.timezone ?? "UTC", new Date(), { money: !locked });
  });
  return <DesktopClock data={clock} view="timeline" mode={parseTodayMode((await cookies()).get(TODAY_COOKIE)?.value)} companion={me.preferences?.companion} />;
}
