"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { SkylingSprite } from "@/components/skylings/sprite";
import { skylingDoes, skylingDoing } from "@/components/skylings/activity";
import { cheerSkylings } from "@/components/skylings/night";
import { prefersReducedMotion } from "@/components/motion/gsap";
import type { LiveBlock } from "./skyling-ambient";
import { useSkylingLife } from "./use-skyling-life";
import { useShell } from "@/components/shell/app-shell";
import { askOnToday, TodayOwner, TodayReplyCard, useTodayChat } from "@/app/(app)/_today/today-chat";
import { appHref, isAppPath, viewAtName } from "@/lib/app-routes";
import { desktop, type SkylingOrient } from "./bridge";
import { useMoments } from "./use-moments";
import { DesktopVoice } from "./desktop-voice";
import { IDLE_END_NOTE } from "@/lib/voice-responses";

/** Said once, at the first look, in the bubble: where the circle is. */
const CIRCLE_TIP = "To show me just one part of your screen, tap Circle part of the screen (here, or on the note at the top), or press ⌥ ⇧ Z.";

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
export function SkylingWindow({
  userId,
  name: givenName,
  named,
  live,
  orient: first,
}: {
  userId: string;
  name: string;
  named: boolean;
  live: LiveBlock[];
  orient: SkylingOrient;
}) {
  const { skyling: serverSkyling, companion: choice, tz } = useShell();
  const router = useRouter();
  const { reply, busy } = useTodayChat();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const [hint, setHint] = useState(false);
  const [updateNote, setUpdateNote] = useState(false);
  const hintRef = useRef(false);
  // which side of the screen it stands on, and which way its bubble opens (set by the shell after a drop, never while it is carried)
  const [orient, setOrient] = useState<SkylingOrient>(first);
  const root = useRef<HTMLElement>(null);
  const mirrored = orient.side === "left";
  // press and hold the skyling calls a look (the backup for ⌥ Z): 350 ms, never while it is being dragged; the click that follows is not a tap
  const holdTimer = useRef(0);
  const holdFired = useRef(false);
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
      // a click on the skyling while it points sends it home (and is only that)
      if (pointingNow.current) return desktop()?.pointEnd();
      if (holdFired.current) {
        holdFired.current = false;
        return;
      }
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
  // a look at the screen (⌥ Z or a press and hold): the call starts with the shell's one picture, which the call sends once and drops
  const [look, setLook] = useState<{ image: string; id: number } | null>(null);
  const lookOn = useRef(false);
  // which look the call belongs to, told back to the shell when it ends so a late end never closes a newer look
  const lookId = useRef(0);
  // the skyling is out at a spot it points at (the shell moved the window): its bubble steps aside so nothing covers the spot
  const [pointing, setPointing] = useState(false);
  const pointingNow = useRef(false);
  // which way its pointing arm faces: toward the spot, so the sprite is turned to it while it points
  const [pointToward, setPointToward] = useState<"left" | "right" | null>(null);
  const consent = useRef(aiConsent);
  useEffect(() => {
    consent.current = aiConsent;
  }, [aiConsent]);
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
  useEffect(
    () =>
      desktop()?.onPointPose((on, toward) => {
        pointingNow.current = on;
        setPointing(on);
        setPointToward(on ? toward : null);
        if (on) skylingDoes("point", 6500);
        else if (skylingDoing() === "point") skylingDoes(null);
      }),
    [],
  );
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
  // after a drop the shell flips the window: one clean change with a short fade in (it just appears under reduced motion)
  useEffect(
    () =>
      desktop()?.onOrient((o) => {
        setOrient(o);
        if (!prefersReducedMotion()) root.current?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
      }),
    [],
  );
  useEffect(() => {
    const d = desktop();
    if (!d) return;
    const stops = [
      d.onLookStart((l) => {
        setOpen(true);
        setVoiceNote(null);
        if (!consent.current) {
          setVoiceNote("Allow your skyling to use AI in LifeFlow's settings first, then ask it to look.");
          return d.lookEnded(l.id);
        }
        lookOn.current = true;
        lookId.current = l.id;
        setLook({ image: l.image, id: l.id });
        setTalking(true);
        // the first look says once where the circle button is
        void d.circleHintDue().then((due) => due && setVoiceNote(CIRCLE_TIP));
        // it rises like the sun, short and small (appears in place under reduced motion)
        if (!prefersReducedMotion())
          fx.current?.animate(
            [
              { transform: "translateY(18px) scale(0.94)", opacity: 0.35 },
              { transform: "none", opacity: 1 },
            ],
            { duration: 260, easing: "ease-out" },
          );
      }),
      // a part they circled during the call: it goes into the call as a new picture (the call's own code sends it)
      d.onLookCircled((c) => window.dispatchEvent(new CustomEvent("lf-look-circled", { detail: { image: c.image } }))),
      // ⌥ Z again or Esc: hang up now (unmounting the call ends it)
      // (the shell already counts that look as over, so this call's end, which comes a moment later, must not tell it again: by then a NEW look
      // may have started, and an "ended" with its number would close it, glow and all)
      d.onLookStop(() => {
        lookOn.current = false;
        setLook(null);
        setTalking(false);
      }),
      // a card from the look was saved: the star
      d.onLookCheer(() => {
        cheerSkylings();
      }),
    ];
    return () => stops.forEach((s) => s());
  }, []);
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
    <main
      ref={root}
      className={`fixed inset-0 flex justify-end gap-2 p-3 ${orient.vertical === "down" ? "flex-col-reverse" : "flex-col"} ${mirrored ? "items-start" : "items-end"}`}
      data-testid="desktop-skyling"
      data-side={orient.side}
      data-vertical={orient.vertical}
    >
      <TodayOwner userId={userId} />
      {open && (
        <div
          className={`w-full transition-opacity duration-150 motion-reduce:transition-none ${pointing ? "pointer-events-none opacity-0" : ""}`}
          {...hot}
          data-testid="desktop-bubble"
          data-pointing={pointing}
        >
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
                look={look ?? undefined}
                onIdle={() => setVoiceNote(IDLE_END_NOTE)}
                onCircle={() => desktop()?.lookCircle()}
                onLookNow={(id) => {
                  // a look made in the middle of a call is this call's look: it ends with it (the glow and the note leave with the call)
                  lookOn.current = true;
                  lookId.current = id;
                }}
                onEnd={(error, endedLook) => {
                  // the end of an OLD look's call (it was hung up by the shell a moment ago) never touches the look that has started since
                  if (endedLook !== undefined && endedLook !== lookId.current) return;
                  setTalking(false);
                  setVoiceNote(error);
                  if (lookOn.current) {
                    // the look's call is over: the glow and the note leave, and the picture is gone with the call
                    lookOn.current = false;
                    setLook(null);
                    desktop()?.lookEnded(lookId.current);
                  }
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
        onPointerDown={(e) => {
          life.handlers.onPointerDown(e);
          holdFired.current = false;
          window.clearTimeout(holdTimer.current);
          holdTimer.current = window.setTimeout(() => {
            if (life.dragging.current || pointingNow.current) return;
            holdFired.current = true;
            desktop()?.callLook();
          }, 350);
        }}
        onPointerMove={life.handlers.onPointerMove}
        onPointerUp={() => {
          window.clearTimeout(holdTimer.current);
          life.handlers.onPointerUp();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          desktop()?.showMenu();
        }}
        className="lf-sk-walker touch-none cursor-grab rounded-full active:cursor-grabbing"
        style={{ transform: `translateX(${mirrored ? -life.walk.x : life.walk.x}px)`, transitionDuration: `${life.walk.ms}ms` }}
      >
        <span
          className="lf-sk-flip block"
          style={(pointToward ? pointToward === "left" : life.walk.flip !== mirrored) ? { transform: "scaleX(-1)" } : undefined}
        >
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
