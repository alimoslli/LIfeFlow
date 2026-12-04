import { describe, expect, it } from "vitest";
import { priceCoverage } from "@/server/services/ai-prices";
import { TRANSCRIBE_MODEL, boundedVoiceCost, voiceCostMicros, voiceEstimateMicros } from "@/server/services/voice-price";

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

  it("an empty or all-zero detail is unknown, never a number", () => {
    expect(cost({}, {}, 0)).toBeNull();
    expect(cost({}, {}, 60)).toBeNull();
    expect(cost({}, { audioIn: 0, textIn: 0, audioOut: 0, textOut: 0 }, 60)).toBeNull();
  });

  describe("a cost the browser reports is bounded by what the call could have produced", () => {
    // 600 s held; the estimate per minute is 63,000, so 600 s is 630,000
    const call = { heldSeconds: 600, estimateMicros: 630_000 };
    const ok = { audioIn: 6000, audioOut: 12_000, textIn: 3000, textOut: 500 };
    it("an honest cost passes, and a cost far above or far below the estimate for the call's time is unknown", () => {
      expect(boundedVoiceCost({ ...call, cost: 100_000, detail: ok, callSeconds: 300 })).toBe(100_000);
      expect(boundedVoiceCost({ ...call, cost: 1_000_000, detail: ok, callSeconds: 300 })).toBeNull();
      expect(boundedVoiceCost({ ...call, cost: 100, detail: ok, callSeconds: 300 })).toBeNull();
    });
    it("counts no bigger than one response's context a go are unknown (a forged 100 million)", () => {
      expect(boundedVoiceCost({ ...call, cost: 100_000, detail: { ...ok, audioIn: 100_000_000 }, callSeconds: 300 })).toBeNull();
      expect(boundedVoiceCost({ ...call, cost: 100_000, detail: { ...ok, textOut: 100_000_000 }, callSeconds: 300 })).toBeNull();
      expect(boundedVoiceCost({ ...call, cost: 100_000, detail: { ...ok, audioOut: 5_000_000 }, callSeconds: 300 })).toBeNull();
    });
    it("a call's time past the hold is held at the hold, and with no estimate or no usage it is unknown", () => {
      expect(boundedVoiceCost({ ...call, cost: 400_000, detail: ok, callSeconds: 99_999 })).toBe(400_000);
      expect(boundedVoiceCost({ ...call, estimateMicros: null, cost: 100_000, detail: ok, callSeconds: 300 })).toBeNull();
      expect(boundedVoiceCost({ ...call, cost: 100_000, detail: null, callSeconds: 300 })).toBeNull();
    });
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

describe("the model under test has its own price set", () => {
  const TRY_ENV = {
    OPENAI_REALTIME_MODEL_TRY: "rt-light",
    JARVIS_PRICE_REALTIME_TRY_AUDIO_IN_PER_MTOK: 1,
    JARVIS_PRICE_REALTIME_TRY_AUDIO_OUT_PER_MTOK: 2,
    JARVIS_PRICE_REALTIME_TRY_TEXT_IN_PER_MTOK: 0.4,
    JARVIS_PRICE_REALTIME_TRY_TEXT_OUT_PER_MTOK: 1.6,
  };
  const d = { audioIn: 1000, textIn: 500, audioOut: 500, textOut: 100 };
  const run = (model: string, over: Record<string, unknown> = {}) =>
    voiceCostMicros({ realtimeModel: model, detail: d, speechSeconds: 60, env: env({ ...TRY_ENV, ...over }) });

  it("is priced by the set whose model ran, else unknown", () => {
    expect(run("rt-light")).toBe(1000 + 200 + 1000 + 160 + 3000);
    expect(run("rt-test")).toBe(10_000 + 2000 + 10_000 + 1600 + 3000);
    expect(run("rt-third")).toBeNull();
    expect(run("rt-light", { JARVIS_PRICE_REALTIME_TRY_MODEL: "copied-for-another" })).toBeNull();
    expect(run("rt-light", { JARVIS_PRICE_REALTIME_TRY_TEXT_OUT_PER_MTOK: undefined })).toBeNull();
  });

  it("with no try model set it is unknown, and the main set is never used for it", () => {
    expect(run("rt-light", { OPENAI_REALTIME_MODEL_TRY: undefined })).toBeNull();
  });

  it("the estimate and the bounds work per model", () => {
    const e = env(TRY_ENV);
    const light = voiceEstimateMicros("rt-light", 600, e)!;
    const main = voiceEstimateMicros("rt-test", 600, e)!;
    expect(light).toBeLessThan(main);
    expect(voiceEstimateMicros("rt-third", 600, e)).toBeNull();
    // a call's worth of usage for 10 minutes: inside the bounds of the try model's own estimate (and far under the main model's ceiling logic)
    const big = { audioIn: 6000, textIn: 500, audioOut: 3000, textOut: 100 };
    const c = voiceCostMicros({ realtimeModel: "rt-light", detail: big, speechSeconds: 60, env: e })!;
    expect(boundedVoiceCost({ cost: c, detail: big, callSeconds: 600, heldSeconds: 600, estimateMicros: light })).toBe(c);
  });
});
