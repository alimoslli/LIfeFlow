import Image from "next/image";
import Link from "next/link";
import { BrandLockup } from "@/components/brand/brand-mark";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { addDaysStr, formatDateStr, todayIn } from "@/lib/dates";
import { agoLine, barHeights, goalSteps } from "@/server/hq/home";
import type { Piece, Weather } from "@/server/hq/weather";
import { WEATHER_HEADLINE } from "@/server/hq/weather";
import type { SinceLine } from "@/server/hq/types";
import type { FeedMessage } from "@/server/services/hq-room-feed";
import type { Desk } from "@/server/services/hq-office";
import type { DuetNote, HqBusiness, HqGoal } from "@/server/services/hq-home";
import { chatForMessage, knownChatUrl, type ChatLinks } from "@/server/hq/chat-links";
import type { DeptCard } from "@/server/hq/department-lines";
import { employee } from "@/server/hq/team";
import { OpenChat } from "./chat-open";
import { Listen } from "./listen";
import { faceOf, titleOf } from "./people";
import { COO, headOf, HEADS } from "./roster";

/**
 * HQ's new Home, top to bottom (owner, 2026-12-01; the approved picture). Every part here only draws what the page
 * already read from HQ's records: no number is made up and a part with nothing real to say is left out by the page.
 */

/** The logo (the pixel sun over the water and LifeFlow) with "Headquarters" quietly on its own line under it. */
export function HomeBrand({ date }: { date: string }) {
  return (
    <div className="hq-brand">
      <BrandLockup markClassName="h-9 w-9" name="LifeFlow" />
      <span className="hq-brand-sub">Headquarters</span>
      <span className="sr-only">{date}</span>
    </div>
  );
}

export function WeatherHero({
  weather,
  pieces,
  date,
  catchUp,
  loaded = true,
}: {
  weather: Weather;
  pieces: Piece[];
  date: string;
  catchUp: string | null;
  loaded?: boolean;
}) {
  return (
    <section className="hq-weather" data-weather={weather} aria-labelledby="weather-title" data-testid="weather">
      <div className="hq-weather-kicker">
        <span className="hq-weather-date">
          <PixelIcon name="today" className="h-4 w-4" />
          {date}
        </span>
        {catchUp && <Listen body={catchUp} />}
      </div>
      <h1 id="weather-title" className="hq-weather-h1">
        {loaded ? WEATHER_HEADLINE[weather] : "No read yet."}
      </h1>
      <p className="hq-weather-p" data-testid="weather-line">
        {pieces.map((p, i) => (p.strong ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>))}
      </p>
    </section>
  );
}

export function SectionHead({ id, title, badge, more }: { id: string; title: string; badge?: number; more?: React.ReactNode }) {
  return (
    <h2 id={id} className="hq-sec">
      {title}
      {badge ? <span className="hq-badge">{badge}</span> : null}
      {more ? <span className="hq-sec-more">{more}</span> : null}
    </h2>
  );
}

function Face({ from, size = 28 }: { from: Parameters<typeof faceOf>[0]; size?: number }) {
  const src = faceOf(from);
  return src ? <Image src={src} alt="" width={size} height={size} className="hq-face-sm" style={{ width: size, height: size }} /> : null;
}

/**
 * One card per department (owner, 2026-12-01: "what they completed and what's next"): Done, Now and Next, each a line only
 * when it is real, with the department's face and its chat. Three short lines, readable in ten seconds on a phone.
 */
