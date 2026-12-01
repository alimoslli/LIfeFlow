"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { LAYER, RECEIPT, SENT } from "@/server/hq/wording";
import type { FeedItem, FeedMessage, Receipt } from "@/server/services/hq-room-feed";
import { faceOf, iconOf, ROOM_SEEN_COOKIE, titleOf } from "./people";
import { lengthOf, PlayButton, usePlay, Waveform } from "./play";
import { setReply, useReply } from "./reply";
import { readMode, saveMode, type ShowMode } from "./speech";

/** Bubbles from one person within this long form one group (one title, one picture). */
const GROUP_MS = 10 * 60_000;
/** A quiet time line goes between messages further apart than this. */
const GAP_MS = 30 * 60_000;

const ANSWER_WORDS: Record<string, string> = { approved: "You said: Go for it.", declined: "You said: Not yet.", changes: "You said: Change something." };

const timeOf = (iso: string, tz: string) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(new Date(iso));

// The mode lives in localStorage; this store lets every part of the page read the same pick without a flash on hydration.
const listeners = new Set<() => void>();
function useMode(chat: string): [ShowMode, (m: ShowMode) => void] {
  const mode = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => readMode(chat),
    () => "text" as ShowMode,
  );
  const set = (m: ShowMode) => {
    saveMode(chat, m);
    listeners.forEach((fn) => fn());
  };
  return [mode, set];
}

/** Text or Voice, one tap, remembered on this device (VOICE.md 11b). Each option is a 44 px target. */
export function ModeSwitch({ chat = "room" }: { chat?: string }) {
  const [mode, setMode] = useMode(chat);
  return (
    <div className="hq-mode" role="radiogroup" aria-label="Show messages as">
      {(["text", "voice"] as const).map((m) => (
        <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className="hq-mode-opt">
          {m === "text" ? "Text" : "Voice"}
          <PixelIcon name="today" className="hq-mode-sun h-4 w-4" />
        </button>
      ))}
    </div>
  );
}

type Row = { kind: "time"; key: string; label: string } | { kind: "item"; key: string; item: FeedItem; first: boolean; last: boolean };

function rows(items: FeedItem[], tz: string): Row[] {
  const out: Row[] = [];
  let prev: FeedItem | null = null;
  items.forEach((it, i) => {
    const t = Date.parse(it.at);
    if (!prev || t - Date.parse(prev.at) > GAP_MS) out.push({ kind: "time", key: `t-${it.id}`, label: timeOf(it.at, tz) });
    const next = items[i + 1];
    const sameAsPrev = !!prev && prev.type === "message" && it.type === "message" && prev.from === it.from && t - Date.parse(prev.at) <= GROUP_MS;
    const sameAsNext =
      !!next &&
      next.type === "message" &&
      it.type === "message" &&
      next.from === it.from &&
      Date.parse(next.at) - t <= GROUP_MS &&
      Date.parse(next.at) - t <= GAP_MS;
    out.push({ kind: "item", key: it.id, item: it, first: !sameAsPrev, last: !sameAsNext });
    prev = it;
  });
  return out;
}

