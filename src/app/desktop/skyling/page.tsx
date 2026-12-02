import { withCurrentUser } from "@/server/auth/current-user";
import { assistantProfile } from "@/lib/assistant";
import { liveBlocks } from "@/server/services/skyling-live";
import { SkylingWindow } from "@/components/desktop/skyling-window";

export const dynamic = "force-dynamic";

/** The skyling on the person's screen (ADR 0036): its picture and a chat bubble, from the app's own components. */
export default async function DesktopSkylingPage({ searchParams }: { searchParams: Promise<{ side?: string; vert?: string }> }) {
  const q = await searchParams;
  // where the shell says it stands (exact words only); the shell tells the page again after every drop
  const orient = { side: q.side === "left" ? ("left" as const) : ("right" as const), vertical: q.vert === "down" ? ("down" as const) : ("up" as const) };
  const { user, live } = await withCurrentUser(async (scope, user) => ({ user, live: await liveBlocks(scope, user.timezone ?? "UTC") }));
  const me = assistantProfile(user.preferences, user.timezone);
  return <SkylingWindow userId={user.id} name={me.name} named={me.named} live={live} orient={orient} />;
}
