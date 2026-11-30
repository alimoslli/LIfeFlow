"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useFormStatus } from "react-dom";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { OWNER_RULES, RECEIPT, SENT } from "@/server/hq/wording";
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
  ruleAction,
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
  /** Saves one of his messages as a rule (Track 1 step 8); without it his bubbles offer nothing. */
  ruleAction?: (fd: FormData) => Promise<void>;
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
        {chat === "room" ? "Nobody's said anything yet. The team posts here as they work." : "Nothing here yet. Say something and it reaches just them."}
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
          <FeedRow
            key={r.key}
            item={r.item}
            first={r.first}
            last={r.last}
            mode={mode}
            canReply={!compact}
            chat={chat}
            ruleAction={compact ? undefined : ruleAction}
          />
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
  ruleAction,
}: {
  item: FeedItem;
  first: boolean;
  last: boolean;
  mode: ShowMode;
  canReply: boolean;
  chat: string;
  ruleAction?: (fd: FormData) => Promise<void>;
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
  const rule = item.type === "message" && mine ? item.rule : null;
  // He can answer one of the team's own messages (never HQ's notes); his answer quotes it.
  const reply = canReply && !mine && item.type === "message" && item.from !== "system" ? { id: item.id, from: item.from, body } : null;
  return (
    <li className="hq-row" data-mine={mine ? "" : undefined} data-from={item.from} data-testid={mine ? "room-mine" : "room-message"}>
      {!mine && (last ? <Avatar from={item.from} /> : <span className="hq-avatar-gap" aria-hidden />)}
      <div className="hq-group">
        {!mine && first && <span className="hq-who">{titleOf(item.from)}</span>}
        {mine || mode === "text" ? (
          <TextBubble id={item.id} body={body} quote={quote} mine={mine} reply={reply} />
        ) : (
          <VoiceBubble id={item.id} body={body} quote={quote} reply={reply} />
        )}
        {mine && (receipt || to) && (
          <span className="hq-mine-foot">
            {to && <SentTo to={to} />}
            {receipt && <ReceiptLine receipt={receipt} />}
          </span>
        )}
        {rule === "offer" && ruleAction && <RuleOffer id={item.id} chat={chat} action={ruleAction} />}
        {rule && rule !== "offer" && (
          <span className="hq-rule-mark" data-testid="rule-mark">
            <PixelIcon name="check" className="h-4 w-4" />
            {rule.for === "everyone" ? OWNER_RULES.isRule : OWNER_RULES.isRuleFor(titleOf(rule.for))}
          </span>
        )}
      </div>
    </li>
  );
}

/**
 * "Make this a rule for everyone?" under his own message when it reads like a correction (plain word checks on the
 * server, never AI). One tap saves it; the server takes his words from its own record, never from this form. In a private
 * chat a second tap keeps it just for that head.
 */
function RuleOffer({ id, chat, action }: { id: string; chat: string; action: (fd: FormData) => Promise<void> }) {
  return (
    <form action={action} className="hq-rule-offer" data-testid="rule-offer">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="chat" value={chat} />
      <RuleButtons chat={chat} />
    </form>
  );
}

function RuleButtons({ chat }: { chat: string }) {
  const { pending } = useFormStatus();
  return (
    <>
      <button name="for" value="everyone" className="hq-rule-btn" aria-disabled={pending || undefined}>
        <PixelIcon name="plus" className="h-4 w-4" />
        {OWNER_RULES.offer}
      </button>
      {chat !== "room" && (
        <button name="for" value={chat} className="hq-rule-btn hq-rule-btn-quiet" aria-disabled={pending || undefined}>
          {OWNER_RULES.justFor(titleOf(chat as FeedItem["from"]))}
        </button>
      )}
    </>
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

function TextBubble({
  id,
  body,
  quote,
  mine,
  reply,
}: {
  id: string;
  body: string;
  quote: { from: FeedItem["from"]; body: string } | null;
  mine: boolean;
  reply: Reply;
}) {
  const { playing, toggle } = usePlay(body);
  return (
    <div className="hq-bubble" data-id={id}>
      {quote && <Quote quote={quote} />}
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
    </div>
  );
}

function VoiceBubble({ id, body, quote, reply }: { id: string; body: string; quote: { from: FeedItem["from"]; body: string } | null; reply: Reply }) {
  const { playing, progress, toggle } = usePlay(body);
  const [open, setOpen] = useState(false);
  return (
    <div className="hq-bubble hq-voice" data-id={id}>
      {quote && <Quote quote={quote} />}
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
    </div>
  );
}
