"use client";
import { useEffect, useRef, useState } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Type or Talk, at the bottom of Home and the room. Talk uses the browser's own dictation (webkitSpeechRecognition, on
 * the device, free): his words appear in the box as he speaks and he sends with one tap. Where the browser has none
 * (often the installed iPhone app), Talk opens the box so the keyboard's own dictation works. Nothing is sent on its own.
 */
export function TalkBar({ action }: { action: (fd: FormData) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [clientId, setClientId] = useState("");
  const rec = useRef<Recognition | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => rec.current?.stop(), []);
  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);
  /** Opens the box with a fresh id for this message, so a double tap or a retry saves it once. */
  const openBox = () => {
    setClientId((id) => id || `owner-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
    setOpen(true);
  };

  const talk = () => {
    if (listening) {
      rec.current?.stop();
      return;
    }
    openBox();
    const Ctor = recognitionCtor();
    if (!Ctor) return; // the box is open; the keyboard's own dictation takes it from here
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.interimResults = true;
    r.continuous = true;
    const before = text ? `${text.trimEnd()} ` : "";
    r.onresult = (e) => {
      let said = "";
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      setText(before + said.trimStart());
    };
    r.onend = () => {
      setListening(false);
      rec.current = null;
    };
    r.onerror = r.onend;
    rec.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
      rec.current = null;
    }
  };

  return (
    <div className="hq-talkbar" data-open={open ? "" : undefined}>
      {open && (
        <form action={action} className="hq-compose" onSubmit={() => rec.current?.stop()}>
          <input type="hidden" name="clientId" value={clientId} />
          <label className="sr-only" htmlFor="hq-say">
            Your message to the room
          </label>
          <textarea
            id="hq-say"
            ref={box}
            name="text"
            rows={2}
            maxLength={1000}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={listening ? "Listening…" : "Say it to the room"}
            className="hq-input"
          />
          <button className="hq-send" aria-label="Send" disabled={!text.trim()}>
            <PixelIcon name="send" className="h-4 w-4" />
          </button>
        </form>
      )}
      <div className="hq-talk-row">
        <button type="button" className="hq-type" onClick={() => (open ? setOpen(false) : openBox())} aria-expanded={open}>
          <PixelIcon name={open ? "close" : "pencil"} className="h-4 w-4" />
          {open ? "Close" : "Type"}
        </button>
        <button type="button" className="hq-talk" onClick={talk} aria-pressed={listening}>
          <PixelIcon name="voice" className="h-4 w-4" />
          {listening ? "Done talking" : "Talk"}
        </button>
      </div>
    </div>
  );
}
