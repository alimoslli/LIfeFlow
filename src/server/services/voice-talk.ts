/**
 * What a voice call counts against the person's minutes (owner, 2026-12-03; ADR 0035 addendum): the time they and the skyling
 * were actually talking, never the length of the call. Thinking, tools, silence and a call left open cost them nothing.
 *
 * The call streams straight between the browser and the voice service, so the server never hears it. The page measures the talk
 * (the person's speech spans plus the seconds the skyling's voice really came out of the speakers) and reports it when the call
 * ends. Because that report comes from the browser, it is only trusted inside bounds the server can work out itself:
 *
 *  - at most the call's wall-clock time on OUR clock (since the hold was set aside), and never more than what was held;
 *  - a floor of 25% of the clock, which the browser can't set;
 *  - a report that disagrees with what the server can see (talk below the saved lines' words at 4 a second, or below the service's
 *    audio tokens at 50 ms; no saved line at all; over 30 s with no talk) counts the full elapsed time;
 *  - a call that ran past its hold, or no report at all (or one that isn't numbers), counts the whole hold.
 *
 * An honest call counts its talk (at least a quarter of the clock); the usual forgeries (zero talk, no transcripts) count the whole
 * call. Still open: the server can't hang up a call (see ADR 0035).
 */

/** A call is never started for less than this (a smaller remainder reads as "used up", with the usual limit message). */
export const VOICE_MIN_CALL_SECONDS = 20;

/** Output audio is billed at one token per 50 milliseconds of speech. */
export const AUDIO_SECONDS_PER_OUTPUT_TOKEN = 0.05;

/** The fastest anyone speaks, in words a second: spoken lines saved during a call can't have taken less than words / 4. */
export const FASTEST_WORDS_PER_SECOND = 4;

export type TalkReport = {
  /** Milliseconds the person's own speech lasted (turn start to turn end, or to the page's own quiet end). */
  userMs?: number;
  /** Milliseconds the skyling's voice was really coming out of the speakers. */
  skylingMs?: number;
  /** Audio output tokens the voice service reported for the call's answers. */
  outputAudioTokens?: number;
};

const whole = (n: number | undefined) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null);

/** Never less than this share of the call's own clock, whatever the browser says (a floor it can't set). */
export const MIN_SHARE_OF_CLOCK = 0.25;
/** A call longer than this with no talk at all reported isn't believed. */
export const SILENT_CALL_GRACE_SECONDS = 30;

/**
 * How many seconds of talk to count for a call. `heldSeconds` is what was set aside; `elapsedSeconds` is our own clock (the call's
 * row created to the end report received); `savedLines` and `savedWords` are the chat lines the SERVER saved during the call.
 * The count never passes the hold. Rules, in order:
 *  - no usable report, or the call ran past its hold: the whole hold;
 *  - an implausible report counts the full elapsed time: over 30 s with zero talk, no line saved by the server for the call at all,
 *    or talk below what the saved words (4 a second) or the service's audio tokens imply;
 *  - otherwise the reported talk, but never below 25% of the elapsed time.
 */
export function talkSecondsToCount(input: {
  heldSeconds: number;
  elapsedSeconds: number;
  report?: TalkReport | null;
  savedWords?: number;
  savedLines?: number;
}): number {
  const held = Math.max(0, Math.round(input.heldSeconds));
  const elapsed = Math.max(0, Math.round(input.elapsedSeconds));
  const ceiling = Math.min(held, elapsed);
  const r = input.report;
  const user = whole(r?.userMs);
  const skyling = whole(r?.skylingMs);
  // no usable report: the whole hold counts
  if (user == null || skyling == null) return held;
  // the call ran past what was held (the server can't hang up a call, so it counts what it set aside)
  if (elapsed > held) return held;
  const reported = Math.ceil((user + skyling) / 1000);
  const spoken = Math.ceil((whole(r?.outputAudioTokens) ?? 0) * AUDIO_SECONDS_PER_OUTPUT_TOKEN);
  const saved = Math.ceil((whole(input.savedWords) ?? 0) / FASTEST_WORDS_PER_SECOND);
  const noLines = (whole(input.savedLines) ?? 0) === 0;
  const silentButLong = reported === 0 && elapsed > SILENT_CALL_GRACE_SECONDS;
  if (silentButLong || noLines || reported < saved || reported < spoken) return ceiling;
  return Math.min(ceiling, Math.max(reported, Math.ceil(elapsed * MIN_SHARE_OF_CLOCK)));
}

/** The longest a new call may run: the call limit, or what is left of today's and this month's minutes, whichever is smaller. */
export function callSecondsAllowed(callMaxSeconds: number, left: { day?: number; month?: number }): number {
  const rest = Math.min(left.day ?? Infinity, left.month ?? Infinity);
  // a remainder too small to talk in asks for the whole call, so the gate refuses it with the usual words
  if (rest < VOICE_MIN_CALL_SECONDS) return callMaxSeconds;
  return Math.min(callMaxSeconds, Math.floor(rest));
}

/** Words in a spoken line. */
export const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);
