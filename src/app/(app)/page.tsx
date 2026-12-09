import { after } from "next/server";
import Link from "next/link";
import { ClaimStars } from "./_today/claim-stars";
import { cookies, headers } from "next/headers";
import { TODAY_COOKIE, parseTodayMode } from "@/lib/theme";
import { aiAllowed } from "@/lib/ai-consent";
import { isCompanionChoice } from "@/lib/companions";
import { canvasConnection } from "@/server/integrations/canvas";
import { microsoftConfig } from "@/server/integrations/microsoft";
import { firstConnection, inferLifeStage } from "@/server/services/setup-first";
import { firstProof } from "@/lib/first-proof";
import { pileChip } from "@/lib/first-questions";
import { setupAsks } from "@/server/services/setup-questions";
import { firstIdea } from "@/server/services/setup-idea";
import { SetupToday } from "./_today/setup-today";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { DayClock } from "@/components/day-clock/day-clock";
import { assistantProfile } from "@/lib/assistant";
import { greetingIn } from "@/lib/dates";
import { requireUser, withCurrentUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { readOnce, withUser } from "@/server/db/with-user";
import { series } from "@/server/db/series";
import { runDueSlot, runProactive } from "@/server/services/proactive/engine";
import { getBriefing } from "@/server/briefing";
import { googleConfig } from "@/server/integrations/google";
import { listPlaidConnections, plaidConfig } from "@/server/integrations/plaid";
import { integrationStatus } from "@/server/services/integrations";
import { dayClockData } from "@/server/services/day-clock";
import { AskBar } from "./_today/day-plan";
import { AssistantLine, type AssistantNote } from "./_today/assistant-line";
import { PlanWeekLink, TodayMiddle, TodayOwner } from "./_today/today-chat";
import { BirthdayCard } from "./_today/birthday-card";
import { EmptyNext } from "./_today/empty-next";
import { ideaClouds } from "@/server/services/idea-clouds";
import { BRIEF_UNTIL_HOUR, morningBriefLine, nextUpNote, workTodayLine } from "@/server/services/next-up";
import { stopHref } from "@/lib/today-stop";
import { formatIn, todayIn } from "@/lib/dates";
import { skyInsights } from "@/server/services/sky-insights";
import { skyNote } from "@/lib/sky-note";
import { planWeekToday } from "@/server/services/planner/week";

/**
 * Today (v3): your time as a clock that opens into the timeline of your week (docs/design/clock/spec.md),
 * and under it the one thing your skyling noticed, plus a way to ask. Everything else lives one tab away.
 */
const BACK_RESULTS = ["connected", "denied", "failed", "missing_scopes", "admin_consent", "not_configured", "use_main_site"];

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ connected?: string; result?: string }> }) {
  const me = await requireUser();
  // A new account sets up right here (owner, 2026-11-12): the same sky, wheel and chat bar, with the skyling guiding it. No money
  // on the sky yet, and none of the day's looks run until setup is done.
  if (me.preferences?.onboarding === "pending") {
    const { connected, result } = await searchParams;
    const p = me.preferences ?? {};
    const data = await withCurrentUser(async (scope, user) => {
      const [clock, list, canvas, first] = await series(
        () => dayClockData(scope, user.timezone || "UTC", new Date(), { money: false }),
        () => integrationStatus(scope),
        () => canvasConnection(scope),
        () => firstConnection(scope),
      );
      // the proof: worked out from what was just saved, by our code only (lib/first-proof.ts)
      const proof = first ? firstProof(clock.items, clock.today, Math.floor((new Date().getTime() - clock.base) / 60_000)) : null;
      // the curious questions: none already answered, and the first tap answer is the day this week really piles up on
      const nowMin = Math.floor((new Date().getTime() - clock.base) / 60_000);
      const asks = first ? await setupAsks(scope, me.preferences, pileChip(clock.items, clock.today, nowMin)) : [];
      const inferred = first ? await inferLifeStage(scope) : null;
      // one real thing to do before setup ends, only when the sky already has an idea with a fix
      const idea = first ? await firstIdea(scope, user.timezone || "UTC", me.preferences) : null;
      return { clock, list, canvas, first, proof, asks, inferred, idea };
    });
    const on = (provider: string) => (data.list.find((i) => i.provider === provider)?.status ?? "not_connected") !== "not_connected";
    return (
      <SetupToday
        clock={data.clock}
        mode={parseTodayMode((await cookies()).get(TODAY_COOKIE)?.value)}
        userId={me.id}
        aiOk={aiAllowed(me.preferences)}
        proof={data.proof}
        asks={data.asks}
        inferred={data.inferred}
        idea={data.idea}
        saved={{
          companion: isCompanionChoice(p.companion) ? p.companion : null,
          name: p.assistantName ?? "",
          style: p.assistantStyle === "coach" || p.assistantStyle === "direct" ? p.assistantStyle : "friend",
          lifeStage: p.lifeStage ?? null,
          birthDate: p.birthDate ?? "",
          yourName: me.name.split(" ")[0] === "there" ? "" : me.name.split(" ")[0],
        }}
        sources={{
          google: { available: !!googleConfig(), connected: on("google") },
          outlook: { available: !!microsoftConfig(), connected: on("outlook") },
          canvas: { available: true, connected: !!data.canvas },
          bank: { available: !!plaidConfig(), connected: on("plaid") },
          first: data.first,
        }}
        back={(connected === "google" || connected === "outlook") && BACK_RESULTS.includes(result ?? "") ? { provider: connected, result: result! } : null}
      />
    );
  }
  // With the Face ID lock on, nothing about money is said here until Money is unlocked.
  const locked = await moneyLocked(me);
  // The skyling takes its scheduled look (morning, midday, evening) the first time Today opens in each. It runs right
  // after the page is sent, never before it: the morning look can read Gmail and check prices, which took Today ~15 s to
  // appear (owner, 2026-11-11). What it finds shows on the next look; the 10-minute cron runs the same slots anyway.
  if (me.accountKind !== "demo")
    after(() =>
      withUser(me.id, (scope) => runDueSlot(scope, me.timezone, me.preferences)).catch((e) =>
        console.error("proactive slot failed", e instanceof Error ? e.name : e),
      ),
    );
  // Promises whose time has come get their one "Did you?" as soon as the app opens (the 30-minute cron does it when it's closed).
  // It runs right after the page is sent, never before it (owner, 2026-11-17: "the app takes a lot of time to load up"): it is a
  // transaction of its own, about ten trips to the database, and nothing on this page waits for what it writes.
  if (me.accountKind !== "demo")
    after(() =>
      withUser(me.id, (scope) => runProactive({ scope, tz: me.timezone, prefs: me.preferences, trigger: "promise" })).catch((e) =>
        console.error("promise check failed", e instanceof Error ? e.name : e),
      ),
    );
  // A phone's Today shows no idea clouds (owner, 2026-11-16), so a phone doesn't work them out either.
  const phone = /\b(iPhone|iPod|Android.+Mobile)\b/.test((await headers()).get("user-agent") ?? "");
  const { message, clock, note, brief, work, clash, assistantName, setup, hello, clouds, userId, planWeek } = await withCurrentUser(async (scope, user) => {
    const tz = user.timezone ?? "UTC";
    // Money (bills due, spent today) joins the clock only while the Money lock is open.
    // Today only reads here, and its parts ask for the same rows (bills, categories, 13 months of transactions) again and
    // again: each is read once for this render.
    readOnce(scope);
    const now = new Date();
    const clock = await dayClockData(scope, tz, now, { money: !locked });
    // the note is the next real thing in the next 24 hours; the briefing's notes only when nothing is that close
    const next = await nextUpNote(scope, tz, now);
    const brief = Number(formatIn(now, tz, "H")) < BRIEF_UNTIL_HOUR ? await morningBriefLine(scope, tz, now, { money: !locked, said: next?.text }) : null;
    const work = await workTodayLine(scope, tz, now, next?.text);
    const { briefing, snapshot } = await getBriefing(scope, user);
    const [integrationList, banks] = await series(
      () => integrationStatus(scope),
      () => listPlaidConnections(scope),
    );
    const setup = [
      googleConfig() && !integrationList.find((i) => i.provider === "google")?.connections.length ? "your calendar" : null,
      plaidConfig() && !banks.length ? "your bank" : null,
    ].filter((x): x is string => !!x);
    // The one thing worth saying: something that needs attention first, then a heads-up. Money stays quiet while locked.
    const insights = briefing.insights.filter((i) => !locked || (i.icon !== "money" && i.icon !== "trend" && i.icon !== "goal"));
    // Late to-dos come last: the timeline and To-dos already carry them; a money or schedule warning comes first.
    // Only what they might not have seen: a clash, an exam coming, a busy tomorrow, a bill on its way. Never what an
    // organized person already knows (owner, 2026-11-11: "we shouldnt think our users are dumb ... he def knows he could
    // run out of money"): no money warnings, budget nags or "you have late to-dos" here; Money and the line show those.
    const ranked = insights.filter((i) => !/^(overdraft|budget-|pace-|overdue)/.test(i.id));
    const top = ranked.find((i) => i.tone === "attention") ?? ranked.find((i) => i.tone === "heads-up") ?? null;
    const far: AssistantNote | null = top
      ? { id: top.id, text: top.text, tone: top.tone, href: top.action?.href, prompt: top.action?.prompt, label: top.action?.label }
      : null;
    // Nothing real in the next 24 hours: what the sky noticed on its own comes first (owner, 2026-11-12; lib/sky-insights:
    // storms, then heads-ups, then ideas with their one step), else the briefing's note. Money stays out under the lock.
    const sky = next ? null : ((await skyInsights(scope, snapshot, { moneyLocked: locked }))[0] ?? null);
    // a tap opens that thing's own card on the line (test students: the note opened the Calendar's month grid)
    const note: AssistantNote | null = next
      ? { id: next.key, text: next.text, tone: "heads-up", href: stopHref(next.key) }
      : sky
        ? skyNote(sky, todayIn(tz, now))
        : far;
    // (design concept) the skyling's message over the wheel: its newest real noticing, never the note or the brief
    const pool = [
      ...(await skyInsights(scope, snapshot, { moneyLocked: locked })).map((i) => ({ id: i.id, text: (i.why ?? i.headline).replace(/^Quick one: /, "") })),
      ...ranked.map((i) => ({ id: i.id, text: i.text })),
    ];
    const msg = pool.find((m) => m.id !== note?.id && m.text !== note?.text && m.text !== brief) ?? null;
    return {
      message: msg?.text ?? null,
      clock,
      note,
      planWeek: planWeekToday(tz, now),
      brief,
      work,
      clash: !!(sky ?? top)?.id?.startsWith("conflict"),
      assistantName: assistantProfile(user.preferences, user.timezone).name,
      // idea clouds beside the chat bar, from their own data (lib/idea-clouds)
      clouds: phone
        ? []
        : await ideaClouds(scope, tz, user.preferences, assistantProfile(user.preferences, user.timezone).name, new Date(), {
            noteId: note?.id,
            topics: next?.topics,
          }),
      userId: user.id,
      setup,
      hello: `${greetingIn(tz)}, ${user.name.split(" ")[0]}`,
    };
  });

  const mode = parseTodayMode((await cookies()).get(TODAY_COOKIE)?.value);
  return (
    <div className="dc-today flex flex-col gap-5">
      {/* The clock is the page; the greeting is for screen readers. */}
      <h1 className="sr-only">{hello}</h1>
      {/* what the skyling passed while they were away: a star each, claimed once (owner, 2026-11-10) */}
      <ClaimStars />
      <TodayOwner userId={userId} />
      <section aria-label="Your day" data-tour="today-page" className="-mx-5 sm:-mx-8 md:mx-0">
        <DayClock data={{ ...clock, say: message ? { from: assistantName, text: message } : null }} mode={mode} companion={me.preferences?.companion} clash={clash}>
          {/* a laptop's and a tablet's sky have these under the wheel; a phone has them in the middle (TodayMiddle) */}
          <div className="max-md:hidden">
            {/* accounts made before the birthday was required are asked once, first (owner, 2026-11-10; not a lockout) */}
            {!me.preferences?.birthDate && <BirthdayCard />}
            {me.preferences?.birthDate && note && <AssistantLine name={assistantName} note={note} brief={brief} work={work} />}
            {me.preferences?.birthDate && planWeek && <PlanWeekLink className="mt-2 px-1" />}
            {/* nothing planned yet: one next step, on the first screen (connect what can be connected, else tell the skyling) */}
            {me.preferences?.birthDate &&
              !note &&
              clock.empty &&
              (setup.length > 0 ? (
                <Link href="/settings/integrations" className="flex min-h-16 items-center gap-3 rounded-3xl bg-surface px-5 py-3 shadow-soft">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <PixelIcon name="plug" className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.9375rem] font-medium">Fill your clock</span>
                    <span className="block text-sm text-muted">Connect {setup.join(" and ")}, and your classes, shifts and plans appear on it.</span>
                  </span>
                  <PixelIcon name="arrow" className="h-4 w-4 shrink-0 text-muted" />
                </Link>
              ) : (
                <EmptyNext name={assistantName} />
              ))}
          </div>
          {/* a laptop's full sky has the ask bar beside the wheel, under the skyling's line (CSS shows one of the two) */}
          {mode === "full" && (
            <div className="dc-ask">
              <AskBar name={assistantName} chips={false} clouds={clouds} />
            </div>
          )}
        </DayClock>
      </section>
      {/* a phone (owner, 2026-11-10): the sky on top, the skyling's note in the middle (or its answer in its place), and the
          chat bar at the bottom, one screen with nothing to scroll. No idea clouds here on a phone (owner, 2026-11-16, item
          2): they stay on the skyling's page. */}
      <div className="dc-middle md:hidden">
        <TodayMiddle
          name={assistantName}
          planWeek={!!me.preferences?.birthDate && planWeek}
          brief={me.preferences?.birthDate ? brief : null}
          work={me.preferences?.birthDate ? work : null}
          note={
            !me.preferences?.birthDate
              ? null
              : note
                ? { text: note.text, href: note.href, prompt: note.prompt, attention: note.tone === "attention" }
                : clock.empty
                  ? setup.length > 0
                    ? { text: `Connect ${setup.join(" and ")} to fill your sky`, href: "/settings/integrations" }
                    : { text: `Tell ${assistantName} your week in one message`, fill: "My week: " }
                  : null
          }
        >
          {!me.preferences?.birthDate && <BirthdayCard />}
        </TodayMiddle>
      </div>
      {/* the chat bar docked at the bottom of Today, just above the tabs, with the skyling standing on it (owner,
          2026-11-09: "the skyling chat bar at the bottom of the main page ... with the character there") */}
      <div className="dc-dock md:hidden">
        <AskBar name={assistantName} chips={false} answer={false} />
      </div>
      <div className="dc-after-dock mx-auto flex w-full max-w-[640px] flex-col gap-4 max-md:hidden">
        <div className={mode === "full" ? "dc-ask-below max-md:hidden" : "max-md:hidden"}>
          <AskBar name={assistantName} chips={false} clouds={clouds} />
        </div>
      </div>
    </div>
  );
}
