/**
 * "Look now" and "pointing" in a call on LifeFlow for Mac (owner's yes, 2026-12-03). Two tools the call model may use, both run by the page:
 * `look_at_screen` takes one fresh picture of their screen (only when they ask), `point_at_screen` shows where in the newest picture something is.
 * Pure helpers, so what a point may be is tested without a screen. The shell maps a point to screen pixels with the picture's own frame and drops
 * one outside it (desktop/src/point.cjs).
 */
export const LOOK_TOOL = "look_at_screen";
export const POINT_TOOL = "point_at_screen";

/** What a label beside the ring may be: one to four plain words, at most this long. */
export const POINT_LABEL_MAX_CHARS = 40;
export const POINT_LABEL_MAX_WORDS = 4;

export type PointArgs = { x: number; y: number; label?: string };

/**
 * The point as the model sent it: x and y from 0 to 1 in the newest picture (0, 0 is its top left), and an optional label. Anything else is
 * refused in plain words (the model then says it instead): never clamped here, because a point outside the picture is a guess.
 */
export function parsePointArgs(raw: string): { ok: true; point: PointArgs } | { ok: false; error: string } {
  let a: unknown;
  try {
    a = JSON.parse(raw || "{}");
  } catch {
    return { ok: false, error: "I couldn't read where to point." };
  }
  const o = (a && typeof a === "object" ? a : {}) as Record<string, unknown>;
  const { x, y } = o;
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1)
    return { ok: false, error: "That spot isn't on the picture, so I won't point. Say where it is in words." };
  const label = cleanLabel(o.label);
  return { ok: true, point: { x, y, ...(label && { label }) } };
}

/** A label beside the ring: plain letters, numbers and a little punctuation, one to four words, never a link. */
export function cleanLabel(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const words = raw
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\p{L}\p{N} '’.,&+-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, POINT_LABEL_MAX_WORDS);
  const text = words.join(" ").slice(0, POINT_LABEL_MAX_CHARS).trim();
  return text || undefined;
}

/** Said to the model when a point can't be shown. */
export const NO_PICTURE_TO_POINT = "There is no picture of their screen yet. Look first, then point.";
/** A point is only drawn on a picture taken in the last two minutes; an older one is dropped and the model is told to look again. */
export const POINT_PICTURE_MAX_MS = 120_000;
export const PICTURE_TOO_OLD = "That picture is too old to point at. Look again (if they ask), then point.";
/** Said when the look can't be made. */
export const LOOK_UNAVAILABLE_OLD_APP = "Looking isn't available in this version of LifeFlow for Mac. Update the app to use it.";