export function DepartmentCards({ cards, chats, now }: { cards: DeptCard[]; chats: ChatLinks; now: Date }) {
  return (
    <section aria-labelledby="depts-title" data-testid="departments">
      <SectionHead id="depts-title" title="Your departments" more={<span>Done, now, next</span>} />
      {cards.length === 0 && <p className="hq-card hq-small">Nothing is recorded yet. Each department shows up here once it has work.</p>}
      <div className="hq-depts">
        {cards.map((c) => {
          const chat = chats.byRole[c.role]?.url ?? null;
          const head = headOf(c.role);
          return (
            <article key={c.role} className="hq-card hq-dept" data-testid={`dept-${head.key}`}>
              <header className="hq-dept-head">
                <Image src={`/hq/people/${head.pic}.webp`} alt="" width={40} height={40} className="hq-face-sm" />
                <h3 className="hq-dept-name">{employee(c.role).title}</h3>
                {chat && <OpenChat url={chat} label="Open chat" testId={`dept-chat-${head.key}`} />}
              </header>
              <ul className="hq-dept-lines">
                {c.done && (
                  <li data-line="done">
                    <PixelIcon name="check" className="h-4 w-4" />
                    <span className="hq-dept-k">Done</span>
                    <span className="hq-dept-t">
                      {c.done.text} <small>{agoLine(c.done.at, now)}</small>
                    </span>
                  </li>
                )}
                {c.now && (
                  <li data-line="now">
                    <PixelIcon name="cog" className="h-4 w-4" />
                    <span className="hq-dept-k">Now</span>
                    <span className="hq-dept-t">{c.now.text}</span>
                  </li>
                )}
                {c.next && (
                  <li data-line="next">
                    <PixelIcon name="arrow" className="h-4 w-4" />
                    <span className="hq-dept-k">Next</span>
                    <span className="hq-dept-t">{c.next.text}</span>
                  </li>
                )}
              </ul>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function RepliesCard({ replies, fresh, tz, now, chats }: { replies: FeedMessage[]; fresh: number; tz: string; now: Date; chats: ChatLinks }) {
  void tz;
  return (
    <section aria-labelledby="replies-title" data-testid="replies">
      <SectionHead id="replies-title" title="Replies to you" more={fresh > 0 ? `${fresh} new` : undefined} />
      <div className="hq-card hq-replies">
        {replies.length === 0 && <p className="hq-small">No new replies.</p>}
        {replies.map((m) => {
          const chat = chatForMessage(chats, m.from, m.sessionId);
          return (
            <div key={m.id} className="hq-reply" data-testid="reply">
              <Face from={m.from} />
              <div className="hq-bub">
                <small>
                  {titleOf(m.from)} · {agoLine(m.at, now)}
                </small>
                {m.body}
                {chat && (
                  <div className="hq-reply-foot">
                    <OpenChat url={chat} label="Open chat" testId="reply-open-chat" />
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <Link href="/hq?room=1" scroll={false} className="hq-open-room" data-testid="open-room">
          Open the meeting room
        </Link>
      </div>
    </section>
  );
}

const dollars = (cents: number) => (cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`);

/** The business: four tiles, real records only. Single-colour bars (today's darkest); health says it in a word and a dot. */
export function BusinessTiles({ b, tz, now, weather }: { b: HqBusiness; tz: string; now: Date; weather: Weather }) {
  const today = todayIn(tz, now);
  const dayName = (i: number) => formatDateStr(addDaysStr(today, i - 6), "EEE");
  const bars = barHeights(b.waitlist.days);
  const trouble = weather === "storm";
  const health = trouble ? "Trouble" : b.health.kindsToday > 0 ? "Check errors" : "All good";
  const healthLine =
    b.health.hits24h > 0 && b.health.lastErrorAt
      ? `${b.health.kindsToday > 0 ? `${b.health.kindsToday} new ${b.health.kindsToday === 1 ? "kind" : "kinds"} today · ` : ""}last ${agoLine(b.health.lastErrorAt, now)}`
      : b.health.lastErrorAt
        ? `No errors today · last ${agoLine(b.health.lastErrorAt, now)}`
        : "No errors recorded";
  return (
    <section aria-labelledby="business-title" data-testid="business">
      <SectionHead id="business-title" title="The business" more="7 days" />
      <div className="hq-tiles">
        <Link href="/admin/people" className="hq-tile" data-testid="tile-waitlist">
          <span className="hq-tile-lbl">Waitlist</span>
          <span className="hq-tile-big">
            {b.waitlist.waiting} <small>waiting</small>
          </span>
          <span className="hq-tile-sub">
            <b>+{b.waitlist.today}</b> today · {b.waitlist.byInvite} by invite · {b.waitlist.inApp} in
          </span>
          <span className="hq-spark" role="img" aria-label={`Sign-ups, last 7 days: ${b.waitlist.days.map((n, i) => `${dayName(i)} ${n}`).join(", ")}`}>
            {bars.map((h, i) => (
              <i key={i} data-now={i === 6 ? "" : undefined} style={{ height: `${Math.max(h * 100, 4)}%` }} />
            ))}
          </span>
        </Link>
        <Link href="/admin/people?seen=today" className="hq-tile" data-testid="tile-using">
          <span className="hq-tile-lbl">Using the app</span>
          <span className="hq-tile-big">
            {b.using.today} <small>today</small>
          </span>
          <span className="hq-tile-sub">{b.using.week} this week</span>
        </Link>
        <Link href="/admin/app#health" className="hq-tile" data-testid="tile-health">
          <span className="hq-tile-lbl">App health</span>
          <span className="hq-tile-big hq-tile-status" data-ok={health === "All good" ? "" : undefined} data-bad={trouble ? "" : undefined}>
            <i aria-hidden />
            {health}
          </span>
          <span className="hq-tile-sub">{healthLine}</span>
        </Link>
        <Link href="/admin/app#ai" className="hq-tile" data-testid="tile-ai">
          <span className="hq-tile-lbl">AI spend</span>
          {b.ai.measured ? (
            <>
              <span className="hq-tile-big">
                {dollars(b.ai.todayCents)} <small>today</small>
              </span>
              <span className="hq-tile-sub">
                {dollars(b.ai.monthCents)} of {dollars(b.ai.limitCents)} this month
              </span>
              <span
                className="hq-meter"
                role="meter"
                aria-label="AI spend this month"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, Math.round((b.ai.monthCents / b.ai.limitCents) * 100))}
              >
                <i style={{ width: `${Math.min(100, (b.ai.monthCents / b.ai.limitCents) * 100)}%` }} />
              </span>
            </>
          ) : (
            <>
              <span className="hq-tile-big">Not measured</span>
              <span className="hq-tile-sub">Prices aren&apos;t set yet, so there is no cost to show.</span>
            </>
          )}
        </Link>
      </div>
    </section>
  );
}

export function GoalCard({ goal }: { goal: HqGoal }) {
  const { steps, fraction } = goalSteps(goal.done, goal.target);
  return (
    <section aria-labelledby="goal-title" data-testid="goal">
      <SectionHead id="goal-title" title="This week's goal" />
      <div className="hq-card hq-goal">
        <div className="hq-goal-row">
          <span className="hq-goal-t">{goal.title}</span>
          <span className="hq-goal-n">
            {goal.done} of {goal.target}
          </span>
        </div>
        {steps ? (
          <div className="hq-steps" aria-hidden>
            {steps.map((d, i) => (
              <i key={i} data-done={d ? "" : undefined} />
            ))}
          </div>
        ) : (
          <span className="hq-meter" aria-hidden>
            <i style={{ width: `${fraction * 100}%` }} />
          </span>
        )}
        {goal.nextStep && <p className="hq-goal-s">Next step: {goal.nextStep}</p>}
      </div>
    </section>
  );
}

export type LiveLine = SinceLine & { live: boolean };

export function LiveSince({ lines, tz, chats }: { lines: LiveLine[]; tz: string; chats: ChatLinks }) {
  const time = (d: Date) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(d);
  return (
    <section aria-labelledby="live-title" data-testid="live-since">
      <SectionHead
        id="live-title"
        title="Live since you last looked"
        more={
          <Link href="/admin#since-title" className="hq-sec-link">
            See all
          </Link>
        }
      />
      <div className="hq-card hq-ships">
        {lines.length === 0 && <p className="hq-small">Quiet since you last looked.</p>}
        {lines.map((l, i) => (
          <div key={`${l.text}-${i}`} className="hq-ship">
            <span className="hq-ship-pic" aria-hidden data-n={i % 2 ? "" : undefined}>
              <PixelIcon name={l.live ? "flag" : "check"} className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="hq-ship-t">{l.text}</span>
              <span className="hq-ship-m">
                {l.role ? `${titleOf(l.role)} · ` : ""}
                {time(l.at)}
              </span>
            </span>
            <span className="hq-pill" data-kind={l.live ? "live" : "done"}>
              {l.live ? "Live" : "Done"}
            </span>
            {knownChatUrl(chats, l.sessionId) && (
              <span className="hq-ship-chat">
                <OpenChat url={knownChatUrl(chats, l.sessionId)!} testId="since-open-chat" />
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

const SHORT: Record<string, string> = {
  coo: "COO",
  design: "Design",
  cto: "CTO",
  qa: "Quality",
  ai: "AI",
  fb: "Support",
  cmo: "CMO",
  res: "Research",
  cfo: "CFO",
};

/** Your team right now: the COO and the heads, ringed when working and dimmed when asleep, with who is doing what. */
export function TeamNow({ desks, moving, chats }: { desks: Record<string, Desk> | null; moving: string | null; chats: ChatLinks }) {
  const people = [COO, ...HEADS].filter((h) => h.role);
  const working = people.filter((h) => desks?.[h.role!]?.working);
  return (
    <section aria-labelledby="team-title" data-testid="team-now">
      <SectionHead
        id="team-title"
        title="Your team right now"
        more={
          <Link href="/hq/team" className="hq-sec-link">
            Team ›
          </Link>
        }
      />
      <div className="hq-card">
        <ul className="hq-mates">
          {people.map((h) => {
            const d = desks?.[h.role!];
            // A working face opens the chat doing the work; anyone else opens their desk on Team.
            const live = d?.working ? (chats.byRole[h.role!]?.live != null ? chats.byRole[h.role!]!.url : null) : null;
            const inner = (
              <>
                <span className="hq-ring">
                  <Image src={`/hq/people/${h.pic}.webp`} alt="" width={48} height={48} />
                </span>
                <span>{SHORT[h.key] ?? h.title}</span>
                <span className="sr-only">
                  {d?.working ? ", working" : d?.asleep ? ", asleep" : ", ready"}
                  {live ? ", opens its chat" : ", opens their desk"}
                </span>
              </>
            );
            return (
              <li
                key={h.key}
                className="hq-mate"
                data-working={d?.working ? "" : undefined}
                data-asleep={d?.asleep ? "" : undefined}
                data-testid={`mate-${h.key}`}
              >
                {live ? (
                  <a href={live} target="_blank" rel="noopener noreferrer" className="hq-mate-link" data-testid={`mate-chat-${h.key}`}>
                    {inner}
                  </a>
                ) : (
                  <Link href={`/hq/team?desk=${h.key}`} scroll={false} className="hq-mate-link" data-testid={`mate-desk-${h.key}`}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
        <p className="hq-now" data-testid="team-now-line">
          {!desks
            ? "Who is working didn't load."
            : working.length === 0
              ? "Nobody is working right now."
              : working.slice(0, 3).map((h) => (
                  <span key={h.key} className="hq-now-row">
                    {chats.byRole[h.role!]?.live != null ? (
                      <a href={chats.byRole[h.role!]!.url} target="_blank" rel="noopener noreferrer" className="hq-now-link" data-testid={`now-chat-${h.key}`}>
                        <b>{SHORT[h.key] ?? h.title}</b> {desks[h.role!].line}
                      </a>
                    ) : (
                      <>
                        <b>{SHORT[h.key] ?? h.title}</b> {desks[h.role!].line}
                      </>
                    )}
                  </span>
                ))}
        </p>
        {moving && (
          <Link href="/hq?work=1" scroll={false} className="hq-moving-link" data-testid="whats-moving">
            <span className="hq-moving-t">What&apos;s moving</span>
            <span className="hq-moving-l">{moving}</span>
            <PixelIcon name="arrow" className="h-4 w-4 shrink-0" />
          </Link>
        )}
      </div>
    </section>
  );
}

const NOTE_STATE: Record<DuetNote["status"], { label: string; text: string }> = {
  passed: { label: "Passed on", text: "passed to the COO" },
  built: { label: "Built", text: "built" },
  waiting: { label: "Yours", text: "waiting on you" },
};

export function DuetNotes({ notes, tz, now }: { notes: DuetNote[]; tz: string; now: Date }) {
  void tz;
  return (
    <section aria-labelledby="duet-title" data-testid="duet">
      <SectionHead id="duet-title" title="From Duet" more="Chief of Staff" />
      <div className="hq-card hq-duet">
        {notes.map((n) => (
          <div key={n.id} className="hq-note" data-testid="duet-note">
            <Image src="/hq/people/staff.webp" alt="" width={28} height={28} className="hq-face-sm" style={{ width: 28, height: 28 }} />
            <div className="hq-note-tx">
              {n.said}
              <span className="hq-note-st">
                {n.via === "connector" ? (n.source === "ali" ? "Duet reports Ali said" : "Duet suggests") : n.source === "ali" ? "You said it" : "I suggest"} ·{" "}
                {agoLine(n.at, now)} · {NOTE_STATE[n.status].text}
              </span>
            </div>
            <span className="hq-pill" data-kind={n.status}>
              {NOTE_STATE[n.status].label}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
