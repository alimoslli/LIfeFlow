import "server-only";
import { z } from "zod";

/**
 * Server-only configuration. Import from server code only; the `server-only`
 * import makes the build fail if a client component pulls this in.
 */
/**
 * An optional number setting. Blank (empty or only spaces) means "not set", never 0: `z.coerce` turns "" into 0, so a
 * blank AI_GLOBAL_* used to be a $0 ceiling that paused the skyling for everyone, and a blank JARVIS_PRICE_* a free price
 * (COO, 2026-12-06). "0" is still a real zero.
 */
export const optionalNumber = z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.coerce.number().nonnegative().optional());

const schema = z.object({
  DATABASE_URL: z.string().url(),
  ENCRYPTION_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default("gpt-5.5"),
  /**
   * The cheaper model for small things (owner, 2026-11-10): turns whose thinking level is "low" (lookups and adds,
   * effort.ts). Planning, money decisions, clashes, files and anything unclear stay on OPENAI_MODEL. Empty turns it off.
   */
  OPENAI_MODEL_SMALL: z.string().default("gpt-5.4-mini"),
  /** Model for live web searches (Jarvis web_search, savings finder). Defaults to OPENAI_MODEL. */
  OPENAI_SEARCH_MODEL: z
    .string()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  /** Live voice model (OpenAI Realtime). */
  OPENAI_REALTIME_MODEL: z.string().default("gpt-realtime"),
  /**
   * A second live-voice model to try (owner's yes, 2026-12-04; ADR 0035 addendum). Unset: the try does not exist anywhere. Set: an admin
   * account that turned on "Lighter voice (test)" calls with it; nobody else ever does.
   */
  OPENAI_REALTIME_MODEL_TRY: z
    .string()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  /** "auto" (default): each turn thinks low, medium or high depending on the request. Or one fixed level. */
  OPENAI_REASONING_EFFORT: z
    .enum(["auto", "none", "minimal", "low", "medium", "high"])
    .optional()
    .or(z.literal("").transform(() => undefined)),
  /** How long OpenAI keeps the cached start of Jarvis's prompt. Default "24h" (falls back to in-memory if the model refuses). */
  OPENAI_PROMPT_CACHE_RETENTION: z
    .enum(["in_memory", "24h"])
    .optional()
    .or(z.literal("").transform(() => undefined)),
  /** Optional: OpenAI-compatible endpoint (proxy/gateway, or the e2e fake server). */
  OPENAI_BASE_URL: z
    .string()
    .url()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  /**
   * Optional model prices in US dollars per 1M tokens, used only to estimate
   * cost in Jarvis metrics. Copy them from the provider's pricing page; when
   * unset, cost is reported as unknown rather than guessed.
   */
  JARVIS_PRICE_INPUT_PER_MTOK: optionalNumber,
  JARVIS_PRICE_CACHED_INPUT_PER_MTOK: optionalNumber,
  JARVIS_PRICE_OUTPUT_PER_MTOK: optionalNumber,
  /** Prices of OPENAI_MODEL_SMALL, so its turns are priced too (unknown ⇒ null, never invented). */
  JARVIS_PRICE_SMALL_INPUT_PER_MTOK: optionalNumber,
  JARVIS_PRICE_SMALL_CACHED_INPUT_PER_MTOK: optionalNumber,
  JARVIS_PRICE_SMALL_OUTPUT_PER_MTOK: optionalNumber,
  /**
   * The model each set of prices was copied for (ADR 0035). When the running model differs, its cost is unknown instead of
   * mispriced. Unset: the prices belong to OPENAI_MODEL / OPENAI_MODEL_SMALL as configured.
   */
  JARVIS_PRICE_MODEL: z
    .string()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  JARVIS_PRICE_SMALL_MODEL: z
    .string()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  /**
   * Live voice prices (ADR 0035 addendum 2026-12-03), US dollars per 1M tokens of the realtime model, from the provider's pricing page.
   * All six plus the transcription price are needed for a call to have a cost; one missing, or a running model that differs from
   * JARVIS_PRICE_REALTIME_MODEL (unset: OPENAI_REALTIME_MODEL), leaves the cost unknown (never 0).
   */
  JARVIS_PRICE_REALTIME_AUDIO_IN_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_AUDIO_IN_CACHED_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_AUDIO_OUT_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_TEXT_IN_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_TEXT_IN_CACHED_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_TEXT_OUT_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_MODEL: z
    .string()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  /** The same six prices for OPENAI_REALTIME_MODEL_TRY, and the model they were copied for (unset: OPENAI_REALTIME_MODEL_TRY). */
  JARVIS_PRICE_REALTIME_TRY_AUDIO_IN_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_TRY_AUDIO_IN_CACHED_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_TRY_AUDIO_OUT_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_TRY_TEXT_IN_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_TRY_TEXT_IN_CACHED_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_TRY_TEXT_OUT_PER_MTOK: optionalNumber,
  JARVIS_PRICE_REALTIME_TRY_MODEL: z
    .string()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  /** The transcription model's price in US dollars per minute of the person's speech, and the model it was copied for (unset: the one the call uses). */
  JARVIS_PRICE_TRANSCRIBE_PER_MIN: optionalNumber,
  JARVIS_PRICE_TRANSCRIBE_MODEL: z
    .string()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  /** The provider's fee in US dollars per 1,000 web searches. Unset: a search's cost is unknown (never guessed). */
  JARVIS_PRICE_WEB_SEARCH_PER_1K_CALLS: optionalNumber,
  /**
   * The company ceilings on paid AI (ADR 0035), in US dollars; they count only where a price is configured. Unset: the owner's
   * numbers for the 10-student test ($50 a month, $10 a day). Warnings at 50% and 80%; at 100% the skyling pauses for everyone but admins.
   */
  AI_GLOBAL_MONTH_DOLLARS: optionalNumber,
  AI_GLOBAL_DAY_DOLLARS: optionalNumber,
  /** Optional ceilings on the number of paid AI uses for the whole company (for features whose cost isn't priced). Unset: no count ceiling. */
  AI_GLOBAL_MONTH_CALLS: optionalNumber,
  AI_GLOBAL_DAY_CALLS: optionalNumber,
  /** A Pro person's monthly AI allowance in US dollars after paid plans turn on (decision 7). OFF until the owner picks a number: unset means no per-person dollar limit for Pro. */
  AI_PRO_MONTH_DOLLARS: optionalNumber,
  /**
   * The skyling's answer checks (jarvis/answer-checks.ts; the clock, made-up figures, the owner's standard). "off" (default):
   * nothing runs. "watch": every answer is checked and what was found is counted on the run; nothing changes for the person
   * and no model is called. "fix": an answer that fails is held back and sent to the model once with what to fix, as one more
   * step of the same turn (set aside and counted through the AI gate like any step); answers then arrive whole, not word by word.
   */
  SKYLING_ANSWER_CHECKS: z
    .enum(["off", "watch", "fix"])
    .optional()
    .or(z.literal("").transform(() => undefined)),
  /** "on": a thumbs-down asks one tap more, why (too long, wrong, didn't do it, missed the point). Off until the owner has seen it. */
  SKYLING_RATING_WHY: z
    .enum(["on", "off"])
    .optional()
    .or(z.literal("").transform(() => undefined)),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

let cached: z.infer<typeof schema> | undefined;

export function env() {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(`Invalid server environment: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
    }
    cached = parsed.data;
  }
  return cached;
}
