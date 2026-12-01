import Image from "next/image";
import { formatIn, localDateOf } from "@/lib/dates";
import type { Desk } from "@/server/services/hq-office";
import type { FeedItem } from "@/server/services/hq-room-feed";
import type { Slips } from "@/server/services/hq-rules";
import { CONTROLS, LAYER, OFFICE, RULES } from "@/server/hq/wording";
import type { HqTrust } from "@/server/db/schema";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { TeamDots, TypedLine } from "./office";
import { OpenChat } from "./chat-open";
import { deskPic } from "./people";
import { ModeSwitch, RoomFeed } from "./room-feed";
import type { TeamHead } from "./roster";
import { TalkBar } from "./talk-bar";

const at = (iso: string, tz: string, now: Date) => {
  const d = new Date(iso);
  return formatIn(d, tz, localDateOf(d, tz) === localDateOf(now, tz) ? "h:mm a" : "EEE h:mm a");
};

/**
 * One person as a sheet over the screen (ONE-SCREEN.md): the big working or off picture, title and name, what they're
 * doing now with their last 3 steps, their team, and the private chat with them right there (Message and Talk). An empty
 * seat (the CFO) says so and has no chat. Everything is from HQ's records; nothing is made up.
 */
export function DeskSheet({
  head,
  desk,
  feed,
  tz,
  now,
  action,
  rules,
  trust,
  chat,
  chats,
}: {
  head: TeamHead;
  desk: Desk | null;
  feed: FeedItem[] | null;
  tz: string;
  now: Date;
  action: (fd: FormData) => Promise<void>;
  /** Pause and slips (rulebook step 5), from HQ's records. Absent for an open seat. */
  rules?: {
    holding: "agent" | "company" | null;
    slips: Slips | null;
    notice?: string | null;
    overBudget?: boolean;
    pauseAction: (fd: FormData) => Promise<void>;
    resumeAction: (fd: FormData) => Promise<void>;
  };
  /** How much they tell him (the layer): the saved choice and the action behind it. */
  trust?: { value: HqTrust; action: (fd: FormData) => Promise<void> };
  /** Their Claude Code chat, when HQ knows one: the first button, since replies there are instant. */
  chat?: string | null;
  /** The private line's messages to the chats that sent them. */
  chats?: Record<string, string>;
}) {
  const working = desk?.working ?? false;
  const line = rules?.holding === "company" ? RULES.everyoneHoldingLine : rules?.holding === "agent" ? RULES.holdingLine : (desk?.line ?? OFFICE.notHired);
  const next = rules?.holding ? null : desk ? desk.next : OFFICE.hire;
  return (
    <div className="hq-person" data-working={working ? "" : undefined}>
      <div className="hq-person-top">
        <span className="hq-desk-pic hq-person-pic">
          <span className="hq-desk-glow" aria-hidden />
          <Image src={deskPic(head.pic, working)} alt={`${head.title}'s desk`} width={640} height={640} sizes="16rem" className="hq-desk-img" priority />
        </span>
        <div className="min-w-0">
          <h2 id="person-title" className="hq-h1 hq-sheet-h">
            {head.title}
          </h2>
          <p className="hq-person-name">{head.name}</p>
          <p className="hq-small">{head.job}</p>
        </div>
      </div>

      {chat && head.role && (
        <OpenChat url={chat} label={`Open ${head.name.split(" ")[0]}'s chat`} className="hq-chat-open hq-chat-open-big" testId="person-open-chat" />
      )}

      <section className="hq-person-now" aria-labelledby="person-now">
        <h3 id="person-now" className="hq-h2">
          {working ? "Now" : "Right now"}
        </h3>
        <p className="hq-body" data-testid="person-line">
          <TypedLine text={line} />
          <span className="sr-only">{line}</span>
        </p>
        {next && (
          <p className="hq-small" data-testid="person-next">
            {next}
          </p>
        )}
        {desk && desk.steps.length > 0 && (
          <ol className="hq-steps" aria-label="Their last steps">
            {desk.steps.map((s) => (
              <li key={`${s.at}-${s.text}`}>
                <span>{s.text}</span>
                <span className="hq-small">{at(s.at, tz, now)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {head.role && rules && <RulesRow role={head.role} title={head.title} at={(iso) => at(iso, tz, now)} {...rules} />}

      {head.role && trust && <TrustRow role={head.role} {...trust} />}

      {head.team.length > 0 && (
        <section className="hq-person-team" aria-labelledby="person-team">
          <h3 id="person-team" className="hq-h2">
            Their team
          </h3>
          <p className="hq-small">{desk && desk.busyChats > 0 ? `${Math.min(desk.busyChats, head.team.length)} working now` : "Nobody's working right now"}</p>
          <TeamDots team={head.team.length} lit={Math.min(desk?.busyChats ?? 0, head.team.length)} fill={head.fill} />
          <ul className="hq-team-list">
            {head.team.map((m) => (
              <li key={m.name}>
                <span className="font-medium">{m.name}</span>
                <span className="hq-small">{m.job}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {head.role && feed ? (
        <section className="hq-person-chat" aria-labelledby="person-chat">
          <div className="hq-room-head">
            <h3 id="person-chat" className="hq-h2 hq-room-title">
              Just you two
            </h3>
            <PixelIcon name="lock" className="h-4 w-4" />
            <ModeSwitch chat={head.role} />
          </div>
          <RoomFeed items={feed} tz={tz} chat={head.role} label={`You and the ${head.title}`} latestId="person-latest" chats={chats} />
          <TalkBar action={action} chat={head.role} to={`the ${head.title}`} typeLabel="Message" fieldId="hq-say-person" />
        </section>
      ) : (
        <p className="hq-quiet">{"This seat is open. Hiring someone for it is a card you say yes to."}</p>
      )}
    </div>
  );
}

/**
 * The rulebook on a head's sheet: "Hold on, <title>" or "Carry on" in one tap, and the slips line (this month, from the
 * consequence log only). While everyone is paused, the one way back is "Everyone carry on".
 */
function RulesRow({
  role,
  title,
  holding,
  slips,
  notice,
  overBudget,
  pauseAction,
  resumeAction,
  at,
}: {
  role: string;
  title: string;
  holding: "agent" | "company" | null;
  slips: Slips | null;
  notice?: string | null;
  overBudget?: boolean;
  pauseAction: (fd: FormData) => Promise<void>;
  resumeAction: (fd: FormData) => Promise<void>;
  at: (iso: string) => string;
}) {
  const n = slips?.count ?? 0;
  return (
    <section className="hq-person-rules" aria-labelledby="person-rules" data-testid="person-rules">
      <h3 id="person-rules" className="sr-only">
        Pause and slips
      </h3>
      <div className="min-w-0">
        <p className="hq-body font-medium" data-testid="person-slips">
          {RULES.slips(n)}
        </p>
        {slips?.latest && (
          <p className="hq-small">
            {slips.latest.detail} {at(slips.latest.at.toISOString())}
          </p>
        )}
        {overBudget && (
          <p className="hq-small font-medium" data-testid="person-over-budget">
            {RULES.overBudgetLine}
          </p>
        )}
        {notice && (
          <p role="status" className="hq-small font-medium">
            {notice.slice(0, 200)}
          </p>
        )}
      </div>
      <form action={holding ? resumeAction : pauseAction}>
        <input type="hidden" name="who" value={holding === "company" ? "everyone" : role} />
        <button className={holding ? "hq-btn-main" : "hq-btn-ghost"} data-testid="person-pause">
          {holding === "company" ? CONTROLS.everyoneCarryOn : holding ? CONTROLS.carryOn : CONTROLS.holdOne(title)}
        </button>
      </form>
    </section>
  );
}

/**
 * How much this head tells him (LAYER.md): two plain choices in the app's own pick-one pattern (like Text / Voice). Each
 * choice is one tap that saves. "Just questions and the result" hides the head's heads-ups from the room; they stay in
 * this sheet.
 */
function TrustRow({ role, value, action }: { role: string; value: HqTrust; action: (fd: FormData) => Promise<void> }) {
  return (
    <section className="hq-person-trust" aria-labelledby="person-trust" data-testid="person-trust">
      <h3 id="person-trust" className="hq-h2">
        {LAYER.trustHeading}
      </h3>
      <form action={action} className="hq-trust" role="radiogroup" aria-labelledby="person-trust">
        <input type="hidden" name="role" value={role} />
        {(
          [
            ["everything", LAYER.trustEverything],
            ["quiet", LAYER.trustQuiet],
          ] as const
        ).map(([v, label]) => (
          <button key={v} type="submit" name="trust" value={v} role="radio" aria-checked={value === v} className="hq-trust-opt" data-testid={`trust-${v}`}>
            {label}
            <PixelIcon name="today" className="hq-mode-sun h-4 w-4" />
          </button>
        ))}
      </form>
    </section>
  );
}