/** The meeting room: the same conversation in Text or Voice. Nothing ever plays without a tap. */
export function RoomFeed({
  items,
  tz,
  chat = "room",
  label = "Meeting room",
  markSeen = false,
  compact = false,
  latestId = "latest",
  chats,
}: {
  items: FeedItem[];
  tz: string;
  /** "room" or a head's private line: each keeps its own Text / Voice pick. */
  chat?: string;
  label?: string;
  markSeen?: boolean;
  compact?: boolean;
  /** The id of the feed's end, which a send comes back to (one per feed on the screen). */
  latestId?: string;
  /** Message id to the chat that sent it (agents only, chats HQ knows): their name above a bubble opens it. */
  chats?: Record<string, string>;
}) {
  const [mode] = useMode(chat);
  useEffect(() => {
    if (!markSeen) return;
    try {
      document.cookie = `${ROOM_SEEN_COOKIE}=${Date.now()}; path=/hq; max-age=${60 * 60 * 24 * 30}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    } catch {
      // cookies blocked: the dot just stays
    }
    // The screen opens at the top (what needs him first); the room is read from its heading, never cut off.
  }, [markSeen]);
  if (items.length === 0)
    return (
      <p className="hq-quiet" data-testid="room-empty">
        {chat === "room" ? LAYER.roomEmpty : "Nothing here yet. Say something and it reaches just them."}
      </p>
    );
  return (
    <ol className="hq-feed" data-mode={mode} aria-label={label}>
      {rows(items, tz).map((r) =>
        r.kind === "time" ? (
          <li key={r.key} className="hq-time">
            {r.label}
          </li>
        ) : (
          <FeedRow key={r.key} item={r.item} first={r.first} last={r.last} mode={mode} canReply={!compact} chat={chats?.[r.item.id] ?? null} />
        ),
      )}
      <li id={latestId} aria-hidden className="hq-latest" />
    </ol>
  );
}

/** A small face (the owner's or the head's); HQ's own notes keep the pixel sun. */
function Avatar({ from }: { from: FeedItem["from"] }) {
  const face = faceOf(from);
  return (
    <span className="hq-avatar" aria-hidden>
      {face ? <Image src={face} alt="" width={44} height={44} className="hq-face" /> : <PixelIcon name={iconOf(from)} className="h-8 w-8" />}
    </span>
  );
}

/** His message for picked heads: their small faces and "Sent to 2" (the COO's copy for the record isn't a pick). */
function SentTo({ to }: { to: NonNullable<FeedMessage["to"]> }) {
  return (
    <span className="hq-sent-to" aria-label={`${SENT.sentTo(to.length)}: ${to.map((r) => titleOf(r)).join(", ")}`} data-testid="sent-to">
      <span className="hq-sent-faces" aria-hidden>
        {to.map((r) => (
          <Image key={r} src={faceOf(r)!} alt="" width={20} height={20} className="hq-face" />
        ))}
      </span>
      <span aria-hidden>{SENT.sentTo(to.length)}</span>
    </span>
  );
}

function FeedRow({
  item,
  first,
  last,
  mode,
  canReply,
  chat,
}: {
  item: FeedItem;
  first: boolean;
  last: boolean;
  mode: ShowMode;
  canReply: boolean;
  chat: string | null;
}) {
  if (item.type === "checkin" && !item.body)
    return (
      <li className="hq-note" data-testid="room-checkin">
        <PixelIcon name={iconOf(item.from)} className="h-4 w-4" />
        {titleOf(item.from)} checked in.
      </li>
    );
  if (item.type === "card")
    return (
      <li className="hq-row" data-from={item.from} data-testid="room-card">
        <Avatar from={item.from} />
        <div className="hq-group">
          <span className="hq-who">{titleOf(item.from)}</span>
          <div className="hq-bubble hq-card-bubble">
            <p className="font-medium">{item.ask}</p>
            {item.status === "pending" ? (
              <Link href="/hq#needs-you" className="hq-link-btn">
                Answer it
              </Link>
            ) : (
              <p className="hq-small">{ANSWER_WORDS[item.status]}</p>
            )}
          </div>
        </div>
      </li>
    );
  const mine = item.from === "owner";
  const body = item.body ?? "";
  const quote = item.type === "message" ? item.quote : null;
  const receipt = item.type === "message" ? item.receipt : null;
  const to = item.type === "message" ? item.to : null;
  // He can answer one of the team's own messages (never HQ's notes); his answer quotes it.
  const reply = canReply && !mine && item.type === "message" && item.from !== "system" ? { id: item.id, from: item.from, body } : null;
  const layer = item.type === "message" && !mine ? item : null;
  const openQuestion = layer?.level === "question" && !layer.answered;
  const extras: Extras = {
    level: layer?.level ?? null,
    toHead: layer?.toHead ?? null,
    open: !!openQuestion,
    answered: !!layer?.answered,
    brief: layer?.brief ?? null,
    pictureId: layer?.pictureId ?? null,
    from: item.from,
  };
  return (
    <li className="hq-row" data-mine={mine ? "" : undefined} data-from={item.from} data-testid={mine ? "room-mine" : "room-message"}>
      {!mine && (last ? <Avatar from={item.from} /> : <span className="hq-avatar-gap" aria-hidden />)}
      <div className="hq-group">
        {!mine &&
          first &&
          (chat ? (
            <a
              href={chat}
              target="_blank"
              rel="noopener noreferrer"
              className="hq-who-link"
              data-testid="room-who-chat"
              aria-label={`Open the ${titleOf(item.from)}'s chat`}
            >
              {titleOf(item.from)}
            </a>
          ) : (
            <span className="hq-who">{titleOf(item.from)}</span>
          ))}
        {mine || mode === "text" ? (
          <TextBubble
            id={item.id}
            body={body}
            quote={quote}
            mine={mine}
            reply={openQuestion ? null : reply}
            extras={extras}
            questionReply={openQuestion ? reply : null}
          />
        ) : (
          <VoiceBubble id={item.id} body={body} quote={quote} reply={openQuestion ? null : reply} extras={extras} questionReply={openQuestion ? reply : null} />
        )}
        {mine && (receipt || to) && (
          <span className="hq-mine-foot">
            {to && <SentTo to={to} />}
            {receipt && <ReceiptLine receipt={receipt} />}
          </span>
        )}
      </div>
    </li>
  );
}

