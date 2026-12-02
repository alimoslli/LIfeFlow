"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { SkylingSprite } from "@/components/skylings/sprite";
import { skylingDoes, skylingDoing } from "@/components/skylings/activity";
import type { LiveBlock } from "./skyling-ambient";
import { useSkylingLife } from "./use-skyling-life";
import { useShell } from "@/components/shell/app-shell";
import { askOnToday, TodayOwner, TodayReplyCard, useTodayChat } from "@/app/(app)/_today/today-chat";
import { appHref, isAppPath, viewAtName } from "@/lib/app-routes";
import { desktop } from "./bridge";
import { useMoments } from "./use-moments";
import { DesktopVoice } from "./desktop-voice";

/**
 * LifeFlow for Mac's skyling window (ADR 0036): the person's own skyling, drawn by the app's sprite with its real poses, on a
 * transparent window that lets the mouse through everywhere except the character and the bubble. Drag moves the window; a click
 * (no drag) opens the chat bubble, which is the app's own reply card over the same /api/jarvis/chat with all its limits.
 *
 * It is alive (owner, 2026-12-01): it changes with the sky while the window stays open (a handover, minute by minute, the same
 * rule as Today), notices a hover, jumps on a double-click, wiggles when petted, is surprised when picked up and stretches when
 * put down, wakes when poked in its sleep, and between those does what the real day says (skyling-ambient.ts). Never a model or
 * the network. With reduced motion the idle life and walking stay still; the reactions still play (CLAUDE.md, Motion).
 */
export function SkylingWindow({ userId, name: givenName, named, live }: { userId: string; name: string; named: boolean; live: LiveBlock[] }) {
  const { skyling: serverSkyling, companion: choice, tz } = useShell();
  const router = useRouter();
  const { reply, busy } = useTodayChat();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const [hint, setHint] = useState(false);
  const [updateNote, setUpdateNote] = useState(false);
  const hintRef = useRef(false);
  useEffect(() => {
    hintRef.current = hint;
  }, [hint]);
  const life = useSkylingLife({
    choice,
    tz,
    first: serverSkyling ?? null,
    live,
    given: named ? givenName : null,
    open,
    onClick: () => {
      // a tap while the hint is up keeps the bubble open for the chat (the hint just goes); otherwise it opens and closes it
      setOpen((o) => (hintRef.current ? true : !o));
      setHint(false);
      window.setTimeout(() => box.current?.focus(), 50);
    },
  });
  // it goes by its own name, which follows whoever is up unless the person named it
  const name = life.name;
  const places = [...new Set((reply?.tools ?? []).flatMap((t) => (t.status === "ok" && t.viewAt && isAppPath(t.viewAt) ? [t.viewAt] : [])))];
  const [text, setText] = useState("");
  // live voice: started from the mic in the bubble or "Talk to <name>" in the menu bar, both a tap by the person
  const { aiConsent } = useShell();
  const [talking, setTalking] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  // whatever the chat or a call saves (or undoes) shows in the day box at once: the shell passes the nudge on (no content)
  const refresh = useCallback(() => {
    router.refresh();
    desktop()?.notifyChanged();
  }, [router]);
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
  // the shell found a newer LifeFlow for Mac: said once, in the bubble, with where to click
  useEffect(() => {
    let timer = 0;
    const ask = () =>
      void desktop()
        ?.updateDue()
        .then((due) => {
          if (!due) return;
          setUpdateNote(true);
          setOpen(true);
          timer = window.setTimeout(() => (setUpdateNote(false), setOpen(false)), 14_000);
        });
    ask();
    const stop = desktop()?.onUpdateReady(ask);
    return () => {
      stop?.();
      window.clearTimeout(timer);
    };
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
  const hot = {
    onPointerEnter: () => {
      desktop()?.setInteractive(true);
      life.handlers.onPointerEnter();
    },
    onPointerLeave: () => {
      life.handlers.onPointerLeave();
      if (!life.dragging.current) desktop()?.setInteractive(false);
    },
  };
  // petting: a happy wiggle (transform only; a reaction, so it plays with reduced motion too)
  const fx = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (life.wiggle === 0) return;
    fx.current?.animate(
      [
        { transform: "rotate(0) scale(1)" },
        { transform: "rotate(-7deg) scale(1.04, 0.96)", offset: 0.2 },
        { transform: "rotate(6deg) scale(0.97, 1.04)", offset: 0.4 },
        { transform: "rotate(-5deg) scale(1.03, 0.97)", offset: 0.6 },
        { transform: "rotate(3deg)", offset: 0.8 },
        { transform: "rotate(0) scale(1)" },
      ],
      { duration: 1000, easing: "ease-in-out" },
    );
  }, [life.wiggle]);

  // thinking while it works on your answer (the reply then waves, in send)
  useEffect(() => {
    if (busy) skylingDoes("think", 60_000);
    else if (skylingDoing() === "think") skylingDoes(null);
  }, [busy]);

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
                Right-click me to bring in your day box, or use the sun in your menu bar.
              </p>
            )}
            {updateNote && (
              <p className="px-1 text-sm text-text-2" data-testid="desktop-update-note">
                A new version of LifeFlow is ready. Right-click me and choose Update LifeFlow.
              </p>
            )}
            {reply && !talking && <TodayReplyCard name={name} refresh={refresh} />}
            {/* a "show me" answer: where the change can be seen, in LifeFlow (tools return it as viewAt) */}
            {places.length > 0 && (
              <div className="flex flex-wrap gap-2" data-testid="desktop-places">
                {places.map((href) => (
                  <button key={href} type="button" onClick={() => desktop()?.openInBrowser(appHref(href))} className="lf-sb lf-sb-app lf-sb-sm">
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
                  onChange={(e) => {
                    setText(e.target.value);
                    // typing: it thinks along (a moment after each key)
                    if (e.target.value.trim()) skylingDoes("think", 2500);
                    else if (skylingDoing() === "think") skylingDoes(null);
                  }}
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
        data-skyling={life.key}
        data-phase={life.phase}
        {...hot}
        onPointerDown={life.handlers.onPointerDown}
        onPointerMove={life.handlers.onPointerMove}
        onPointerUp={life.handlers.onPointerUp}
        onContextMenu={(e) => {
          e.preventDefault();
          desktop()?.showMenu();
        }}
        className="lf-sk-walker touch-none cursor-grab rounded-full active:cursor-grabbing"
        style={{ transform: `translateX(${life.walk.x}px)`, transitionDuration: `${life.walk.ms}ms` }}
      >
        <span className="lf-sk-flip block" style={life.walk.flip ? { transform: "scaleX(-1)" } : undefined}>
          <span
            ref={fx}
            className={`lf-sk-fx block ${life.phase === "leaving" ? "lf-sk-leave" : life.phase === "arriving" ? (life.float ? "lf-sk-arrive-moon" : "lf-sk-arrive") : ""}${life.float ? " lf-sk-float" : ""}`}
          >
            <SkylingSprite
              companion={life.key}
              night={life.night}
              glow={life.glow}
              float={life.float}
              ambient={life.ambient}
              busy={life.walk.moving}
              sleeping={life.sleeping}
              hopOnClick={false}
              className={`block drop-shadow-lg ${life.float ? "h-[138px] w-[138px]" : "h-[110px] w-[110px]"}`}
            />
          </span>
        </span>
      </button>
    </main>
  );
}
