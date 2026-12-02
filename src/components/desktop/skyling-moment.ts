import { companionOf, ownsNight, starGlowAt, type CompanionKey } from "@/lib/companions";
import { todayIn } from "@/lib/dates";
import { sunTimes } from "@/lib/day-clock";
import { minuteIn, resolveSkyling } from "@/lib/skyling-now";

/** Everything about the person's skyling that the sky decides at a moment (the same rules as Today, from the real sun in their zone). */
export type SkylingMoment = {
  key: CompanionKey;
  /** Twinkle wears the last of the sunset low on its body for its first hour. */
  glow: boolean;
  /** Dark outside: the night's own skylings wear their night colours, and Dreamy floats like the moon. */
  night: boolean;
  /** Late at night it sleeps (23:00 until sunrise, as on Today's wheel). */
  sleep: boolean;
  /** The first hours after sunrise: a morning stretch now and then. */
  morning: boolean;
};

/**
 * Where the window stands at `ms`: who is up, and how they look. A skyling the person chose stays theirs; "Changes with the
 * sky" follows the sun (`resolveSkyling`, the rule Today uses).
 */
export function momentAt(choice: string | null | undefined, tz: string, ms: number): SkylingMoment {
  const now = new Date(ms);
  const { rise, set } = sunTimes(todayIn(tz, now), tz);
  const minute = minuteIn(tz, now);
  const key = resolveSkyling(choice, tz, now) ?? "ray";
  const night = minute >= set + 5 || minute < rise;
  return {
    key,
    glow: key === "star" && starGlowAt(minute, set),
    night,
    sleep: night && (minute >= 23 * 60 || minute < rise),
    morning: !night && minute >= rise && minute < rise + 150,
  };
}

export const sameMoment = (a: SkylingMoment, b: SkylingMoment) =>
  a.key === b.key && a.glow === b.glow && a.night === b.night && a.sleep === b.sleep && a.morning === b.morning;

/** Night colours are for the night's own skylings, and only after dark (they are pale by day). */
export const wearsNight = (m: SkylingMoment) => ownsNight(m.key) && m.night;

/** The name to say: the one the person gave, else whoever is up. */
export const nameOf = (given: string | null, key: CompanionKey) => given ?? companionOf(key).name;

export const RECHECK_MS = 60_000;

/**
 * Looks at the person's moment every minute (and on `check()`, which the window calls when it comes back into view), because the
 * window can stay open for days. Calls `onStart` once and then `onChange` only when something changed. Plain timers, no React,
 * so it is tested with fake timers across sunset.
 */
export function watchMoment(o: {
  choice: string | null | undefined;
  tz: string;
  now?: () => number;
  onStart: (m: SkylingMoment) => void;
  onChange: (m: SkylingMoment, before: SkylingMoment) => void;
}): { stop: () => void; check: () => void } {
  const now = o.now ?? (() => Date.now());
  let last = momentAt(o.choice, o.tz, now());
  o.onStart(last);
  const check = () => {
    const m = momentAt(o.choice, o.tz, now());
    if (sameMoment(m, last)) return;
    const before = last;
    last = m;
    o.onChange(m, before);
  };
  const id = setInterval(check, RECHECK_MS);
  return { stop: () => clearInterval(id), check };
}

export type Phase = "steady" | "leaving" | "arriving";
export const LEAVE_MS = 1100; // it waves, then slips away
export const ARRIVE_MS = 1700; // the new one floats or rises in

/**
 * The handover when a different skyling is up: the old one waves and slips away (`leaving`), then the new one arrives
 * (`arriving`), then it is steady. A second change in the middle goes straight on to the newest, so it never queues up.
 */
export function createHandover(o: { initial: CompanionKey; onChange: (s: { shown: CompanionKey; phase: Phase }) => void }) {
  let shown = o.initial;
  let phase: Phase = "steady";
  let timer: ReturnType<typeof setTimeout> | undefined;
  const emit = () => o.onChange({ shown, phase });
  const settle = () => {
    phase = "steady";
    emit();
  };
  return {
    state: () => ({ shown, phase }),
    /** Set without any animation (the first look). */
    set(key: CompanionKey) {
      clearTimeout(timer);
      shown = key;
      phase = "steady";
      emit();
    },
    to(key: CompanionKey, reduced = false) {
      clearTimeout(timer);
      if (key === shown && phase === "steady") return;
      if (reduced) {
        // nothing slides: the new one is simply there, and the window fades the swap
        shown = key;
        phase = "arriving";
        emit();
        timer = setTimeout(settle, 400);
        return;
      }
      phase = "leaving";
      emit();
      timer = setTimeout(() => {
        shown = key;
        phase = "arriving";
        emit();
        timer = setTimeout(settle, ARRIVE_MS);
      }, LEAVE_MS);
    },
    stop: () => clearTimeout(timer),
  };
}
