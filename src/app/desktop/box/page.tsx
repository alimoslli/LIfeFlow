import { cookies } from "next/headers";
import { requireUser, withCurrentUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { readOnce } from "@/server/db/with-user";
import { dayClockData } from "@/server/services/day-clock";
import { nextUpNote } from "@/server/services/next-up";
import { stopHref } from "@/lib/today-stop";
import { parseTodayMode, TODAY_COOKIE } from "@/lib/theme";
import { DesktopClock } from "@/components/desktop/desktop-clock";

export const dynamic = "force-dynamic";

/**
 * "My day box" (ADR 0036, addendum 2026-12-02): Today's wheel that opens into its timeline, in one small window. The same data,
 * component and actions as Today, and nothing the money lock hides.
 */
export default async function DesktopBoxPage() {
  const me = await requireUser();
  const locked = await moneyLocked(me);
  const { clock, next } = await withCurrentUser(async (scope, user) => {
    readOnce(scope);
    const tz = user.timezone ?? "UTC";
    const now = new Date();
    const clock = await dayClockData(scope, tz, now, { money: !locked });
    const note = await nextUpNote(scope, tz, now);
    return { clock, next: note ? { text: note.text, href: stopHref(note.key), key: note.key } : null };
  });
  return <DesktopClock data={clock} next={next} mode={parseTodayMode((await cookies()).get(TODAY_COOKIE)?.value)} companion={me.preferences?.companion} />;
}
