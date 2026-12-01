import { cookies } from "next/headers";
import { requireUser, withCurrentUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { readOnce } from "@/server/db/with-user";
import { dayClockData } from "@/server/services/day-clock";
import { parseTodayMode, TODAY_COOKIE } from "@/lib/theme";
import { DesktopClock } from "@/components/desktop/desktop-clock";

export const dynamic = "force-dynamic";

/** The day as a line, as a macOS-widget-sized window (ADR 0036): the same data and component as Today, open. Medium or large. */
export default async function DesktopTimelinePage({ searchParams }: { searchParams: Promise<{ size?: string }> }) {
  const size = (await searchParams).size === "large" ? "large" : "medium";
  const me = await requireUser();
  const locked = await moneyLocked(me);
  const { clock, now } = await withCurrentUser(async (scope, user) => {
    readOnce(scope);
    const at = new Date();
    return { clock: await dayClockData(scope, user.timezone ?? "UTC", at, { money: !locked }), now: at.getTime() };
  });
  return (
    <DesktopClock
      data={clock}
      view="timeline"
      size={size}
      next={null}
      now={now}
      mode={parseTodayMode((await cookies()).get(TODAY_COOKIE)?.value)}
      companion={me.preferences?.companion}
    />
  );
}