function Quote({ quote }: { quote: { from: FeedItem["from"]; body: string } }) {
  return (
    <span className="hq-quote">
      <span className="hq-quote-who">{titleOf(quote.from)}</span>
      <span>{quote.body}</span>
    </span>
  );
}

/** His message's honest receipt, from records only: sent, seen (an agent's inbox carried it) or answered. */
function ReceiptLine({ receipt }: { receipt: Receipt }) {
  return (
    <span className="hq-receipt" data-receipt={receipt}>
      {receipt !== "sent" && <PixelIcon name="check" className="h-4 w-4" />}
      {RECEIPT[receipt]}
    </span>
  );
}

type Reply = { id: string; from: FeedItem["from"]; body: string } | null;

/** Reply to this one: the Type / Talk bar shows "Replying to …" and sends his words as an answer to it. */
function ReplyButton({ reply }: { reply: NonNullable<Reply> }) {
  const on = useReply()?.id === reply.id;
  return (
    <button
      type="button"
      className="hq-speaker hq-reply-btn"
      aria-pressed={on}
      aria-label={`Reply to ${titleOf(reply.from)}`}
      onClick={() => setReply(on ? null : reply)}
    >
      <PixelIcon name="chat" className="h-4 w-4" />
    </button>
  );
}

/** What the layer adds to a team message (LAYER.md): its level, whether a question is still open, the brief and the picture. */
type Extras = {
  level: FeedMessage["level"];
  toHead: FeedMessage["toHead"];
  open: boolean;
  answered: boolean;
  brief: string | null;
  pictureId: string | null;
  from: FeedItem["from"];
};

const bubbleClass = (x: Extras, voice = false) =>
  `hq-bubble${voice ? " hq-voice" : ""}${x.open ? " hq-card-bubble hq-question" : ""}${x.level ? ` hq-level-${x.level.replace("_", "-")}` : ""}`;

/** The small tag over a levelled message: "Needs you" (open), "Answered", "Heads up" or "Done". */
function LevelTag({ x }: { x: Extras }) {
  const word =
    x.level === "question"
      ? x.answered
        ? LAYER.answeredTag
        : LAYER.needsYouTag
      : x.level === "heads_up"
        ? LAYER.headsUpTag
        : x.level === "done"
          ? LAYER.doneTag
          : x.level === "hand_off"
            ? LAYER.handOffTag
            : x.level === "blocked"
              ? LAYER.blockedTag
              : x.level === "disagreement"
                ? LAYER.disagreementTag
                : x.level === "win"
                  ? LAYER.winTag
                  : null;
  if (!word) return null;
  return (
    <span className="hq-tag" data-tag={x.open ? "ask" : x.level} data-testid="level-tag">
      {(x.level === "done" || x.level === "win") && <PixelIcon name="check" className="h-4 w-4" />}
      {word}
      {x.toHead && (
        <span className="hq-tag-to" data-testid="level-to">
          {" · "}
          {titleOf(x.from)} → {titleOf(x.toHead)}
        </span>
      )}
    </span>
  );
}

