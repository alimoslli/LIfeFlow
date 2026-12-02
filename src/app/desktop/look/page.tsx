import { requireUser } from "@/server/auth/current-user";
import { todayIn } from "@/lib/dates";
import { LookOverlay } from "@/components/desktop/look-overlay";

export const dynamic = "force-dynamic";

/** The overlay of one look (ADR 0036, "sees your screen"): empty until LifeFlow for Mac says what a look is showing. In a plain browser it shows nothing. */
export default async function DesktopLookPage() {
  const user = await requireUser();
  return <LookOverlay today={todayIn(user.timezone || "UTC")} />;
}
