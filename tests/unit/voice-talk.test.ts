import { describe, expect, it } from "vitest";
import { callSecondsAllowed, talkSecondsToCount } from "@/server/services/voice-talk";
import { callIsIdle, createTalkMeter, IDLE_END_MS, IDLE_END_NOTE } from "@/lib/voice-responses";

describe("what a call counts: only the talk, with a floor the browser can't set", () => {
  const base = { heldSeconds: 600, elapsedSeconds: 300 };
  it("the person's speech plus the skyling's voice, not the length of the call", () => {
    expect(talkSecondsToCount({ ...base, report: { userMs: 40_000, skylingMs: 50_000 } })).toBe(90);
  });
  it("a report can't count more than the clock, or more than was held", () => {
    expect(talkSecondsToCount({ ...base, report: { userMs: 9_999_999, skylingMs: 0 } })).toBe(300);
    expect(talkSecondsToCount({ heldSeconds: 100, elapsedSeconds: 5000, report: { userMs: 9_999_999, skylingMs: 0 } })).toBe(100);
  });
  it("a call that ran past its hold counts the whole hold", () => {
    expect(talkSecondsToCount({ heldSeconds: 120, elapsedSeconds: 500, report: { userMs: 5_000, skylingMs: 5_000 } })).toBe(120);
  });
  it("the service's audio tokens are only a floor (50 ms each), never a reason to charge the whole call", () => {
    // 1,800 tokens = 90 s, under the 25% floor of 150 s; 4,000 tokens = 200 s lifts the count
    expect(talkSecondsToCount({ heldSeconds: 600, elapsedSeconds: 600, report: { userMs: 10_000, skylingMs: 0, outputAudioTokens: 1800 } })).toBe(150);
    expect(talkSecondsToCount({ heldSeconds: 600, elapsedSeconds: 600, report: { userMs: 10_000, skylingMs: 0, outputAudioTokens: 4000 } })).toBe(200);
  });
  it("the saved lines' words are only a floor (4 words a second), never a reason to charge the whole call", () => {
    expect(talkSecondsToCount({ heldSeconds: 600, elapsedSeconds: 600, report: { userMs: 10_000, skylingMs: 0 }, savedWords: 800 })).toBe(200);
  });
  it("over 30 s with zero reported talk counts the full elapsed time", () => {
    expect(talkSecondsToCount({ ...base, report: { userMs: 0, skylingMs: 0 } })).toBe(300);
    expect(talkSecondsToCount({ ...base, elapsedSeconds: 20, report: { userMs: 0, skylingMs: 0 } })).toBe(5);
  });
  it("an honest call whose transcript posts were lost is not charged the whole call", () => {
    expect(talkSecondsToCount({ heldSeconds: 600, elapsedSeconds: 540, savedWords: 0, report: { userMs: 60_000, skylingMs: 60_000 } })).toBe(135);
  });
  it("a zero report on a 3-minute call counts 3 minutes", () => {
    expect(talkSecondsToCount({ heldSeconds: 600, elapsedSeconds: 180, report: { userMs: 0, skylingMs: 0 } })).toBe(180);
  });
  it("an honest 3-minute call with 100 s of talk counts 100 s", () => {
    expect(talkSecondsToCount({ heldSeconds: 600, elapsedSeconds: 180, savedWords: 150, report: { userMs: 40_000, skylingMs: 60_000 } })).toBe(100);
  });
  it("an honest 3-minute call with 20 s of talk counts 45 s: never below 25% of the clock", () => {
    expect(talkSecondsToCount({ heldSeconds: 600, elapsedSeconds: 180, savedWords: 40, report: { userMs: 8_000, skylingMs: 12_000 } })).toBe(45);
  });
  it("no report, or one that isn't numbers, counts the whole hold", () => {
    expect(talkSecondsToCount({ ...base, report: null })).toBe(600);
    expect(talkSecondsToCount({ ...base, report: { userMs: Number.NaN, skylingMs: 5 } })).toBe(600);
    expect(talkSecondsToCount({ ...base, report: { userMs: -5, skylingMs: 5 } })).toBe(600);
  });
  it("thinking and silence cost little: a ten-minute call with 150 s of talk counts 150 s", () => {
    expect(talkSecondsToCount({ heldSeconds: 600, elapsedSeconds: 600, report: { userMs: 60_000, skylingMs: 90_000 } })).toBe(150);
  });
});

describe("how long a new call may run", () => {
  it("up to the call limit, or what is left of the day or the month", () => {
    expect(callSecondsAllowed(600, {})).toBe(600);
    expect(callSecondsAllowed(600, { day: 480, month: 1500 })).toBe(480);
    expect(callSecondsAllowed(600, { day: 500, month: 100 })).toBe(100);
  });
  it("a remainder too small to talk in asks for the whole call, so the gate refuses it in the usual words", () => {
    expect(callSecondsAllowed(600, { day: 5 })).toBe(600);
    expect(callSecondsAllowed(600, { month: -30 })).toBe(600);
  });
});

describe("the page's talk meter", () => {
  it("counts the person's speech spans and the voice actually played, and nothing else", () => {
    const m = createTalkMeter();
    m.userStarted(1_000);
    m.userStopped(4_000); // 3 s of speech
    m.frame(10_000, 0.5);
    m.frame(10_100, 0.5); // 100 ms of voice
    m.frame(10_200, 0.5); // 100 ms more
    m.frame(10_300, 0.001); // silence
    m.frame(10_400, 0.001);
    expect(m.total(20_000)).toEqual({ userMs: 3_000, skylingMs: 200 });
  });
  it("a long gap between frames (a hidden tab) adds at most a frame, and a speech span still open counts up to now", () => {
    const m = createTalkMeter();
    m.frame(0, 0.5);
    m.frame(60_000, 0.5);
    m.userStarted(61_000);
    expect(m.total(62_000)).toEqual({ userMs: 1_000, skylingMs: 250 });
    m.userStopped(63_000);
    m.userStopped(64_000); // a second stop changes nothing
    expect(m.total(70_000).userMs).toBe(2_000);
  });
});

describe("a call nobody is talking in ends by itself", () => {
  it("after one minute, quietly", () => {
    expect(IDLE_END_MS).toBe(60_000);
    expect(callIsIdle(59_000, 0)).toBe(false);
    expect(callIsIdle(61_000, 0)).toBe(true);
    expect(callIsIdle(61_000, 5_000)).toBe(false);
    expect(IDLE_END_NOTE).toBe("Call ended. Tap to call again.");
  });
});
