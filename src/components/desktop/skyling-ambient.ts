import type { Activity } from "@/components/day-clock/companion";
import { choosePose } from "@/components/day-clock/pose";

/** A class or a shift with a start and an end, from the person's own calendar (server: `liveBlocks`). Never made up. */
export type LiveBlock = { cat: "class" | "work"; start: number; end: number };

/** The class or shift the person is in at `ms`, if any (a class first, as on Today's wheel). */
export function liveAt(blocks: LiveBlock[], ms: number): "class" | "work" | undefined {
  const inside = (b: LiveBlock) => b.start <= ms && b.end > ms;
  if (blocks.some((b) => b.cat === "class" && inside(b))) return "class";
  if (blocks.some((b) => b.cat === "work" && inside(b))) return "work";
  return undefined;
}

export type Ambient = { kind: "act"; pose: Activity; ms: number } | { kind: "walk" } | { kind: "idle" };

/**
 * What it does now and then when nobody touches it, from what the real day says (`choosePose`: reading through a live class, a
 * mug on a shift, a morning stretch), and otherwise a small walk or just standing there. `roll` is a number from 0 to 1 (random
 * in the window, fixed in tests). Asleep it does nothing: its sleep is the steady pose.
 */
export function chooseAmbient(i: { live?: "class" | "work"; morning: boolean; sleep: boolean; roll: number }): Ambient {
  if (i.sleep) return { kind: "idle" };
  // the day's own pose, by the same rules Today's wheel uses (never a made-up event)
  const day = choosePose({ follow: true, moved: false, sleep: false, live: i.live, morning: i.morning, doing: null, reduce: true, tick: 0 });
  if (i.live && (day === "read" || day === "sip") && i.roll < 0.5) return { kind: "act", pose: day, ms: day === "read" ? 9000 : 7000 };
  if (i.morning && i.roll < 0.25) return { kind: "act", pose: "stretch", ms: 3200 };
  if (i.roll < 0.7) return { kind: "walk" };
  return { kind: "idle" };
}

/** Between two of those, 18 to 40 seconds. */
export const nextAmbientIn = (roll: number) => 18_000 + Math.round(roll * 22_000);

/** With reduced motion nothing is scheduled: only the day's own still picture (reading, a mug) while it is true. */
export function stillAmbient(live: "class" | "work" | undefined): Activity | null {
  return live === "class" ? "read" : live === "work" ? "sip" : null;
}
