"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { prefersReducedMotion } from "@/components/motion/gsap";
import { isSplashActive, onSplashEnd } from "@/components/motion/intro";
import { skylingDoes } from "@/components/skylings/activity";
import { SKYLINGS_CHEER } from "@/components/skylings/night";
import { celebrate, hop } from "@/components/motion/burst";
import type { ClockData, ClockItem } from "@/lib/day-clock";
import type { TodayMode } from "@/lib/theme";
import { createDayClock, type ClockUi, type DayClockHandle } from "./engine";
import { createSky } from "./sky";
import { watchComingBack } from "./come-back";
import { PinSheet } from "./pin-sheet";
import { toast } from "@/components/ui/toaster";
import { toggleTaskAction } from "@/app/(app)/tasks/actions";
import { toggleAssignmentAction } from "@/app/(app)/school/actions";
import { toggleHandInAction } from "@/app/(app)/calendar/actions";
import { LOOK_STOP, SHOW_STOP } from "@/lib/today-stop";
import { blockForEditAction } from "@/app/(app)/_today/actions";
import { BlockSheet, type Block } from "@/app/(app)/plan/block-editor";
import "./day-clock.css";
import { WIDGET_CHANGED } from "@/lib/native-widget";
import { PixelIcon } from "@/components/pixel/pixel-icon";

/**
 * The v3 home: your day as the sky (Day Sky, owner 2026-11-09), which pours into the timeline of your week
 * (docs/design/clock/spec.md section 8; concept docs/design/companions/day-sky.html).
 * React renders the skeleton once; the engine draws and moves it. New data from the server (a refresh)
 * is handed to the running engine instead of rebuilding the page.
 */
/** The same action the stop card's Done runs (a to-do, an assignment or a hand-in), so a tick from anywhere is one rule on the server. */
export function flipClockItem(it: Pick<ClockItem, "origin" | "ref">) {
  const ref = it.ref ?? "";
  const done = it.origin === "assignment" ? toggleAssignmentAction(ref) : it.origin === "event" ? toggleHandInAction(ref) : toggleTaskAction(ref);
  // the iPhone widget (if there is one) is made again after a tick
  void done.then(() => window.dispatchEvent(new Event(WIDGET_CHANGED)));
  return done;
}

