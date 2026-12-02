"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { SkylingSprite } from "@/components/skylings/sprite";
import { skylingDoes } from "@/components/skylings/activity";
import { useShell } from "@/components/shell/app-shell";
import { askOnToday, TodayOwner, TodayReplyCard, useTodayChat } from "@/app/(app)/_today/today-chat";
import { isAppPath, viewAtName } from "@/lib/app-routes";
import { desktop } from "./bridge";
import { useMoments } from "./use-moments";
import { DesktopVoice } from "./desktop-voice";

const DRAG_PX = 4;

/**
 * LifeFlow for Mac's skyling window (ADR 0036): the person's own skyling, drawn by the app's sprite with its real poses, on a
 * transparent window that lets the mouse through everywhere except the character and the bubble. Drag moves the window; a click
 * (no drag) opens the chat bubble, which is the app's own reply card over the same /api/jarvis/chat with all its limits.
 */
export function SkylingWindow({ userId, name, sleepingNow }: { userId: string; name: string; sleepingNow: boolean }) {
  const { skyling } = useShell();
  const router = useRouter();
  const { reply, busy } = useTodayChat();
  const [open, setOpen] = useState(false);
  const places = [...new Set((reply?.tools ?? []).flatMap((t) => (t.status === "ok" && t.viewAt && isAppPath(t.viewAt) ? [t.viewAt] : [])))];
  const [text, setText] = useState("");
  // live voice: started from the mic in the bubble or "Talk to <name>" in the menu bar, both a tap by the person
  const { aiConsent } = useShell();
  const [talking, setTalking] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const refresh = useCallback(() => router.refresh(), [router]);
  // a star or sun the app earned (anywhere) plays here, next to the character
  const character = useRef<HTMLButtonElement>(null);
  const where = useCallback(() => character.current?.getBoundingClientRect() ?? null, []);
  useMoments({ at: where });

  // it says hello when it appears
  useEffect(() => {
    const t = window.setTimeout(() => skylingDoes("wave", 2400), 600);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => desktop()?.setName(name), [name]);
  // the first time after the first connection: one short line on where the rest is (the menu bar's sun can be hidden)
  const [hint, setHint] = useState(false);
  useEffect(() => {
    let timer = 0;
    void desktop()
      ?.hintDue()
      .then((due) => {
        if (!due) return;
        setHint(true);
        setOpen(true);
        timer = window.setTimeout(() => (setHint(false), setOpen(false)), 12_000);
      });
    return () => window.clearTimeout(timer);
  }, []);
  const startTalk = useCallback(async () => {
    setOpen(true);
    setVoiceNote(null);
    if (!aiConsent) return setVoiceNote(`Allow ${name} to use AI in LifeFlow's settings first, then talk.`);
    const mic = await (desktop()?.armMic() ?? Promise.resolve({ ok: true }));
    if (!mic.ok) return setVoiceNote(mic.reason ?? "Microphone access is off for LifeFlow.");
    setTalking(true);
  }, [aiConsent, name]);
  // the menu bar's "Talk to <name>" (the shell armed the mic when it was clicked)
  const talkMenu = useRef(startTalk);
  useEffect(() => {
    talkMenu.current = async () => {
      setOpen(true);
      setVoiceNote(null);
      if (!aiConsent) return setVoiceNote(`Allow ${name} to use AI in LifeFlow's settings first, then talk.`);
      setTalking(true);
    };
  });
  useEffect(() => desktop()?.onTalk(() => void talkMenu.current()), []);
  // click-through: the window takes the mouse only over the character and the bubble
  useEffect(() => {
    desktop()?.setInteractive(false);
  }, []);
  const hot = { onPointerEnter: () => desktop()?.setInteractive(true), onPointerLeave: () => !dragging.current && desktop()?.setInteractive(false) };

  // drag the character to move the window; a click that didn't move is a tap
  const dragging = useRef(false);
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return; // a right-click is the menu, not a tap
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.screenX, y: e.screenY, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dx = e.screenX - s.x;
    const dy = e.screenY - s.y;
    if (!s.moved && Math.hypot(dx, dy) < DRAG_PX) return;
    s.moved = true;
    dragging.current = true;
    desktop()?.moveBy(dx, dy);
    s.x = e.screenX;
    s.y = e.screenY;
  };
  const onUp = () => {
    const s = start.current;
    if (!s) return;
    start.current = null;
    if (s?.moved) {
      dragging.current = false;
      desktop()?.dragEnd();
    } else {
      // a tap while the hint is up keeps the bubble open for the chat (the hint just goes); otherwise it opens and closes it
      setOpen((o) => (hint ? true : !o));
      setHint(false);
      window.setTimeout(() => box.current?.focus(), 50);
    }
  };

  async function send() {
    const q = text.trim();
    if (!q || busy) return;
    setText("");
    await askOnToday(q, refresh);
    // it waves when it's done
    skylingDoes("wave", 2000);
  }

  return (
    <main className="fixed inset-0 flex flex-col items-end justify-end gap-2 p-3" data-testid="desktop-skyling">
      <TodayOwner userId={userId} />
      {open && (
        <div className="w-full" {...hot} data-testid="desktop-bubble">
          <div className="lf-desktop-bubble flex max-h-[calc(100dvh-10.5rem)] flex-col gap-2 overflow-y-auto overscroll-contain rounded-[1.5rem] bg-surface p-3 shadow-lift ring-1 ring-border/70">
            {hint && (
              <p className="px-1 text-sm text-text-2" data-testid="desktop-hint">
                Right-click me, or use the sun in your menu bar, for the rest.
              </p>
            )}
            {reply && !talking && <TodayReplyCard name={name} refresh={refresh} />}
            {/* a "show me" answer: where the change can be seen, in LifeFlow (tools return it as viewAt) */}
            {places.length > 0 && (
              <div className="flex flex-wrap gap-2" data-testid="desktop-places">
                {places.map((href) => (
                  <button key={href} type="button" onClick={() => desktop()?.openInBrowser(href)} className="lf-sb lf-sb-app lf-sb-sm">
                    Open {viewAtName(href)}
                  </button>
                ))}
              </div>
            )}
            {voiceNote && (
              <p className="px-1 text-sm text-text-2" role="alert" data-testid="desktop-voice-note">
                {voiceNote}
              </p>
            )}
            {talking && (
              <DesktopVoice
                name={name}
                refresh={refresh}
                onEnd={(error) => {
                  setTalking(false);
                  setVoiceNote(error);
                  // it says goodbye with a wave when a call ends well
                  if (!error) skylingDoes("wave", 1600);
                }}
              />
            )}
            {/* while it talks, the call is the bubble: typing waits until it ends */}
            {!talking && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
                className="lf-ask flex min-h-12 items-center gap-2 rounded-[1.25rem] bg-surface-2 py-1 pr-1.5 pl-4 focus-within:ring-2 focus-within:ring-accent"
              >
                <input
                  ref={box}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={500}
                  aria-label={`Message ${name}`}
                  placeholder={`Message ${name}…`}
                  className="min-w-0 flex-1 bg-transparent text-[0.9375rem] outline-none placeholder:text-muted"
                />
                <button
                  type="button"
                  onClick={() => void startTalk()}
                  disabled={busy || talking}
                  aria-label={`Talk to ${name}`}
                  title={`Talk to ${name}`}
                  data-testid="desktop-mic"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-text disabled:opacity-40"
                >
                  <PixelIcon name="voice" className="h-4 w-4" />
                </button>
                <button
                  type="submit"
                  disabled={busy || !text.trim()}
                  aria-label="Send"
                  className="lf-send flex h-9 w-9 shrink-0 items-center justify-center rounded-[0.75rem]"
                >
                  <PixelIcon name="send" className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      <button
        ref={character}
        type="button"
        aria-label={`${name}. Click to talk, drag to move.`}
        aria-expanded={open}
        data-testid="desktop-character"
        {...hot}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onContextMenu={(e) => {
          e.preventDefault();
          desktop()?.showMenu();
        }}
        className="touch-none cursor-grab rounded-full active:cursor-grabbing"
      >
        <SkylingSprite companion={skyling} sleeping={sleepingNow} className="block h-[110px] w-[110px] drop-shadow-lg" />
      </button>
    </main>
  );
}
