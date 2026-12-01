import { requireUser } from "@/server/auth/current-user";
import { assistantProfile } from "@/lib/assistant";
import { formatIn } from "@/lib/dates";
import { SkylingWindow } from "@/components/desktop/skyling-window";

export const dynamic = "force-dynamic";

/** The skyling on the person's screen (ADR 0036): its picture and a chat bubble, from the app's own components. */
export default async function DesktopSkylingPage() {
  const user = await requireUser();
  const tz = user.timezone ?? "UTC";
  const hour = Number(formatIn(new Date(), tz, "H"));
  return <SkylingWindow userId={user.id} name={assistantProfile(user.preferences, user.timezone).name} sleepingNow={hour >= 23 || hour < 6} />;
}
