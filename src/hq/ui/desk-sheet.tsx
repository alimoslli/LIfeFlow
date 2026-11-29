import Image from "next/image";
import { formatIn, localDateOf } from "@/lib/dates";
import type { Desk } from "@/server/services/hq-office";
import type { FeedItem } from "@/server/services/hq-room-feed";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { TeamDots, TypedLine } from "./office";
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
}: {
  head: TeamHead;
  desk: Desk | null;
  feed: FeedItem[] | null;
  tz: string;
  now: Date;
  action: (fd: FormData) => Promise<void>;
}) {
  const working = desk?.working ?? false;
  const line = desk?.line ?? "Seat open";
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

      <section className="hq-person-now" aria-labelledby="person-now">
        <h3 id="person-now" className="hq-h2">
          {working ? "Now" : "Right now"}
        </h3>
        <p className="hq-body" data-testid="person-line">
          <TypedLine text={line} />
          <span className="sr-only">{line}</span>
        </p>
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
          <RoomFeed items={feed} tz={tz} chat={head.role} label={`You and the ${head.title}`} latestId="person-latest" />
          <TalkBar action={action} chat={head.role} to={`the ${head.title}`} typeLabel="Message" fieldId="hq-say-person" />
        </section>
      ) : (
        <p className="hq-quiet">This seat is open. Hiring someone for it is a card you say yes to.</p>
      )}
    </div>
  );
}
