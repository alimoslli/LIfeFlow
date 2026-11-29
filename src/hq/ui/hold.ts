/** Holding Talk on the phone (v6 phone-recording): how long is a hold, and where a held finger has slid to. */

/** A press longer than this is a hold: letting go sends (v6 phone-recording). A shorter one is a tap: hands-free. */
export const HOLD_MS = 350;
/** How far a held finger slides before letting go drops it (left) or keeps listening hands-free (up), in px. */
export const SLIDE_PX = 72;
export type Zone = "send" | "drop" | "lock";

/** Where a held finger is: slid left far enough drops it, slid up far enough keeps listening hands-free. */
export function zoneOf(dx: number, dy: number): Zone {
  if (dx <= -SLIDE_PX && -dx >= -dy) return "drop";
  if (dy <= -SLIDE_PX) return "lock";
  return "send";
}