/** Under the words: "Sent as" opens the brief the agent wrote for itself; a done's picture opens full size. */
function LayerFoot({ x, reply }: { x: Extras; reply: Reply }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {x.brief && (
        <>
          <button type="button" className="hq-readit" aria-expanded={open} onClick={() => setOpen((o) => !o)} data-testid="sent-as">
            <PixelIcon name="note" className="h-4 w-4" />
            {open ? LAYER.hideBrief : LAYER.sentAs}
          </button>
          {open && (
            <div className="hq-brief" data-testid="brief">
              <p className="hq-brief-label">{x.from === "staff" ? LAYER.briefLabelStaff : LAYER.briefLabel}</p>
              <p className="hq-brief-text">{x.brief}</p>
            </div>
          )}
        </>
      )}
      {x.pictureId && (
        <a href={`/admin/hq/files/${x.pictureId}`} target="_blank" rel="noreferrer" className="hq-thumb" data-testid="done-picture">
          <Image
            src={`/admin/hq/files/${x.pictureId}`}
            alt={`Picture from the ${titleOf(x.from)}`}
            width={96}
            height={96}
            unoptimized
            className="hq-thumb-img"
          />
        </a>
      )}
      {x.open && reply && (
        <button
          type="button"
          className="hq-link-btn hq-q-reply"
          data-testid="question-reply"
          aria-label={`Reply to ${titleOf(reply.from)}`}
          onClick={() => setReply(reply)}
        >
          {LAYER.reply}
        </button>
      )}
    </>
  );
}

function TextBubble({
  id,
  body,
  quote,
  mine,
  reply,
  extras,
  questionReply,
}: {
  id: string;
  body: string;
  quote: { from: FeedItem["from"]; body: string } | null;
  mine: boolean;
  reply: Reply;
  extras: Extras;
  questionReply: Reply;
}) {
  const { playing, toggle } = usePlay(body);
  return (
    <div className={bubbleClass(extras)} data-id={id} data-testid={extras.level ? `bubble-${extras.level}` : undefined}>
      {quote && <Quote quote={quote} />}
      <LevelTag x={extras} />
      <div className="hq-text-row">
        <p className="hq-body">{body}</p>
        {/* His own words never get a speaker; the team's do, in their own 44 px slot at the bubble's end. */}
        {!mine && (
          <button type="button" className="hq-speaker" onClick={toggle} aria-pressed={playing} aria-label={playing ? "Stop reading it" : "Listen"}>
            <PixelIcon name={playing ? "pause" : "voice"} className="h-4 w-4" />
          </button>
        )}
        {reply && <ReplyButton reply={reply} />}
      </div>
      <LayerFoot x={extras} reply={questionReply} />
    </div>
  );
}

function VoiceBubble({
  id,
  body,
  quote,
  reply,
  extras,
  questionReply,
}: {
  id: string;
  body: string;
  quote: { from: FeedItem["from"]; body: string } | null;
  reply: Reply;
  extras: Extras;
  questionReply: Reply;
}) {
  const { playing, progress, toggle } = usePlay(body);
  const [open, setOpen] = useState(false);
  return (
    <div className={bubbleClass(extras, true)} data-id={id} data-testid={extras.level ? `bubble-${extras.level}` : undefined}>
      {quote && <Quote quote={quote} />}
      <LevelTag x={extras} />
      <div className="hq-voice-row">
        <PlayButton playing={playing} onClick={toggle} label="voice note" />
        <Waveform seed={id} progress={progress} />
        <span className="hq-len">{lengthOf(body)}</span>
        {reply && <ReplyButton reply={reply} />}
      </div>
      <button type="button" className="hq-readit" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <PixelIcon name="note" className="h-4 w-4" />
        {open ? "Hide it" : "Read it"}
      </button>
      {open && <p className="hq-body">{body}</p>}
      <LayerFoot x={extras} reply={questionReply} />
    </div>
  );
}
