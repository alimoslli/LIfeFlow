"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Activity } from "@/components/day-clock/companion";
import { prefersReducedMotion } from "@/components/motion/gsap";
import { skylingDoes, skylingDoing } from "@/components/skylings/activity";
import { cheerSkylings } from "@/components/skylings/night";
import type { CompanionKey } from "@/lib/companions";
import { desktop } from "./bridge";
import { chooseAmbient, liveAt, nextAmbientIn, stillAmbient, type LiveBlock } from "./skyling-ambient";
import { createGestures, type GestureEvent } from "./skyling-gestures";
import { createHandover, LEAVE_MS, nameOf, watchMoment, wearsNight, type Phase, type SkylingMoment } from "./skyling-moment";

/** It stays up this long after being poked awake, then goes back to sleep if it is still night. */
export const AWAKE_MS = 20_000;
/** At most one hello for a hover in this long. */
export const NOTICE_EVERY_MS = 6_000;
export const WIGGLE_MS = 1_100;

type Walk = { x: number; flip: boolean; moving: boolean; ms: number };
const STAND: Walk = { x: 0, flip: false, moving: false, ms: 0 };

/**
 * The life of the skyling in its window (LifeFlow for Mac): who is up and how they look (re-checked every minute, with a
 * handover), what the person does to it (hover, click, double-click, petting, dragging, poking it awake), and what it does on
 * its own (the day's own pose now and then, a small walk). All of it is local: no model, no network.
 */
