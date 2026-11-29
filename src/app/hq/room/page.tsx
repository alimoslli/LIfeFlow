import Link from "next/link";
import { requireAdmin } from "@/server/auth/require-admin";
import { getSessionUser } from "@/server/auth/current-user";
import { getDb } from "@/server/db/client";
import { safe } from "@/server/services/admin";
import { roomFeed } from "@/server/services/hq-room-feed";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { ModeSwitch, RoomFeed } from "@/hq/ui/room-feed";
import { TalkBar } from "@/hq/ui/talk-bar";
import { sayAction } from "../actions";
import { Notice } from "../notice";

export const metadata = { title: "Meeting room" };

/** The meeting room (v6 phone-meeting-room): the team's group chat, as text or voice notes. Nothing plays on its own. */
export default async function MeetingRoom({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  await requireAdmin();
  const [feed, user, sp] = await Promise.all([safe("hq-room", () => roomFeed(getDb())), getSessionUser(), searchParams]);
  return (
    <div className="hq-room-page">
      <header className="hq-room-head">
        <Link href="/hq" className="hq-back" aria-label="Back to Home">
          <PixelIcon name="back" className="h-4 w-4" />
        </Link>
        <h1 className="hq-h1 hq-room-title">Meeting room</h1>
        <ModeSwitch />
      </header>
      <Notice done={sp.done} error={sp.error} />
      {feed.ok ? (
        <RoomFeed items={feed.data} tz={user?.timezone || "UTC"} markSeen />
      ) : (
        <p className="hq-quiet">The room didn&apos;t load. Try again in a minute.</p>
      )}
      <TalkBar action={sayAction} />
    </div>
  );
}
