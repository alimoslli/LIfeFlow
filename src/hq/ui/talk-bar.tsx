"use client";
import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { TALK } from "@/server/hq/wording";
import type { HqRole } from "@/server/db/schema";
import { faceOf, titleOf } from "./people";
import { COO, HEADS } from "./roster";
import { HOLD_MS, zoneOf, type Zone } from "./hold";
import { setReply, useReply } from "./reply";

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e?: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
const noSubscribe = () => () => {};
/** Whether he can hold Talk: the browser takes dictation itself and he has a finger, not a mouse (read after hydration). */
function canHoldNow(): boolean {
  if (!recognitionCtor()) return false;
  try {
    return matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}
const useCanHold = () => useSyncExternalStore(noSubscribe, canHoldNow, () => false);

const newId = () => `owner-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Who the To: row offers: the COO, then every head with a department (the CFO's seat is still empty). */
const PICKABLE: { role: HqRole; title: string }[] = [COO, ...HEADS].filter((h) => h.role).map((h) => ({ role: h.role!, title: h.title }));
const isPickable = (from: string): from is HqRole => PICKABLE.some((p) => p.role === from);

/**
 * Type or Talk, docked at the bottom of HQ's one screen and inside a head's sheet, the room and a private line. Talk uses the browser's own dictation
 * (webkitSpeechRecognition, on the device, free): his words appear as he speaks. On a phone he holds Talk and lets go to
 * send, slides left to drop it, or slides up to keep talking hands-free (v6 phone-recording). A tap opens the box and
 * listens hands-free; he sends with one tap. Where the browser has no dictation (often the installed iPhone app), Talk
 * opens the box so the keyboard's own dictation works. Nothing is sent without his finger or a tap, and nothing plays.
 */
export function TalkBar({
  action,
  chat = "room",
  to = "the room",
  startOpen = false,
  pickTo = false,
  typeLabel = "Type",
  fieldId = "hq-say",
}: {
  action: (fd: FormData) => Promise<void>;
  /** "room" or the head's role for a private line. */
  chat?: string;
  /** Who hears it, in words: "the room" or a head's title. */
  to?: string;
  /** Open with the box ready to type (he tapped Message on the Team card). */
  startOpen?: boolean;
  /** The room's To: row (ONE-SCREEN.md): Everyone, or the heads he picks. A reply pre-picks its sender. */
  pickTo?: boolean;
  /** The open-the-box button's word: "Type" in the room, "Message" in a head's sheet. */
  typeLabel?: string;
  /** The text box's id (one per bar on the screen). */
  fieldId?: string;
}) {
  const [open, setOpen] = useState(startOpen);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [clientId, setClientId] = useState(newId);
  /** "hold": his finger is on Talk; "free": he let go up top and it keeps listening hands-free. */
  const [rec, setRec] = useState<null | "hold" | "free">(null);
  const [zone, setZone] = useState<Zone>("send");
  const [started, setStarted] = useState(0);
  const [now, setNow] = useState(0);
  const [missed, setMissed] = useState(false);
  /** The phone refused dictation here (often the home-screen app): say so and hand him the keyboard, never silence. */
  const [deaf, setDeaf] = useState(false);
  const canHold = useCanHold();
  const reply = useReply();
  const showBox = open || !!reply;
  /** The To: row's picks; none is everyone. */
  const [picks, setPicks] = useState<HqRole[]>([]);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  // Replying to a head's message pre-picks that head (he can still add others or pick Everyone).
  if (pickTo && (reply?.id ?? null) !== replyFor) {
    setReplyFor(reply?.id ?? null);
    if (reply && isPickable(reply.from)) setPicks([reply.from]);
  }
  const togglePick = (role: HqRole) => setPicks((cur) => (cur.includes(role) ? cur.filter((r) => r !== role) : [...cur, role]));
  const recognizer = useRef<Recognition | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const textRef = useRef("");
  const wantFocus = useRef(startOpen);
  const press = useRef<{ t: number; x: number; y: number; long: boolean } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const afterEnd = useRef<null | "send" | "drop">(null);
  const swallowClick = useRef(false);

  useEffect(
    () => () => {
      recognizer.current?.stop();
      if (holdTimer.current) clearTimeout(holdTimer.current);
    },
    [],
  );
  // The keyboard comes up only when he asked to type (never under a held Talk).
  useEffect(() => {
    if (showBox && wantFocus.current) {
      wantFocus.current = false;
      box.current?.focus();
    }
  }, [showBox]);
  // The recording's clock, only while it records.
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [rec]);

  const write = (v: string) => {
    textRef.current = v;
    setText(v);
  };
  const openBox = (focus: boolean) => {
    wantFocus.current = focus;
    setOpen(true);
    if (focus && showBox) box.current?.focus();
  };
  const send = () => {
    if (!textRef.current.trim()) {
      setMissed(true);
      return;
    }
    // The form posts through the server action exactly like the Send button.
    requestAnimationFrame(() => form.current?.requestSubmit());
  };

  /** Starts the browser's dictation. False where there is none (the box is open for the keyboard's own dictation). */
  const listen = (): boolean => {
    const Ctor = recognitionCtor();
    openBox(!Ctor);
    if (!Ctor) return false;
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.interimResults = true;
    r.continuous = true;
    const before = textRef.current ? `${textRef.current.trimEnd()} ` : "";
    r.onresult = (e) => {
      let said = "";
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      write(before + said.trimStart());
    };
    r.onend = () => {
      setListening(false);
      recognizer.current = null;
      setRec(null);
      const then = afterEnd.current;
      afterEnd.current = null;
      if (then === "drop") write("");
      if (then === "send") send();
    };
    r.onerror = (e) => {
      // Silence and his own stop are a normal end; anything else means this browser won't listen here.
      const why = e?.error ?? "";
      if (why !== "no-speech" && why !== "aborted") {
        afterEnd.current = null;
        press.current = null;
        setDeaf(true);
        wantFocus.current = true;
        setOpen(true);
        box.current?.focus();
      }
      r.onend?.();
    };
    recognizer.current = r;
    setListening(true);
    setMissed(false);
    setDeaf(false);
    try {
      r.start();
      return true;
    } catch {
      setListening(false);
      recognizer.current = null;
      setDeaf(true);
      return false;
    }
  };
  /** Stops listening, then sends what he said or drops it. */
  const finish = (then: "send" | "drop") => {
    if (recognizer.current) {
      afterEnd.current = then;
      recognizer.current.stop();
      return;
    }
    setRec(null);
    if (then === "drop") write("");
    else send();
  };

  /** A tap (and the keyboard): opens the box and listens hands-free, or stops listening. */
  const tap = () => {
    if (swallowClick.current) {
      swallowClick.current = false;
      return;
    }
    if (listening) {
      recognizer.current?.stop();
      return;
    }
    listen();
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    // Holding is for a finger or a pen; a mouse click is a tap (hands-free, "Done talking" stops it).
    if (!canHold || listening || !e.isPrimary || e.button !== 0 || e.pointerType === "mouse") return;
    // Dictation starts on the press itself (a phone asks for the microphone only from a real touch).
    if (!listen()) return;
    swallowClick.current = true;
    const p = { t: Date.now(), x: e.clientX, y: e.clientY, long: false };
    press.current = p;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // no capture: moves outside the button just aren't seen
    }
    setZone("send");
    holdTimer.current = setTimeout(() => {
      if (press.current !== p) return;
      p.long = true;
      setStarted(p.t);
      setNow(Date.now());
      setRec("hold");
    }, HOLD_MS);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (p) setZone(zoneOf(e.clientX - p.x, e.clientY - p.y));
  };
  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = press.current;
    if (!p) return;
    press.current = null;
    if (holdTimer.current) clearTimeout(holdTimer.current);
    // The click that follows this touch (if any) is already handled; a later one is a new tap.
    setTimeout(() => (swallowClick.current = false), 500);
    // A tap: it keeps listening hands-free in the open box ("Done talking" stops it).
    if (!p.long && Date.now() - p.t < HOLD_MS) return;
    const z = zoneOf(e.clientX - p.x, e.clientY - p.y);
    if (z === "lock") setRec("free");
    else finish(z);
  };
  const onPointerCancel = () => {
    // The browser took the touch (a scroll): keep what he said, hands-free, so nothing is lost or sent.
    const p = press.current;
    if (!p) return;
    press.current = null;
    if (holdTimer.current) clearTimeout(holdTimer.current);
    setTimeout(() => (swallowClick.current = false), 500);
    if (p.long) setRec("free");
  };
  /** After the form has its words: a fresh id and an empty box for the next message. */
  const sent = () => {
    recognizer.current?.stop();
    setClientId(newId());
    write("");
    setReply(null);
    setOpen(false);
    setMissed(false);
    setPicks([]);
  };

  const talkLabel = listening && !rec ? TALK.done : canHold ? TALK.hold : TALK.tap;
  const replyTitle = reply ? titleOf(reply.from) : "";

  return (
    <div className="hq-talkbar" data-open={showBox ? "" : undefined} data-rec={rec ?? undefined}>
      {showBox && (
        <form ref={form} action={action} className="hq-compose-wrap" onSubmit={() => setTimeout(sent, 0)}>
          <input type="hidden" name="clientId" value={clientId} />
          <input type="hidden" name="chat" value={chat} />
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
              onChange={(e) => write(e.target.value)}
              placeholder={listening ? TALK.listening : `Say it to ${to}`}
              className="hq-input"
            />
            <button className="hq-send" aria-label="Send" disabled={!text.trim()}>
              <PixelIcon name="send" className="h-4 w-4" />
            </button>
          </div>
          {deaf && (
            <p className="hq-small hq-missed" role="status" data-testid="talk-deaf">
              {TALK.deaf}
            </p>
          )}
          {missed && !deaf && (
            <p className="hq-small hq-missed" role="status">
              {TALK.noWords}
            </p>
          )}
        </form>
      )}
      <div className="hq-talk-row">
        <button
          type="button"
          className="hq-type"
          onClick={() => {
            if (showBox) {
              setOpen(false);
              setReply(null);
            } else openBox(true);
          }}
          aria-expanded={showBox}
        >
          <PixelIcon name={showBox ? "close" : "pencil"} className="h-4 w-4" />
          {showBox ? "Close" : typeLabel}
        </button>
        <button
          type="button"
          className="hq-talk"
          onClick={tap}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onContextMenu={(e) => e.preventDefault()}
          aria-pressed={listening}
        >
          <PixelIcon name="voice" className="h-4 w-4" />
          {talkLabel}
        </button>
      </div>
      {rec && (
        <div className="hq-recording" data-zone={zone} data-testid="recording" role="dialog" aria-label="Recording">
          <p className="hq-rec-clock">
            <PixelIcon name="voice" className="h-8 w-8" />
            {clock(now - started)}
          </p>
          {reply && (
            <p className="hq-replying">
              <PixelIcon name="chat" className="h-4 w-4" />
              <span className="hq-replying-text">
                <span className="hq-replying-who">{TALK.replyingTo(replyTitle)}</span>
                <span className="hq-replying-body">{reply.body}</span>
              </span>
            </p>
          )}
          <p className="hq-rec-words" aria-live="polite">
            {text || <span className="hq-rec-hint">{TALK.listening}</span>}
          </p>
          <span className="hq-rec-wave" aria-hidden>
            {Array.from({ length: 24 }, (_, i) => (
              <span key={i} style={{ animationDelay: `${(i % 6) * 110}ms` }} />
            ))}
          </span>
          {rec === "hold" ? (
            <div className="hq-rec-targets">
              <p className="hq-rec-lock" data-on={zone === "lock" ? "" : undefined}>
                {TALK.letGoLock}
                <span className="hq-rec-target" aria-hidden>
                  <PixelIcon name="lock" className="h-8 w-8" />
                </span>
              </p>
              <p className="hq-rec-drop" data-on={zone === "drop" ? "" : undefined}>
                <span className="hq-rec-target" aria-hidden>
                  <PixelIcon name="close" className="h-8 w-8" />
                </span>
                {TALK.letGoDrop}
              </p>
              <p className="hq-rec-send">{zone === "send" ? TALK.letGoSend : zone === "drop" ? TALK.drop : TALK.letGoLock}</p>
            </div>
          ) : (
            <div className="hq-rec-free">
              <button type="button" className="hq-btn-ghost hq-rec-btn" onClick={() => finish("drop")}>
                <PixelIcon name="close" className="h-4 w-4" />
                {TALK.drop}
              </button>
              <button type="button" className="hq-talk hq-rec-btn" onClick={() => finish("send")}>
                <PixelIcon name="send" className="h-4 w-4" />
                {TALK.send}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
