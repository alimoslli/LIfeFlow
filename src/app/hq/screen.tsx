import Link from "next/link";
import { requireAdmin } from "@/server/auth/require-admin";
import { getSessionUser } from "@/server/auth/current-user";
import { getDb } from "@/server/db/client";
import type { HqRole } from "@/server/db/schema";
import { ANSWERS, CONTROLS, OFFICE, RULES, STAFF_DESK } from "@/server/hq/wording";
import { safe } from "@/server/services/admin";
import { hqOffice, OFF, type Desk } from "@/server/services/hq-office";
import { headTrusts } from "@/server/services/hq-layer";
import { hqHome, privateFeed, roomFeed } from "@/server/services/hq-room-feed";
import { hqPulse, pulseLines } from "@/server/services/hq-pulse";
import { hqWork } from "@/server/services/hq-work";
import { budgets, pauseState, slipsThisMonth, spendThisMonth } from "@/server/services/hq-rules";
import { LiveRefresh } from "@/components/hq/live-refresh";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { CatchUp } from "@/hq/ui/catch-up";
import { DeskSheet } from "@/hq/ui/desk-sheet";
import { NeedsYouCard } from "@/hq/ui/needs-you";
import { OpenQuestions } from "@/hq/ui/open-questions";
import { Office, type DeskView } from "@/hq/ui/office";
import { ModeSwitch, RoomFeed } from "@/hq/ui/room-feed";
import { COO, headByKey, HEADS, STAFF, type TeamHead } from "@/hq/ui/roster";
import { Sheet } from "@/hq/ui/sheet";
import { TalkBar } from "@/hq/ui/talk-bar";
import { movingLine, WorkList } from "@/hq/ui/work-list";
import { PageTabs } from "@/hq/ui/page-tabs";
import { answerCardAction, pauseAction, resumeAction, sayAction, trustAction } from "./actions";
import { Notice } from "./notice";

const needsLine = (n: number) => (n === 0 ? "All clear" : n === 1 ? "1 thing needs you" : `${n} things need you`);

/**
 * Headquarters is two pages he swipes between (owner, 2026-11-30: "the team on a different tab I swipe right to see ... the
 * first page is managing my business"). Home (/hq): what needs him, a small "What's moving" row and the meeting room with
 * Talk docked at the bottom. Team (/hq/team): everyone at their desk, from HQ's own records; a desk opens that person as a
 * sheet with their private chat and their controls. The work list is a sheet too. Settings is the gear. Nothing plays on
 * its own.
 */