export function useSkylingLife(o: {
  choice: string | null | undefined;
  tz: string;
  /** What the server drew first, so the first paint matches it. */
  first: CompanionKey | null;
  live: LiveBlock[];
  /** The name the person gave it, or null (it then goes by whoever is up). */
  given: string | null;
  open: boolean;
  onClick: () => void;
}) {
  const [shown, setShown] = useState<CompanionKey>(o.first ?? "ray");
  const [phase, setPhase] = useState<Phase>("steady");
  const [moment, setMoment] = useState<SkylingMoment | null>(null);
  const [awake, setAwake] = useState(false);
  const [wiggle, setWiggle] = useState(0);
  const [ambient, setAmbient] = useState<Activity | null>(null);
  const [walk, setWalk] = useState<Walk>(STAND);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
    return t;
  }, []);
  // the latest of everything the timers need to read
  const now = useRef({ ...o, moment, awake, walk, shown });
  const asleep = !!moment?.sleep && !awake && !o.open;
  const asleepRef = useRef(asleep);
  useEffect(() => {
    now.current = { ...o, moment, awake, walk, shown };
    asleepRef.current = asleep;
  });
  // reduced motion and the clock are read in effects, never while drawing
  const [reduced, setReduced] = useState(false);
  const [clock, setClock] = useState(0);
  useEffect(() => {
    const tick = () => setClock(Date.now());
    const id = setInterval(tick, 60_000);
    const first = setTimeout(() => {
      setReduced(prefersReducedMotion());
      tick();
    }, 0);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, []);

  // --- the sky: look again every minute and hand over when someone else is up
  useEffect(() => {
    const handover = createHandover({
      initial: now.current.shown,
      onChange: (s) => {
        setShown(s.shown);
        setPhase(s.phase);
      },
    });
    const w = watchMoment({
      choice: o.choice,
      tz: o.tz,
      onStart: (m) => {
        setMoment(m);
        handover.set(m.key);
      },
      onChange: (m, before) => {
        setMoment(m);
        if (m.key !== before.key) {
          // the old one waves and slips away, then the new one arrives
          if (!prefersReducedMotion()) skylingDoes("wave", LEAVE_MS);
          handover.to(m.key, prefersReducedMotion());
        }
      },
    });
    const back = () => document.visibilityState !== "hidden" && w.check();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      w.stop();
      handover.stop();
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [o.choice, o.tz]);

  // --- poked awake: surprised, a stretch, up for a while, then back to sleep if it is still night
  const awakeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const touch = useCallback(() => {
    clearTimeout(awakeTimer.current);
    awakeTimer.current = setTimeout(() => setAwake(false), AWAKE_MS);
  }, []);
  const wake = useCallback(() => {
    if (!asleepRef.current) return;
    setAwake(true);
    touch();
    skylingDoes("surprised", 1100);
    later(() => {
      if (!skylingDoing()) skylingDoes("stretch", 1800);
    }, 1100);
  }, [later, touch]);
  useEffect(() => () => clearTimeout(awakeTimer.current), []);
  // keeps awake while it is being talked to
  useEffect(() => {
    if (o.open && awake) touch();
  }, [o.open, awake, touch]);

  // --- what the person does
  const lastNotice = useRef(-Infinity);
  const dragging = useRef(false);
  // the click is the window's latest one
  const click = useRef(o.onClick);
  useEffect(() => {
    click.current = o.onClick;
  });
  const gestures = useRef<ReturnType<typeof createGestures> | null>(null);
  useEffect(() => {
    gestures.current = createGestures({
      now: () => Date.now(),
      emit: (e: GestureEvent) => {
        if (e.type === "click") {
          setWalk(STAND);
          click.current();
        } else if (e.type === "double") {
          // the first click already opened or closed the bubble; this one only plays
          skylingDoes(null);
          cheerSkylings();
        } else if (e.type === "dragStart") {
          dragging.current = true;
          skylingDoes("surprised");
        } else if (e.type === "drag") desktop()?.moveBy(e.dx, e.dy);
        else if (e.type === "dragEnd") {
          dragging.current = false;
          desktop()?.dragEnd();
          skylingDoes("stretch", 1800);
        } else if (e.type === "pet" && !asleepRef.current) {
          skylingDoes("wave", WIGGLE_MS);
          setWiggle((n) => n + 1);
        }
      },
    });
  }, [later]);
  const hovered = useRef(false);
  const onPointerEnter = useCallback(() => {
    hovered.current = true;
    const t = Date.now();
    const c = now.current;
    // it notices you (a quick wave), not while asleep, mid-reaction, in a chat or being carried
    if (asleepRef.current || c.open || dragging.current || skylingDoing() || t - lastNotice.current < NOTICE_EVERY_MS) return;
    lastNotice.current = t;
    skylingDoes("wave", 1000);
  }, []);
  const onPointerLeave = useCallback(() => {
    hovered.current = false;
    gestures.current?.leave();
  }, []);
  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return; // a right-click is the menu, not a tap
      e.currentTarget.setPointerCapture(e.pointerId);
      wake();
      touch();
      gestures.current?.down(e.screenX, e.screenY);
    },
    [wake, touch],
  );
  const onPointerMove = useCallback((e: React.PointerEvent) => gestures.current?.move(e.screenX, e.screenY), []);
  const onPointerUp = useCallback(() => gestures.current?.up(), []);

  // --- on its own, now and then: the day's real pose, a small walk, otherwise standing there
  const liveNow = moment && clock ? liveAt(o.live, clock) : undefined;
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let stop = false;
    const loop = () => {
      if (stop) return;
      const c = now.current;
      const m = c.moment;
      const busy = c.open || asleepRef.current || hovered.current || dragging.current || gestures.current?.pressed() || !!skylingDoing() || c.walk.moving;
      if (m && !busy) {
        const a = chooseAmbient({ live: liveAt(c.live, Date.now()), morning: m.morning, sleep: m.sleep, roll: Math.random() });
        if (a.kind === "act") {
          setAmbient(a.pose);
          later(() => setAmbient(null), a.ms);
        } else if (a.kind === "walk") {
          // a few steps to the left and, a while later, back
          const left = c.walk.x === 0;
          const dist = left ? 30 + Math.round(Math.random() * 40) : -c.walk.x;
          const ms = dist * 45;
          setWalk({ x: left ? -dist : 0, flip: left, moving: true, ms });
          later(() => setWalk((w) => ({ ...w, moving: false })), ms);
        }
      }
      later(loop, nextAmbientIn(Math.random()));
    };
    later(loop, 6_000);
    return () => {
      stop = true;
    };
  }, [later]);
  // a chat bubble opening brings it home
  useEffect(() => {
    const all = timers.current;
    return () => {
      all.forEach(clearTimeout);
      all.clear();
    };
  }, []);

  const m = moment;
  return {
    key: shown,
    phase,
    glow: !!m?.glow && shown === "star",
    night: m ? wearsNight({ ...m, key: shown }) : undefined,
    float: !!m?.night && shown === "moon" && !walk.moving,
    sleeping: asleep,
    // still picture of the day's own pose with reduced motion; with motion, the pose it is doing for now
    ambient: reduced ? stillAmbient(liveNow) : ambient,
    walk: o.open ? STAND : walk,
    wiggle,
    name: nameOf(o.given, shown),
    handlers: { onPointerEnter, onPointerLeave, onPointerDown, onPointerMove, onPointerUp },
    dragging,
  };
}
