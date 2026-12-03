/**
 * What a voice call counts against the person's minutes (owner, 2026-12-03; ADR 0035 addendum): the time they and the skyling
 * were actually talking, never the length of the call. Thinking, tools, silence and a call left open cost them nothing.
 *
 * The call streams straight between the browser and the voice service, so the server never hears it. The page measures the talk
 * (the person's speech spans plus the seconds the skyling's voice really came out of the speakers) and reports it when the call
 * ends. Because that report comes from the browser, it is only trusted inside bounds the server can work out itself:
 *
 *  - at most the call's wall-clock time on OUR clock (since the hold was set aside), and never more than what was held;
 *  - at least what the service says it spoke: the skyling's audio tokens relayed from its usage report, at 50 ms a token;
 *  - at least what was saved of the call: the words of the lines saved to the chat during the call, at a fast 4 words a second
 *    (the server wrote those rows itself, so a hand-made report can't hide them);
 *  - no report at all (or a report that isn't numbers) counts the whole hold, exactly as before.
 *
 * A hand-made report can therefore never charge more than the clock or less than the speech the service and the chat prove.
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

/** How many seconds of talk to count for a call. `heldSeconds` is what was set aside; `elapsedSeconds` is our own clock. */
export function talkSecondsToCount(input: { heldSeconds: number; elapsedSeconds: number; report?: TalkReport | null; savedWords?: number }): number {
  const held = Math.max(0, Math.round(input.heldSeconds));
  const ceiling = Math.min(held, Math.max(0, Math.round(input.elapsedSeconds)));
  const r = input.report;
  const user = whole(r?.userMs);
  const skyling = whole(r?.skylingMs);
  // no usable report: the whole hold counts
  if (user == null || skyling == null) return held;
  const reported = Math.ceil((user + skyling) / 1000);
  const spoken = Math.ceil((whole(r?.outputAudioTokens) ?? 0) * AUDIO_SECONDS_PER_OUTPUT_TOKEN);
  const saved = Math.ceil((whole(input.savedWords) ?? 0) / FASTEST_WORDS_PER_SECOND);
  return Math.min(ceiling, Math.max(reported, spoken, saved));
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