export type HqSearch = Promise<{ done?: string; error?: string; ruled?: string; desk?: string; work?: string; desks?: string }>;
export async function HqScreen({ searchParams, page }: { searchParams: HqSearch; page: "home" | "team" }) {
  await requireAdmin();
  const db = getDb();
  const now = new Date();
  const sp = await searchParams;
  const head = sp.desk ? headByKey(sp.desk) : null;
  const showWork = sp.work === "1" && !head;
  const base = page === "team" ? "/hq/team" : "/hq";
  const [home, feed, office, work, user, personFeed, paused, slips, money, trusts, pulse] = await Promise.all([
    safe("hq-home", () => hqHome(db)),
    safe("hq-room", () => roomFeed(db, now, { limit: 40 })),
    safe("hq-office", () => hqOffice(db, now)),
    safe("hq-work", () => hqWork(db, now)),
    getSessionUser(),
    head?.role ? safe("hq-private", () => privateFeed(db, head.role!)) : Promise.resolve(null),
    safe("hq-pauses", () => pauseState(db)),
    head?.role ? safe("hq-slips", () => slipsThisMonth(db, now)) : Promise.resolve(null),
    head?.role ? safe("hq-spend", async () => ({ caps: await budgets(db), spent: await spendThisMonth(db, now) })) : Promise.resolve(null),
    head?.role ? safe("hq-trust", () => headTrusts(db)) : Promise.resolve(null),
    page === "home" ? safe("hq-pulse", () => hqPulse(db, now)) : Promise.resolve(null),
  ]);
  const lines = pulse?.ok ? pulseLines(pulse.data) : null;
  // Over budget: this month's spend (used and held) has reached the cap the owner set. Carrying on doesn't refill it.
  const overBudget = (role: HqRole): boolean => {
    if (!money || !money.ok) return false;
    const cap = money.data.caps[role];
    const t = money.data.spent[role];
    return cap != null && !!t && t.usedCents + t.heldCents >= cap;
  };
  const pauses = paused.ok ? paused.data : null;
  const holdingOf = (role: HqRole | null): "agent" | "company" | null =>
    !pauses || !role ? null : pauses.company ? "company" : pauses.agents[role] ? "agent" : null;
  const tz = user?.timezone || "UTC";
  const h = home.ok ? home.data : null;
  const n = h?.needsCount ?? 0;
  const desks = office.ok ? office.data.desks : null;
  const doneBy = new Map<HqRole, number>();
  if (work.ok) for (const d of work.data.doneToday) doneBy.set(d.from, (doneBy.get(d.from) ?? 0) + 1);
  const view = (t: TeamHead): DeskView => {
    const d: Desk | null = t.role && desks ? desks[t.role] : null;
    return {
      key: t.key,
      pic: t.pic,
      title: t.title,
      name: t.name,
      fill: t.fill,
      hired: !!t.role || t === STAFF,
      working: d?.working ?? false,
      line: t === STAFF ? STAFF_DESK.line : !t.role ? OFFICE.notHired : holdingOf(t.role) === "agent" ? RULES.holdingLine : (d?.line ?? OFF.clear),
      next: t === STAFF ? STAFF_DESK.next : !t.role ? OFFICE.hire : d?.working ? null : (d?.next ?? null),
      team: t.team.length,
      lit: Math.min(d?.busyChats ?? 0, t.team.length),
      done: (t.role && doneBy.get(t.role)) || 0,
    };
  };
  const sheetOpen = !!head || showWork;
  // A try-out the owner can flip (2026-11-30): every desk as a short row, so the whole team fits in less scrolling.
  const small = page === "team" && sp.desks === "small";
  // He just said something in the room: look again every few seconds for a minute, so the answer shows up as it lands.
  const lastSaid = feed.ok ? feed.data.at(-1) : null;
  const awaiting = page === "home" && lastSaid?.type === "message" && lastSaid.from === "owner" && now.getTime() - Date.parse(lastSaid.at) < 60_000;
  return (
    <div className="hq-one" data-page={page} data-desks={small ? "small" : undefined} data-sheet={sheetOpen ? "" : undefined}>
      <header className="hq-top">
        <span className="hq-top-mark">
          <PixelIcon name="today" className="h-8 w-8" />
          Headquarters
        </span>
        <Link href="/admin/hq/settings" className="hq-back hq-gear" aria-label="Settings">
          <PixelIcon name="cog" className="h-4 w-4" />
        </Link>
      </header>
      <PageTabs page={page} needs={n} />

      {page === "home" && (
        <div className="hq-one-main">
          <section className="hq-needs" aria-labelledby="needs-title">
            <h1 id="needs-title" className="hq-h1">
              {h ? needsLine(n) : "Headquarters"}
            </h1>
            <p className="hq-lead">
              {!h
                ? "This part didn't load. Try again in a minute."
                : n === 0
                  ? "Nothing needs you right now."
                  : n === 1
                    ? "The rest can wait."
                    : "Here's the oldest one first."}
            </p>
            <Notice done={sp.done ?? (head ? undefined : sp.ruled)} error={sp.error} />
            {pauses?.company && (
              <form action={resumeAction} className="hq-card hq-holding" data-testid="everyone-holding">
                <span className="hq-h2">{RULES.everyoneHoldingLine}</span>
                <input type="hidden" name="who" value="everyone" />
                <button className="hq-btn-main">{CONTROLS.everyoneCarryOn}</button>
              </form>
            )}
            {h?.catchUp && <CatchUp body={h.catchUp.body} id={`brief-${h.catchUp.at}`} />}
            {h?.needsYou && <NeedsYouCard card={h.needsYou} action={answerCardAction} answers={ANSWERS} />}
            {h && <OpenQuestions questions={h.questions} />}
          </section>

          {work.ok && (
            <Link href="/hq?work=1" scroll={false} className="hq-card hq-moving" data-testid="whats-moving">
              <span className="hq-h2 shrink-0">What&apos;s moving</span>
              <span className="hq-small min-w-0 truncate">{movingLine(work.data)}</span>
              <PixelIcon name="arrow" className="ml-auto h-4 w-4 shrink-0" />
            </Link>
          )}
          {lines && (
            <section className="hq-pulse" aria-label="The business today" data-testid="pulse">
              {(
                [
                  ["Spend", "spend", lines.spend, "/admin/app"],
                  ["People", "people", lines.people, "/admin/people"],
                  ["App health", "health", lines.health, "/admin/app"],
                ] as const
              ).map(([name, key, [big, small], href]) => (
                <Link key={key} href={href} className="hq-card hq-pulse-tile" data-testid={`pulse-${key}`}>
                  <span className="hq-small">{name}</span>
                  <span className="hq-pulse-big">{big}</span>
                  <span className="hq-small hq-pulse-sub">{small}</span>
                </Link>
              ))}
            </section>
          )}
        </div>
      )}

      {page === "team" && (
        <div className="hq-one-main hq-team-main">
          <section className="hq-office-wrap" aria-labelledby="office-title">
            <h1 id="office-title" className="hq-h1">
              Your team
            </h1>
            <p className="hq-lead">Tap a desk to talk to them or change how they work.</p>
            <Link href={small ? "/hq/team" : "/hq/team?desks=small"} scroll={false} className="hq-link-btn hq-desks-switch" data-testid="desks-switch">
              {small ? "Show bigger desks" : "Show smaller desks"}
            </Link>
            <Notice done={head ? undefined : (sp.done ?? sp.ruled)} error={head ? undefined : sp.error} />
            <Office you={{ line: h ? needsLine(n) : "Here" }} coo={view(COO)} heads={[STAFF, ...HEADS].map(view)} />
            {!office.ok && <p className="hq-quiet">Who&apos;s working didn&apos;t load. Try again in a minute.</p>}
          </section>
        </div>
      )}

      {page === "home" && (
        <section className="hq-room" aria-labelledby="room-title">
          <div className="hq-room-head">
            <h2 id="room-title" className="hq-h2 hq-room-title">
              Meeting room
            </h2>
            <ModeSwitch />
          </div>
          {feed.ok ? <RoomFeed items={feed.data} tz={tz} markSeen /> : <p className="hq-quiet">The room didn&apos;t load. Try again in a minute.</p>}
          {!sheetOpen && <TalkBar action={sayAction} pickTo />}
        </section>
      )}

      {head && (
        <Sheet labelledBy="person-title" testId="person-sheet" closeHref={base} toEnd={!!sp.done || !!sp.error}>
          <DeskSheet
            head={head}
            desk={head.role && desks ? desks[head.role] : null}
            feed={personFeed && personFeed.ok ? personFeed.data : head.role ? [] : null}
            tz={tz}
            now={now}
            action={sayAction}
            rules={
              head.role && paused.ok
                ? {
                    holding: holdingOf(head.role),
                    slips: slips && slips.ok ? (slips.data[head.role] ?? null) : null,
                    notice: sp.ruled ?? null,
                    overBudget: overBudget(head.role),
                    pauseAction,
                    resumeAction,
                  }
                : undefined
            }
            trust={head.role && trusts?.ok ? { value: trusts.data[head.role] ?? "everything", action: trustAction } : undefined}
          />
        </Sheet>
      )}
      {showWork && work.ok && (
        <Sheet labelledBy="work-title" testId="work-sheet">
          <WorkList work={work.data} now={now} />
        </Sheet>
      )}
      <LiveRefresh every={awaiting ? 3_000 : 15_000} />
    </div>
  );
}
