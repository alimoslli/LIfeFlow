import { cookies } from "next/headers";
import { requireUser, withCurrentUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { readOnce } from "@/server/db/with-user";
import { dayClockData } from "@/server/services/day-clock";
import { nextUpNote } from "@/server/services/next-up";
import { parseTodayMode, TODAY_COOKIE } from "@/lib/theme";
import { stopHref } from "@/lib/today-stop";
import { DesktopClock } from "@/components/desktop/desktop-clock";

export const dynamic = "force-dynamic";

/** The day's wheel as a macOS-widget-sized window (ADR 0036): the same data and component as Today, closed. Small or large. */
export default async function DesktopWheelPage({ searchParams }: { searchParams: Promise<{ size?: string }> }) {
  const size = (await searchParams).size === "small" ? "small" : "large";
  const me = await requireUser();
  const locked = await moneyLocked(me);
  const { clock, next, now } = await withCurrentUser(async (scope, user) => {
    readOnce(scope);
    const tz = user.timezone ?? "UTC";
    const now = new Date();
    const clock = await dayClockData(scope, tz, now, { money: !locked });
    const note = await nextUpNote(scope, tz, now);
    return { clock, now: now.getTime(), next: note ? { text: note.text, href: stopHref(note.key) } : null };
  });
  return (
    <DesktopClock
      data={clock}
      view="wheel"
      size={size}
      next={next}
      now={now}
      mode={parseTodayMode((await cookies()).get(TODAY_COOKIE)?.value)}
      companion={me.preferences?.companion}
    />
  );
}
