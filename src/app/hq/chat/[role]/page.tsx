import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/require-admin";
import { getSessionUser } from "@/server/auth/current-user";
import { getDb } from "@/server/db/client";
import { isHqRole } from "@/server/hq/team";
import { safe } from "@/server/services/admin";
import { privateFeed } from "@/server/services/hq-room-feed";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { iconOf, ROOM_TITLE } from "@/hq/ui/people";
import { ModeSwitch, RoomFeed } from "@/hq/ui/room-feed";
import { TalkBar } from "@/hq/ui/talk-bar";
import { sayAction } from "../../actions";
import { Notice } from "../../notice";

export async function generateMetadata({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  return { title: isHqRole(role) ? ROOM_TITLE[role] : "Headquarters" };
}

/**
 * One head's private line with him (v6 phone-dm, "Just you two"): only that head's inbox carries his words here, and the
 * COO doesn't read it. Same Text / Voice switch and Type / Talk bar as the room. Nothing plays on its own.
 */
export default async function PrivateLine({
  params,
  searchParams,
}: {
  params: Promise<{ role: string }>;
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  await requireAdmin();
  const { role } = await params;
  if (!isHqRole(role)) notFound();
  const [feed, user, sp] = await Promise.all([safe("hq-private", () => privateFeed(getDb(), role)), getSessionUser(), searchParams]);
  const title = ROOM_TITLE[role];
  return (
    <div className="hq-room-page">
      <header className="hq-room-head">
        <Link href="/hq/room" className="hq-back" aria-label="Back to the room">
          <PixelIcon name="back" className="h-4 w-4" />
        </Link>
        <span className="hq-avatar" aria-hidden>
          <PixelIcon name={iconOf(role)} className="h-8 w-8" />
        </span>
        <div className="hq-dm-title min-w-0">
          <h1 className="hq-h1 hq-room-title">{title}</h1>
          <p className="hq-small hq-dm-sub">
            <PixelIcon name="lock" className="h-4 w-4" />
            Just you two
          </p>
        </div>
        <ModeSwitch chat={role} />
      </header>
      <Notice done={sp.done} error={sp.error} />
      {feed.ok ? (
        <RoomFeed items={feed.data} tz={user?.timezone || "UTC"} chat={role} label={`You and the ${title}`} />
      ) : (
        <p className="hq-quiet">This chat didn&apos;t load. Try again in a minute.</p>
      )}
      <TalkBar action={sayAction} chat={role} to={`the ${title}`} />
    </div>
  );
}
