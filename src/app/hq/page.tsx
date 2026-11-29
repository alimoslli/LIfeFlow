import { requireAdmin } from "@/server/auth/require-admin";
import { getSessionUser } from "@/server/auth/current-user";
import { getDb } from "@/server/db/client";
import { ANSWERS } from "@/server/hq/wording";
import { safe } from "@/server/services/admin";
import { hqHome, roomFeed } from "@/server/services/hq-room-feed";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { CatchUp } from "@/hq/ui/catch-up";
import { NeedsYouCard } from "@/hq/ui/needs-you";
import { RoomFeed } from "@/hq/ui/room-feed";
import { TalkBar } from "@/hq/ui/talk-bar";
import { answerCardAction, sayAction } from "./actions";
import { Notice } from "./notice";

export const metadata = { title: "Home" };

/** Home (v6 phone-home): the one thing that needs him, the COO's catch-up on a tap, and Talk. A laptop adds the room. */
export default async function HqHome({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  await requireAdmin();
  const db = getDb();
  const [home, feed, user, sp] = await Promise.all([
    safe("hq-home", () => hqHome(db)),
    safe("hq-room", () => roomFeed(db, new Date(), { limit: 6 })),
    getSessionUser(),
    searchParams,
  ]);
  const tz = user?.timezone || "UTC";
  const h = home.ok ? home.data : null;
  const n = h?.needsCount ?? 0;
  return (
    <div className="hq-home">
      <div className="hq-home-main">
        <header className="hq-hello">
          <h1 className="hq-h1">{!h ? "Headquarters" : n === 0 ? "All clear" : n === 1 ? "1 thing needs you" : `${n} things need you`}</h1>
          <p className="hq-lead">
            {!h
              ? "This part didn't load. Try again in a minute."
              : n === 0
                ? "Nothing needs you right now."
                : n === 1
                  ? "The rest can wait."
                  : "Here's the oldest one first."}
          </p>
        </header>
        <Notice done={sp.done} error={sp.error} />
        {h?.catchUp && <CatchUp body={h.catchUp.body} id={`brief-${h.catchUp.at}`} />}
        <div className="hq-horizon" aria-hidden>
          <PixelIcon name="today" className="h-16 w-16" />
        </div>
        {h?.needsYou && <NeedsYouCard card={h.needsYou} action={answerCardAction} answers={ANSWERS} />}
      </div>
      <aside className="hq-home-room" aria-labelledby="tonight">
        <h2 id="tonight" className="hq-h2">
          Lately in the room
        </h2>
        {feed.ok ? <RoomFeed items={feed.data} tz={tz} compact /> : <p className="hq-quiet">The room didn&apos;t load. Try again in a minute.</p>}
      </aside>
      <TalkBar action={sayAction} />
    </div>
  );
}
