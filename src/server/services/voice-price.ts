import { env } from "../env";

/**
 * What a live voice call costs (owner's yes, 2026-12-03; ADR 0035 addendum). Prices come only from settings (JARVIS_PRICE_REALTIME_* and JARVIS_PRICE_REALTIME_TRY_* for the model under test,
 * JARVIS_PRICE_TRANSCRIBE_*), never from code. Anything unknown (a price missing, a model other than the one priced, no usage reported)
 * gives null, never 0.
 */

/** The transcription model the call asks the voice service to use (voice.ts sends exactly this). */
export const TRANSCRIBE_MODEL = "gpt-4o-mini-transcribe";

/** The usage the page adds up from the service's `response.done` reports (tokens, split the way the service bills them). */
export type VoiceTokenDetail = {
  audioIn?: number;
  audioInCached?: number;
  textIn?: number;
  textInCached?: number;
  imageIn?: number;
  audioOut?: number;
  textOut?: number;
};

type Prices = {
  audioIn: number;
  audioInCached: number | undefined;
  audioOut: number;
  textIn: number;
  textInCached: number | undefined;
  textOut: number;
  transcribePerMin: number;
};

/** The configured prices, or null unless the call is priced for `realtimeModel` and `transcribeModel`. */
export function voicePrices(realtimeModel: string | null | undefined, transcribeModel: string | null | undefined = TRANSCRIBE_MODEL, e = env()): Prices | null {
  if (!realtimeModel) return null;
  if (!transcribeModel || (e.JARVIS_PRICE_TRANSCRIBE_MODEL ?? TRANSCRIBE_MODEL) !== transcribeModel) return null;
  // Each price set belongs to the one model it was copied for; the model that ran picks the set (the main one first), else unknown.
  let p;
  if ((e.JARVIS_PRICE_REALTIME_MODEL ?? e.OPENAI_REALTIME_MODEL) === realtimeModel) {
    p = {
      audioIn: e.JARVIS_PRICE_REALTIME_AUDIO_IN_PER_MTOK,
      audioInCached: e.JARVIS_PRICE_REALTIME_AUDIO_IN_CACHED_PER_MTOK,
      audioOut: e.JARVIS_PRICE_REALTIME_AUDIO_OUT_PER_MTOK,
      textIn: e.JARVIS_PRICE_REALTIME_TEXT_IN_PER_MTOK,
      textInCached: e.JARVIS_PRICE_REALTIME_TEXT_IN_CACHED_PER_MTOK,
      textOut: e.JARVIS_PRICE_REALTIME_TEXT_OUT_PER_MTOK,
      transcribePerMin: e.JARVIS_PRICE_TRANSCRIBE_PER_MIN,
    };
  } else if ((e.JARVIS_PRICE_REALTIME_TRY_MODEL ?? e.OPENAI_REALTIME_MODEL_TRY) === realtimeModel) {
    p = {
      audioIn: e.JARVIS_PRICE_REALTIME_TRY_AUDIO_IN_PER_MTOK,
      audioInCached: e.JARVIS_PRICE_REALTIME_TRY_AUDIO_IN_CACHED_PER_MTOK,
      audioOut: e.JARVIS_PRICE_REALTIME_TRY_AUDIO_OUT_PER_MTOK,
      textIn: e.JARVIS_PRICE_REALTIME_TRY_TEXT_IN_PER_MTOK,
      textInCached: e.JARVIS_PRICE_REALTIME_TRY_TEXT_IN_CACHED_PER_MTOK,
      textOut: e.JARVIS_PRICE_REALTIME_TRY_TEXT_OUT_PER_MTOK,
      transcribePerMin: e.JARVIS_PRICE_TRANSCRIBE_PER_MIN,
    };
  } else return null;
  if (p.audioIn == null || p.audioOut == null || p.textIn == null || p.textOut == null || p.transcribePerMin == null) return null;
  return p as Prices;
}

const count = (n: number | undefined) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

/**
 * A call's cost in millionths of a dollar: its tokens at the realtime prices (cached input at the cached price, which falls back to the
 * plain input price) plus the person's speech minutes at the transcription price. Null when unpriced, when the page reported no usage,
 * or when the call carried image tokens (no image price is set, so it is never guessed).
 */
