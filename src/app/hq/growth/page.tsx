import Link from "next/link";
import { requireAdmin } from "@/server/auth/require-admin";
import { getDb } from "@/server/db/client";
import { formatIn } from "@/lib/dates";
import { getSessionUser } from "@/server/auth/current-user";
import { safe } from "@/server/services/admin";
import { hqHome } from "@/server/services/hq-room-feed";
import { growthAiCheck, growthJourney, growthMoves, readStore } from "@/server/services/hq-growth";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { HomeBrand } from "@/hq/ui/home-parts";
import { AiCheckCard, Journey, Moves, SkillsCard, StoreCard } from "@/hq/ui/growth-parts";
import { PageTabs } from "@/hq/ui/page-tabs";

export const metadata = { title: "Growth" };

const FAILED = "This part didn't load. Try again in a minute.";

/**
 * Headquarters, page three (owner, 2026-12-07): how people find Skylings and what happens next. The journey from found to came
 * back, the ten moves, the store listing, what AI tools say about us and the four skills. Real records only; nothing here calls a model.
 * The page and the report that feeds it check the owner themselves (`requireAdmin`), never a layout alone.
 */
export default async function HqGrowth() {
  await requireAdmin();
  const db = getDb();
  const now = new Date();
  const [home, journey, moves, store, ai, user] = await Promise.all([
    safe("hq-home", () => hqHome(db)),
    safe("growth-journey", () => growthJourney(db, now)),
    safe("growth-moves", () => growthMoves(db)),
    safe("growth-store", () => readStore(db)),
    safe("growth-ai", () => growthAiCheck(db)),
    getSessionUser(),
  ]);
  const date = formatIn(now, user?.timezone || "UTC", "EEEE, MMMM d");
  return (
    <div className="hq-one" data-page="growth">
      <header className="hq-top">
        <HomeBrand date={date} />
        <Link href="/admin/hq/settings" className="hq-back hq-gear" aria-label="Settings">
          <PixelIcon name="cog" className="h-4 w-4" />
        </Link>
      </header>
      <PageTabs page="growth" needs={home.ok ? home.data.needsCount : 0} />
      <div className="hq-one-main hq-growth">
        <div className="hq-g-wide">
          <h1 className="hq-h1">Growth</h1>
          <p className="hq-lead">How people find Skylings, and what happens next. A step with no number says what connects it.</p>
        </div>
        <div className="hq-g-wide">{journey.ok ? <Journey journey={journey.data} /> : <p className="hq-card hq-small">{FAILED}</p>}</div>
        <div className="hq-g-col">{moves.ok ? <Moves moves={moves.data} /> : <p className="hq-card hq-small">{FAILED}</p>}</div>
        <div className="hq-g-col">
          {store.ok ? <StoreCard store={store.data.store} recorded={store.data.recorded} /> : <p className="hq-card hq-small">{FAILED}</p>}
          {ai.ok ? <AiCheckCard check={ai.data} /> : <p className="hq-card hq-small">{FAILED}</p>}
          <SkillsCard />
        </div>
      </div>
    </div>
  );
}
