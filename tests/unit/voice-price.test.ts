import { describe, expect, it } from "vitest";
import { priceCoverage } from "@/server/services/ai-prices";
import { TRANSCRIBE_MODEL, voiceCostMicros, voiceEstimateMicros } from "@/server/services/voice-price";

// Made-up round numbers, only to check the arithmetic. They are not any provider's prices.
const PRICED = {
  OPENAI_REALTIME_MODEL: "rt-test",
  JARVIS_PRICE_REALTIME_AUDIO_IN_PER_MTOK: 10,
  JARVIS_PRICE_REALTIME_AUDIO_IN_CACHED_PER_MTOK: 1,
  JARVIS_PRICE_REALTIME_AUDIO_OUT_PER_MTOK: 20,
  JARVIS_PRICE_REALTIME_TEXT_IN_PER_MTOK: 4,
  JARVIS_PRICE_REALTIME_TEXT_IN_CACHED_PER_MTOK: 0.5,
  JARVIS_PRICE_REALTIME_TEXT_OUT_PER_MTOK: 16,
  JARVIS_PRICE_TRANSCRIBE_PER_MIN: 0.003,
};
const env = (over: Record<string, unknown> = {}) => ({ ...PRICED, ...over }) as never;
const detail = { audioIn: 1000, audioInCached: 400, textIn: 2000, textInCached: 1000, audioOut: 500, textOut: 100 };
const cost = (over: Record<string, unknown> = {}, d: object | null | undefined = detail, speechSeconds = 60) =>
  voiceCostMicros({ realtimeModel: "rt-test", detail: d, speechSeconds, env: env(over) });

describe("voice cost", () => {
  it("with no prices set the cost is unknown, never 0", () => {
    expect(voiceCostMicros({ realtimeModel: "rt-test", detail, speechSeconds: 60, env: { OPENAI_REALTIME_MODEL: "rt-test" } as never })).toBeNull();
    expect(voiceEstimateMicros("rt-test", 600, { OPENAI_REALTIME_MODEL: "rt-test" } as never)).toBeNull();
  });

  it("with prices set, the cost is the tokens plus the speech minutes", () => {
    // audio in 600 plain x10 + 400 cached x1, text in 1000 plain x4 + 1000 cached x0.5, audio out 500 x20, text out 100 x16, one minute x 3000
    expect(cost()).toBe(6000 + 400 + 4000 + 500 + 10_000 + 1600 + 3000);
    expect(cost({}, detail, 30)).toBe(6000 + 400 + 4000 + 500 + 10_000 + 1600 + 1500);
  });

  it("cached input falls back to the plain price when no cached price is set", () => {
    expect(cost({ JARVIS_PRICE_REALTIME_AUDIO_IN_CACHED_PER_MTOK: undefined, JARVIS_PRICE_REALTIME_TEXT_IN_CACHED_PER_MTOK: undefined })).toBe(
      10_000 + 8000 + 10_000 + 1600 + 3000,
    );
  });

  it("another model than the one priced is unknown (the realtime model and the transcription model)", () => {
    expect(voiceCostMicros({ realtimeModel: "other", detail, speechSeconds: 60, env: env() })).toBeNull();
    expect(cost({ JARVIS_PRICE_REALTIME_MODEL: "something-else" })).toBeNull();
    expect(cost({ JARVIS_PRICE_REALTIME_MODEL: "rt-test" })).not.toBeNull();
    expect(cost({ JARVIS_PRICE_TRANSCRIBE_MODEL: "another-transcriber" })).toBeNull();
    expect(cost({ JARVIS_PRICE_TRANSCRIBE_MODEL: TRANSCRIBE_MODEL })).not.toBeNull();
  });

  it("one price missing, no usage reported, or an image in the call is unknown", () => {
    expect(cost({ JARVIS_PRICE_REALTIME_AUDIO_OUT_PER_MTOK: undefined })).toBeNull();
    expect(cost({ JARVIS_PRICE_TRANSCRIBE_PER_MIN: undefined })).toBeNull();
    expect(cost({}, null)).toBeNull();
    expect(voiceCostMicros({ realtimeModel: "rt-test", detail: undefined, speechSeconds: 60, env: env() })).toBeNull();
    expect(cost({}, { ...detail, imageIn: 300 })).toBeNull();
  });

  it("a priced call with no tokens and no speech costs what the numbers say", () => {
    expect(cost({}, {}, 0)).toBe(0);
  });

  it("the estimate for a call is set from the prices and grows with the minutes", () => {
    // per minute: (600 x 10 + 1200 x 20) x 2 + 3000
    expect(voiceEstimateMicros("rt-test", 600, env())).toBe(10 * (30_000 * 2 + 3000));
    expect(voiceEstimateMicros("rt-test", 300, env())).toBe(5 * (30_000 * 2 + 3000));
    expect(voiceEstimateMicros("other", 600, env())).toBeNull();
  });

  it("the admin panel lists Voice as unpriced until its prices are set", () => {
    expect(priceCoverage({ OPENAI_REALTIME_MODEL: "rt-test" } as never).unpriced).toContain("Voice");
    expect(priceCoverage(env()).unpriced).not.toContain("Voice");
    expect(priceCoverage(env()).dollarsCounting).toBe(true);
  });
});