export function DayClock({
  data,
  mode = "full",
  companion,
  open,
  clash = false,
  still = false,
  compact = false,
  bleed = false,
  panel = false,
  onOpenStop,
  undoable = false,
  onUi,
  onControls,
  bar,
  example,
  children,
}: {
  /** LifeFlow for Mac's box: its own bar follows the clock (open or closed, a card, turned away from now, which day). */
  onUi?: (ui: ClockUi) => void;
  /** LifeFlow for Mac's box: its own bar (back, steppers, close), drawn inside the clock so it takes the sky's ink. */
  bar?: React.ReactNode;
  /** LifeFlow for Mac's box: gives its bar the clock's handle (step, fold, open). */
  onControls?: (handle: DayClockHandle | null) => void;
  /** LifeFlow for Mac: the sky and the line fill the whole window, with no card of their own inside it. */
  bleed?: boolean;
  /**
   * LifeFlow for Mac's box: it only moves under a press and drag (a wheel or trackpad passing over it does nothing), and anything
   * that needs a sheet (Edit, Pin) opens LifeFlow instead, so a sheet is never drawn inside, and cut off by, the small window.
   */
  panel?: boolean;
  /** LifeFlow for Mac: a stop's "Open" goes here (the person's browser) instead of navigating this window. */
  onOpenStop?: (href: string) => void;
  /** LifeFlow for Mac: a tick offers Undo (the same action again; the star goes back with it). */
  undoable?: boolean;
  /** Only the line, filling a short window (LifeFlow for Mac's medium timeline widget). */
  compact?: boolean;
  /** A made-up example (waitlist explainer): cards are read-only, nothing can be pinned, edited or opened, no refresh. "now" is the real time unless one is given. */
  example?: { now?: number };
  data: ClockData;
  /** Today's note is a clash: after its hello, the skyling looks surprised for a moment. */
  clash?: boolean;
  /** A still picture (the iPhone widget's frames): the skyling does not say hello. */
  still?: boolean;
  /** Set to pour the sky into the week (true) or fold it back (false); left out, only the person opens it. */
  open?: boolean;
  mode?: TodayMode;
  /** The person's companion (lib/companions); the default until they pick. */
  companion?: string | null;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const engine = useRef<DayClockHandle | null>(null);
  // the skyling says hello when you come (after the opening screen), and looks surprised at a clash (owner, 2026-11-11), with
  // reduced motion too (owner, 2026-11-12: "i want the reactions ... that's not enough motion")
  useEffect(() => {
    if (still) return;
    let later = 0;
    const hello = () => {
      skylingDoes("wave", 2400);
      if (clash) later = window.setTimeout(() => skylingDoes("surprised", 2200), 2800);
    };
    if (isSplashActive()) {
      const off = onSplashEnd(hello);
      return () => (off(), window.clearTimeout(later));
    }
    const t = window.setTimeout(hello, 500);
    return () => (window.clearTimeout(t), window.clearTimeout(later));
  }, [clash, still]);
  const router = useRouter();
  const openStop = useRef(onOpenStop);
  const canUndo = useRef(undoable);
  const ui = useRef(onUi);
  const ctl = useRef(onControls);
  useEffect(() => {
    openStop.current = onOpenStop;
    canUndo.current = undoable;
    ui.current = onUi;
    ctl.current = onControls;
  });
  const isExample = !!example;
  const isPanel = panel;
  const exampleNow = example?.now;
  const first = useRef(data);
  // Where a new pin goes (minutes from the start of today), while its sheet is open.
  const [pinAt, setPinAt] = useState<number | null>(null);
  // The thing being edited from its card (an event, a shift or an assignment), in the same sheet as Plan.
  const [editing, setEditing] = useState<Exclude<Block, { origin: "task" }> | null>(null);

  // A sync can land while Today sits open: when the person comes back to it, read again, at most once a minute, never on a
  // timer (a save through `mutate` already brings the page back with its answer).
  useEffect(() => {
    if (isExample || isPanel) return;
    return watchComingBack(() => router.refresh());
  }, [isExample, isPanel, router]);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    // The iOS 18 switch tap is the only web haptic on iPhone; React doesn't know the attribute, so it's set here.
    root.querySelector("[data-dc=hap] input")?.setAttribute("switch", "");
    const reduced = prefersReducedMotion();
    const sky = createSky(root, reduced);
    engine.current = createDayClock(root, first.current, {
      sky: sky.draw,
      pileAt: sky.pileAt,
      onOpen: (href) => !isExample && (openStop.current ? openStop.current(href) : router.push(href)),
      onNewDay: () => !isExample && router.refresh(),
      // in the box nothing pins (a sheet would not fit the small window and was once left open, cut off): pinning is in LifeFlow
      onPin: ({ start }) => !isExample && !isPanel && setPinAt(start),
      // Done right on the card: the same actions as To-dos and School; the line refreshes in place.
      onDone: async (it, at) => {
        if (!it.ref) return;
        const flip = () => flipClockItem(it);
        const r = await flip();
        if (r?.ok) {
          // the moment it's done: sparks from where it was done, and the skyling on the line jumps for joy
          celebrate(at, "small");
          hop(root.querySelector(".dc-now-who"));
          sky.cheer();
          toast(r.message ?? `Done: ${it.title}.`, {
            tone: "success",
            action: canUndo.current
              ? {
                  label: "Undo",
                  run: async () => {
                    const back = await flip();
                    toast(back?.ok ? (back.message ?? "Undone.") : (back?.error ?? "Couldn't undo."), { tone: back?.ok ? "success" : "danger" });
                    if (!back?.ok) router.refresh();
                  },
                }
              : undefined,
          });
          // The save's own answer carries the refreshed page (the action revalidates), so the line updates from it. Asking
          // again here drew Today twice and fetched every tab twice for one tick (205 database statements, measured).
        } else {
          toast(r?.error ?? "That didn't save. Try again.", { tone: "danger" });
          router.refresh(); // nothing was saved: put the line back as the server has it
        }
      },
      onEdit: async (it) => {
        if (isPanel) return openStop.current?.(it.href);
        const b = await blockForEditAction(it.id);
        if (b) setEditing(b);
        else router.push(it.href);
      },
      reducedMotion: reduced,
      example: isExample ? { now: exampleNow } : undefined,
      onUi: (u) => ui.current?.(u),
    });
    ctl.current?.(engine.current);
    // Diagnostics only (?debug=1): hold the motion at any point, for looking at it frame by frame.
    if (new URLSearchParams(window.location.search).get("debug") === "1")
      (window as unknown as { lfClock?: { seek: (p: number) => void; visit: typeof sky.visit } }).lfClock = {
        seek: (p) => engine.current?.seek(p),
        visit: sky.visit,
      };
    // anything that cheers the skylings (a claimed star, a save from the bar) makes the one on the sky jump for joy too
    const onCheer = () => sky.cheer();
    window.addEventListener(SKYLINGS_CHEER, onCheer);
    return () => {
      window.removeEventListener(SKYLINGS_CHEER, onCheer);
      sky.destroy();
      engine.current?.destroy();
      engine.current = null;
      ctl.current?.(null);
    };
  }, [router, isExample, exampleNow, isPanel]);

  useEffect(() => {
    if (data !== first.current) engine.current?.update(data);
  }, [data]);
  // Today's note opens its own stop on the line (showStop in lib/today-stop.ts), and so does a link to /?stop=<id>
  useEffect(() => {
    if (isExample) return;
    const onShow = (e: Event) => engine.current?.show((e as CustomEvent<string>).detail);
    const onLook = (e: Event) => engine.current?.look((e as CustomEvent<string>).detail);
    window.addEventListener(SHOW_STOP, onShow);
    window.addEventListener(LOOK_STOP, onLook);
    const id = new URLSearchParams(window.location.search).get("stop");
    let t: ReturnType<typeof setTimeout> | undefined;
    if (id) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
      t = setTimeout(() => engine.current?.show(id), 400);
    }
    return () => {
      window.removeEventListener(SHOW_STOP, onShow);
      window.removeEventListener(LOOK_STOP, onLook);
      clearTimeout(t);
    };
  }, [isExample]);
  useEffect(() => {
    if (open === undefined) return;
    // a beat after the sky appears, so the pour reads as a moment
    const t = setTimeout(() => engine.current?.setOpen(open), 500);
    return () => clearTimeout(t);
  }, [open]);

  return (
    <>
      <div
        ref={ref}
        className="dc"
        data-open="false"
        data-mode={mode}
        data-compact={compact ? "true" : undefined}
        data-bleed={bleed ? "true" : undefined}
        data-press-only={panel ? "true" : undefined}
        data-panel={panel ? "true" : undefined}
        data-companion={companion ?? undefined}
        data-example={example ? "" : undefined}
        data-testid="day-clock"
      >
        {/* The window's sky at the time on top of the wheel; the line's own sky takes over as it opens. */}
        <div data-dc="skybg" className="dc-skybg" aria-hidden="true">
          <svg data-dc="stars" className="dc-stars" />
          <span data-dc="cloud" className="dc-cloud" style={{ left: "8%", top: "34%", width: 150, height: 46 }} />
          <span data-dc="cloud" className="dc-cloud dc-cloud-b" style={{ left: "58%", top: "52%", width: 120, height: 36 }} />
        </div>
        <svg data-dc="dome" className="dc-dome" aria-hidden="true" />
        <canvas data-dc="who" className="dc-who" width={24} height={24} aria-hidden="true" />
        {/* The wheel's way home: shown only while it's turned away from now (sky.ts places it, the engine rolls it). */}
        <button type="button" data-dc="back" className="dc-back" hidden>
          <PixelIcon name="undo" className="h-4 w-4" />
          Back to now
        </button>
        {/* Under the horizon, in words (the hit area's label says the same for screen readers). */}
        <div data-dc="words" className="dc-words" aria-hidden="true" />
        <div data-dc="sub" className="dc-sub">
          <button type="button" data-dc="today" className="dc-todaybtn" aria-label="Open today as a timeline">
            Today
            <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true">
              <path d="M1.5 1.5 6 6l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <nav data-dc="days" className="dc-days" aria-label="Days" />
        </div>
        <div data-dc="chips" className="dc-tiles" />
        <div data-dc="trackWrap" className="dc-trackwrap" role="region" aria-label="Timeline">
          <div data-dc="track" className="dc-track" />
        </div>
        <div data-dc="detail" className="dc-detail" aria-live="polite" />
        {/* Pin anything: here, or tap any empty spot on the line. Hidden while a card is open (CSS). */}
        <div data-dc="pinbar" className="dc-pinbar" hidden={!!example || panel} style={example || panel ? { display: "none" } : undefined}>
          <button type="button" tabIndex={example ? -1 : undefined} onClick={() => setPinAt(engine.current?.pinTime() ?? 0)}>
            <PixelIcon name="plus" className="h-4 w-4" aria-hidden />
            Pin something
          </button>
        </div>
        {/* no words here: the skyling on the line and the days above already say how to go back */}
        <div data-dc="hintWrap" className="dc-hint" />
        <div data-dc="hit" className="dc-hit" role="button" tabIndex={0} aria-label="Open your day as a timeline" />
        {bar}
        {/* Under the sky: the skyling's one line. It steps aside while the timeline is open. */}
        <div data-dc="foot" className="dc-foot">
          {children}
        </div>
        <label data-dc="hap" className="dc-hap" aria-hidden="true">
          <input type="checkbox" tabIndex={-1} />
        </label>
      </div>
      {/* Outside Today: its no-select gesture area mustn't reach the sheets' inputs (iOS Safari). The box has no sheets. */}
      {!panel && (
        <BlockSheet
          block={editing}
          // the editor's saves bring the refreshed page back themselves; closing it needs nothing more
          onClose={() => setEditing(null)}
        />
      )}
      {!panel && (
        <PinSheet
          at={pinAt}
          today={data.today}
          onClose={() => setPinAt(null)}
          // the pin's save brings the refreshed page back itself
          onSaved={() => setPinAt(null)}
        />
      )}
    </>
  );
}