export function voiceCostMicros(input: {
  realtimeModel: string | null | undefined;
  transcribeModel?: string | null;
  detail: VoiceTokenDetail | null | undefined;
  /** The person's speech, in seconds (what the server counted, never more). */
  speechSeconds: number;
  env?: ReturnType<typeof env>;
}): number | null {
  const p = voicePrices(input.realtimeModel, input.transcribeModel, input.env);
  const d = input.detail;
  if (!p || !d) return null;
  if (count(d.imageIn) > 0) return null;
  // nothing relayed (empty or all zeros) is not a call with no cost: it is unknown
  if (!(count(d.audioIn) + count(d.textIn) + count(d.audioOut) + count(d.textOut) > 0)) return null;
  const cachedAudio = Math.min(count(d.audioInCached), count(d.audioIn));
  const cachedText = Math.min(count(d.textInCached), count(d.textIn));
  // tokens × (dollars per 1M tokens) = micro-dollars
  const tokens =
    (count(d.audioIn) - cachedAudio) * p.audioIn +
    cachedAudio * (p.audioInCached ?? p.audioIn) +
    (count(d.textIn) - cachedText) * p.textIn +
    cachedText * (p.textInCached ?? p.textIn) +
    count(d.audioOut) * p.audioOut +
    count(d.textOut) * p.textOut;
  const transcribe = (Math.max(0, input.speechSeconds) / 60) * p.transcribePerMin * 1_000_000;
  return Math.round(tokens + transcribe);
}

/** The service bills audio at one token per 100 ms in and per 50 ms out. */
const AUDIO_IN_TOKENS_PER_MIN = 600;
const AUDIO_OUT_TOKENS_PER_MIN = 1200;
/**
 * How much more than the bare audio a minute of a real call can cost (the instructions and the call's growing context are sent again with
 * each answer, and the answers carry text). A guard I chose, not a price: the estimate only sets a hold aside and is replaced by the real
 * cost when the call ends.
 */
export const VOICE_ESTIMATE_FACTOR = 2;

/** What to set aside for `seconds` of talk, in micro-dollars; null when voice is unpriced (then only the minutes are counted). */
export function voiceEstimateMicros(realtimeModel: string | null | undefined, seconds: number, e = env()): number | null {
  const p = voicePrices(realtimeModel, TRANSCRIBE_MODEL, e);
  if (!p) return null;
  const minutes = Math.max(0, seconds) / 60;
  const perMinute = (AUDIO_IN_TOKENS_PER_MIN * p.audioIn + AUDIO_OUT_TOKENS_PER_MIN * p.audioOut) * VOICE_ESTIMATE_FACTOR + p.transcribePerMin * 1_000_000;
  return Math.ceil(minutes * perMinute);
}

/**
 * What a call could physically have produced in `seconds` of our own clock. The counts come from the browser, so each is held inside
 * generous but finite limits: at most one response every 2 seconds (plus 5), each reading at most the service's 32,000-token context
 * and writing at most the call's 1,800-token cap, and audio out no faster than 100 tokens a second (5x real time) plus one reply's worth.
 */
export const MAX_CONTEXT_TOKENS_PER_RESPONSE = 32_000;
export const MAX_OUTPUT_TOKENS_PER_RESPONSE = 1800;
export const MAX_AUDIO_OUT_TOKENS_PER_SECOND = 100;

export function detailWithinBounds(d: VoiceTokenDetail, seconds: number): boolean {
  const responses = 5 + Math.ceil(Math.max(0, seconds) / 2);
  const input = count(d.audioIn) + count(d.textIn) + count(d.imageIn);
  const out = count(d.audioOut) + count(d.textOut);
  if (input > responses * MAX_CONTEXT_TOKENS_PER_RESPONSE) return false;
  if (out > responses * MAX_OUTPUT_TOKENS_PER_RESPONSE) return false;
  if (count(d.audioOut) > MAX_AUDIO_OUT_TOKENS_PER_SECOND * Math.max(0, seconds) + MAX_OUTPUT_TOKENS_PER_RESPONSE) return false;
  if (count(d.audioInCached) > count(d.audioIn) || count(d.textInCached) > count(d.textIn)) return false;
  return true;
}

/** A cost above this many times the estimate for the call's time is not believed. */
export const COST_CEILING_TIMES_ESTIMATE = 3;
/** A cost below this share of the estimate for the call's time is not believed (a real call's audio alone costs more). */
export const COST_FLOOR_SHARE_OF_ESTIMATE = 0.1;

/**
 * The cost to count, or null when it is out of bounds (the estimate then stays counted, never a guess). `callSeconds` is the call's
 * time on our clock (at most the hold); `estimateMicros` is what was set aside for `heldSeconds`.
 */
export function boundedVoiceCost(input: {
  cost: number | null;
  detail: VoiceTokenDetail | null | undefined;
  callSeconds: number;
  heldSeconds: number;
  estimateMicros: number | null | undefined;
}): number | null {
  const { cost, detail, estimateMicros } = input;
  if (cost == null || !detail || estimateMicros == null || estimateMicros <= 0 || input.heldSeconds <= 0) return null;
  const callSeconds = Math.min(Math.max(0, input.callSeconds), input.heldSeconds);
  if (!detailWithinBounds(detail, callSeconds)) return null;
  const forTime = (estimateMicros * callSeconds) / input.heldSeconds;
  if (cost > COST_CEILING_TIMES_ESTIMATE * forTime || cost < COST_FLOOR_SHARE_OF_ESTIMATE * forTime) return null;
  return cost;
}
