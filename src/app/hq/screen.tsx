import { cookies } from "next/headers";
import Link from "next/link";
import { requireAdmin } from "@/server/auth/require-admin";
import { getSessionUser } from "@/server/auth/current-user";
import { getDb } from "@/server/db/client";
import type { HqRole } from "@/server/db/schema";
import { formatIn } from "@/lib/dates";
import { repliesToHim } from "@/server/hq/home";
import { weatherSentence } from "@/server/hq/weather";
import { ANSWERS, CONTROLS, LAYER, OFFICE, RULES, STAFF_DESK } from "@/server/hq/wording";
import { safe } from "@/server/services/admin";
import { hqDepartments } from "@/server/services/hq-departments";
import { hqChatLinks, hqOffice, OFF, type Desk } from "@/server/services/hq-office";
import { chatForMessage, type ChatLinks } from "@/server/hq/chat-links";
import { headTrusts } from "@/server/services/hq-layer";
import { currentGoal, hqBusiness, listDuetNotes, weatherOf } from "@/server/services/hq-home";
import { hqHome, privateFeed, roomFeed, roomSeenSince } from "@/server/services/hq-room-feed";
import { hqWork } from "@/server/services/hq-work";
import { budgets, pauseState, slipsThisMonth, spendThisMonth } from "@/server/services/hq-rules";
import { LOOKED_COOKIE, VISIT_COOKIE, sinceFrom, sinceLooked } from "@/server/services/hq-summary";
import { LiveRefresh } from "@/components/hq/live-refresh";
import { MarkLooked } from "@/components/hq/mark-looked";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import {
  BusinessTiles,
  DepartmentCards,
  DuetNotes,
  GoalCard,
  HomeBrand,
  LiveSince,
  RepliesCard,
  SectionHead,
  TeamNow,
  WeatherHero,
  type LiveLine,
} from "@/hq/ui/home-parts";
import { DeskSheet } from "@/hq/ui/desk-sheet";
import { NeedsYouCard } from "@/hq/ui/needs-you";
import { OpenQuestions } from "@/hq/ui/open-questions";
import { Office, type DeskView } from "@/hq/ui/office";
import { ROOM_SEEN_COOKIE, ROOM_TITLE } from "@/hq/ui/people";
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
 * Home leads with one card per department (Done, Now, Next; owner, 2026-12-01) under Needs you; the numbers, goal and team faces sit below.
 * Headquarters is two pages he swipes between (owner, 2026-11-30: "the team on a different tab I swipe right to see ... the
 * first page is managing my business"). Home (/hq), the new one (owner, 2026-12-01, from the approved picture): the logo
 * with "Headquarters" under it, the sky reading the business, what needs him, replies, the business in four tiles, this
 * week's goal, what went live, the team right now and Duet's notes, with the message box docked at the bottom. The
 * meeting room is a sheet one tap from the replies (`?room=1`). Team (/hq/team): everyone at their desk, from HQ's own
 * records; a desk opens that person as a sheet with their private chat and their controls. The work list is a sheet too.
 * Settings is the gear. Nothing plays on its own.
 */
export type HqSearch = Promise<{ done?: string; error?: string; ruled?: string; desk?: string; work?: string; desks?: string; room?: string }>;
export async function HqScreen({ searchParams, page }: { searchParams: HqSearch; page: "home" | "team" }) {
  await requireAdmin();
  const db = getDb();
  const now = new Date();
  const sp = await searchParams;
  const head = sp.desk ? headByKey(sp.desk) : null;
  const showWork = sp.work === "1" && !head;
  const showRoom = page === "home" && sp.room === "1" && !head && !showWork;
  const base = page === "team" ? "/hq/team" : "/hq";
  const home_ = page === "home";
  const [home, feed, office, work, user, personFeed, paused, slips, money, trusts, chatLinks] = await Promise.all([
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
    safe("hq-chats", () => hqChatLinks(db, now)),
  ]);
  // No chat is ever guessed: with none known (or the read failing) every chat button is simply left out.
  const chats: ChatLinks = chatLinks.ok ? chatLinks.data : { byRole: {}, known: {} };
  const chatsOf = (items: { type: string; id: string; from: string; sessionId?: string | null }[] | null | undefined) => {
    const out: Record<string, string> = {};
    for (const it of items ?? []) {
      if (it.type !== "message") continue;
      const url = chatForMessage(chats, it.from, it.sessionId);
      if (url) out[it.id] = url;
    }
    return out;
  };
  const tz = user?.timezone || "UTC";
  // Home's own reads (each on its own, so one failing leaves the rest of the page): the business, the goal, Duet's notes
  // and what went live since he last looked.
  const jar = home_ ? await cookies() : null;
  const visit = jar?.get(VISIT_COOKIE)?.value;
  const rawLooked = visit ?? jar?.get(LOOKED_COOKIE)?.value;
  const lookedAt = rawLooked && /^\d{10,14}$/.test(rawLooked) ? rawLooked : undefined;
  const [business, goal, notes, since, depts] = home_
    ? await Promise.all([
        safe("hq-business", () => hqBusiness(db, now, tz)),
        safe("hq-goal", () => currentGoal(db)),
        safe("hq-notes", () => listDuetNotes(db, 3)),
        safe("hq-since", () => sinceLooked(db, sinceFrom(lookedAt, now))),
        safe("hq-depts", () => hqDepartments(db, now)),
      ])
    : [null, null, null, null, null];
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
  const h = home.ok ? home.data : null;
  const n = h?.needsCount ?? 0;
  const desks = office.ok ? office.data.desks : null;
  const workingNow = desks ? [COO, ...HEADS].map((t) => t.role).filter((r): r is HqRole => !!r && desks[r].working) : [];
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
      next: t === STAFF ? null : !t.role ? OFFICE.hire : d?.working ? null : (d?.next ?? null),
      team: t.team.length,
      lit: Math.min(d?.busyChats ?? 0, t.team.length),
      done: (t.role && doneBy.get(t.role)) || 0,
    };
  };
  const sheetOpen = !!head || showWork || showRoom;
  // A try-out the owner can flip (2026-11-30): every desk as a short row, so the whole team fits in less scrolling.
  const small = page === "team" && sp.desks === "small";
  // He just said something in the room: look again every few seconds for a minute, so the answer shows up as it lands.
  const lastSaid = feed.ok ? feed.data.at(-1) : null;
  const awaiting = page === "home" && lastSaid?.type === "message" && lastSaid.from === "owner" && now.getTime() - Date.parse(lastSaid.at) < 60_000;

  // Home's parts, from what was read.
  const replies = feed.ok ? repliesToHim(feed.data) : [];
  const seenSince = roomSeenSince(jar?.get(ROOM_SEEN_COOKIE)?.value, now);
  const freshReplies = replies.filter((m) => Date.parse(m.at) > seenSince.getTime()).length;
  const biz = business?.ok ? business.data : null;
  const weather = biz ? weatherOf(biz, h?.needsYou?.createdAt ?? null, now) : null;
  const pieces = weather
    ? weatherSentence(weather, {
        joinedSinceYesterday: biz!.waitlist.joined24h,
        needsCount: n,
        working: workingNow,
        titleOf: (r) => ROOM_TITLE[r],
      })
    : [{ text: "The business numbers didn't load. Try again in a minute." }];
  const live: LiveLine[] = since?.ok
    ? [...since.data.changed.map((l) => ({ ...l, live: true })), ...since.data.fixed.map((l) => ({ ...l, live: false }))]
        .sort((a, b) => b.at.getTime() - a.at.getTime())
        .slice(0, 3)
    : [];
  const dateLine = formatIn(now, tz, "EEEE, MMMM d");
  const moving = work.ok ? movingLine(work.data) : null;
  return (
    <div className="hq-one" data-page={page} data-desks={small ? "small" : undefined} data-sheet={sheetOpen ? "" : undefined}>
      <header className="hq-top">
        <HomeBrand date={dateLine} />
        <Link href="/admin/hq/settings" className="hq-back hq-gear" aria-label="Settings">
          <PixelIcon name="cog" className="h-4 w-4" />
        </Link>
      </header>
      <PageTabs page={page} needs={n} working={desks ? workingNow.length : null} />

      {home_ && (
        <div className="hq-one-main hq-home">
          {!showRoom && <Notice done={sp.done ?? (head ? undefined : sp.ruled)} error={sp.error} />}
          {pauses?.company && (
            <form action={resumeAction} className="hq-card hq-holding" data-testid="everyone-holding">
              <span className="hq-h2">{RULES.everyoneHoldingLine}</span>
              <input type="hidden" name="who" value="everyone" />
              <button className="hq-btn-main">{CONTROLS.everyoneCarryOn}</button>
            </form>
          )}
          <WeatherHero weather={weather?.weather ?? "cloudy"} pieces={pieces} date={dateLine} catchUp={h?.catchUp?.body ?? null} loaded={!!weather} />

          <section className="hq-needs" aria-labelledby="needs-title">
            <SectionHead
              id="needs-title"
              title="Needs you"
              badge={n}
              more={h && n - (h.needsYou ? 1 : 0) > 0 ? `${n - (h.needsYou ? 1 : 0)} more after this` : undefined}
            />
            {!h && <p className="hq-card hq-small">This part didn&apos;t load. Try again in a minute.</p>}
            {h && n === 0 && <p className="hq-card hq-small">Nothing needs you right now.</p>}
            {h?.needsYou && <NeedsYouCard card={h.needsYou} action={answerCardAction} answers={ANSWERS} chatUrl={chats.byRole[h.needsYou.from]?.url ?? null} />}
            {h && <OpenQuestions questions={h.questions} />}
          </section>

          {depts?.ok ? (
            <DepartmentCards cards={depts.data} chats={chats} now={now} />
          ) : (
            <p className="hq-card hq-small" data-testid="departments-failed">
              The departments didn&apos;t load. Try again in a minute.
            </p>
          )}

          <RepliesCard replies={replies} fresh={freshReplies} tz={tz} now={now} chats={chats} />

          {biz && <BusinessTiles b={biz} tz={tz} now={now} weather={weather!.weather} />}
          {!biz && (
            <p className="hq-card hq-small" data-testid="business-failed">
              The business numbers didn&apos;t load. Try again in a minute.
            </p>
          )}

          {goal?.ok && goal.data && <GoalCard goal={goal.data} />}
          {since?.ok && <LiveSince lines={live} tz={tz} chats={chats} />}
          <TeamNow desks={desks} moving={moving} chats={chats} />
          {notes?.ok && notes.data.length > 0 && <DuetNotes notes={notes.data} tz={tz} now={now} />}
          {since?.ok && <MarkLooked name={LOOKED_COOKIE} visitName={VISIT_COOKIE} visitValue={lookedAt ?? "none"} path="/hq" />}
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

      {home_ && !sheetOpen && (
        <div className="hq-dock">
          <TalkBar action={sayAction} pickTo />
        </div>
      )}

      {showRoom && (
        <Sheet labelledBy="room-title" testId="room-sheet" toEnd={!!sp.done || !!sp.error}>
          <section className="hq-roomsheet" aria-labelledby="room-title">
            <div className="hq-room-head">
              <h2 id="room-title" className="hq-h2 hq-room-title">
                Meeting room
              </h2>
              <ModeSwitch />
            </div>
            <Notice done={sp.done} error={sp.error} />
            <p className="hq-room-lead">{LAYER.roomLead}</p>
            {feed.ok ? (
              <RoomFeed items={feed.data} tz={tz} markSeen chats={chatsOf(feed.data)} />
            ) : (
              <p className="hq-quiet">The room didn&apos;t load. Try again in a minute.</p>
            )}
            <TalkBar action={sayAction} pickTo backToRoom />
          </section>
          <LiveRefresh every={awaiting ? 3_000 : 8_000} ignoreDialog />
        </Sheet>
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
            chat={head.role ? (chats.byRole[head.role]?.url ?? null) : null}
            chats={chatsOf(personFeed && personFeed.ok ? personFeed.data : null)}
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
