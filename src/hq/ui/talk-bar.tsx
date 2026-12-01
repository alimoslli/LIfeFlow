"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { TALK } from "@/server/hq/wording";
import type { HqRole } from "@/server/db/schema";
import { faceOf, titleOf } from "./people";
import { COO, HEADS } from "./roster";
import { setReply, useReply } from "./reply";

const newId = () => `owner-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Who the To: row offers: the COO, then every head with a department. */
const PICKABLE: { role: HqRole; title: string }[] = [COO, ...HEADS].filter((h) => h.role).map((h) => ({ role: h.role!, title: h.title }));
const isPickable = (from: string): from is HqRole => PICKABLE.some((p) => p.role === from);

/**
 * The message box, docked at the bottom of HQ's Home and inside a head's sheet: the room or a private line. Always open,
 * with Send. There is no Talk button (owner, 2026-11-30: the browser's own dictation caught almost nothing he said);
 * he dictates with his keyboard's microphone (Apple's, or Wispr Flow's), which is far better. Nothing is sent without his tap.
 */
export function TalkBar({
  action,
  chat = "room",
  to = "the room",
  startOpen = false,
  pickTo = false,
  fieldId = "hq-say",
  backToRoom = false,
}: {
  action: (fd: FormData) => Promise<void>;
  /** "room" or the head's role for a private line. */
  chat?: string;
  /** Who hears it, in words: "the room" or a head's title. */
  to?: string;
  /** Put the cursor in the box at once (he tapped Message on a head's card). */
  startOpen?: boolean;
  /** The room's To: row (ONE-SCREEN.md): Everyone, or the heads he picks. A reply pre-picks its sender. */
  pickTo?: boolean;
  /** Kept for callers; the box no longer opens behind a button. */
  typeLabel?: string;
  /** The text box's id (one per bar on the screen). */
  fieldId?: string;
  /** Sent from the room sheet: the page comes back to the room, not to Home. */
  backToRoom?: boolean;
}) {
  const [text, setText] = useState("");
  const [clientId, setClientId] = useState(newId);
  const reply = useReply();
  /** The To: row's picks; none is everyone. */
  const [picks, setPicks] = useState<HqRole[]>([]);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  // Replying to a head's message pre-picks that head (he can still add others or pick Everyone).
  if (pickTo && (reply?.id ?? null) !== replyFor) {
    setReplyFor(reply?.id ?? null);
    if (reply && isPickable(reply.from)) setPicks([reply.from]);
  }
  const togglePick = (role: HqRole) => setPicks((cur) => (cur.includes(role) ? cur.filter((r) => r !== role) : [...cur, role]));
  const box = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  // The keyboard comes up when he asked for it (Message on a head's card), or when he taps Reply on a message.
  useEffect(() => {
    if (startOpen || reply) box.current?.focus();
  }, [startOpen, reply]);

  /** After the form has its words: a fresh id and an empty box for the next message. */
  const sent = () => {
    setClientId(newId());
    setText("");
    setReply(null);
    setPicks([]);
  };
  const replyTitle = reply ? titleOf(reply.from) : "";

  return (
    <div className="hq-talkbar" data-open="">
      <form ref={form} action={action} className="hq-compose-wrap" onSubmit={() => setTimeout(sent, 0)}>
        <input type="hidden" name="clientId" value={clientId} />
        <input type="hidden" name="chat" value={chat} />
        {backToRoom && <input type="hidden" name="back" value="room" />}
        {pickTo && picks.map((r) => <input key={r} type="hidden" name="to" value={r} />)}
        {reply && <input type="hidden" name="replyTo" value={reply.id} />}
        {reply && (
          <div className="hq-replying" data-testid="replying">
            <PixelIcon name="chat" className="h-4 w-4" />
            <span className="hq-replying-text">
              <span className="hq-replying-who">{TALK.replyingTo(replyTitle)}</span>
              <span className="hq-replying-body">{reply.body}</span>
            </span>
            <button type="button" className="hq-speaker" aria-label="Not a reply" onClick={() => setReply(null)}>
              <PixelIcon name="close" className="h-4 w-4" />
            </button>
          </div>
        )}
        {pickTo && (
          <div className="hq-to" role="group" aria-label="Who hears it" data-testid="to-row">
            <span className="hq-to-label" aria-hidden>
              To:
            </span>
            <button type="button" className="hq-to-chip hq-to-all" aria-pressed={picks.length === 0} onClick={() => setPicks([])}>
              Everyone
            </button>
            {PICKABLE.map((p) => (
              <button
                key={p.role}
                type="button"
                className="hq-to-chip"
                aria-pressed={picks.includes(p.role)}
                aria-label={p.title}
                title={p.title}
                onClick={() => togglePick(p.role)}
              >
                <Image src={faceOf(p.role)!} alt="" width={28} height={28} className="hq-face" />
              </button>
            ))}
          </div>
        )}
        <div className="hq-compose">
          <label className="sr-only" htmlFor={fieldId}>
            {chat === "room" ? "Your message to the room" : `Your message to ${to}`}
          </label>
          <textarea
            id={fieldId}
            ref={box}
            name="text"
            rows={2}
            maxLength={1000}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Say it to ${to}`}
            className="hq-input"
          />
          <button className="hq-send" aria-label="Send" disabled={!text.trim()}>
            <PixelIcon name="send" className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
