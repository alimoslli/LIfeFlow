import { withCurrentUser } from "@/server/auth/current-user";
import { assistantProfile } from "@/lib/assistant";
import { liveBlocks } from "@/server/services/skyling-live";
import { SkylingWindow } from "@/components/desktop/skyling-window";

export const dynamic = "force-dynamic";

/** The skyling on the person's screen (ADR 0036): its picture and a chat bubble, from the app's own components. */
export default async function DesktopSkylingPage() {
  const { user, live } = await withCurrentUser(async (scope, user) => ({ user, live: await liveBlocks(scope, user.timezone ?? "UTC") }));
  const me = assistantProfile(user.preferences, user.timezone);
  return <SkylingWindow userId={user.id} name={me.name} named={me.named} live={live} />;
}
