import { describe, expect, it } from "vitest";
import { FRAMES, GRID, pixels } from "@/components/day-clock/companion";
import { choosePose } from "@/components/day-clock/pose";
import { companionOf } from "@/lib/companions";
import { mouthFrame, poseForPhase } from "@/components/desktop/voice-poses";
import { localCallUrl } from "@/server/jarvis/voice";

// LifeFlow for Mac's live voice (owner, 2026-12-01): the skyling's mouth moves with the audio it plays, it listens while you speak.
describe("the talking and listening poses", () => {
  const ray = companionOf("ray");

  it("talk has four mouths, from closed to wide, and each frame draws a different face", () => {
    expect(FRAMES.talk).toHaveLength(4);
    const mouths = FRAMES.talk.map((f) => f.mouth);
    expect(new Set(mouths).size).toBe(4);
    const draws = FRAMES.talk.map((_, i) => JSON.stringify(pixels(ray, "talk", i, false)));
    expect(new Set(draws).size).toBe(4);
  });

  it("every pixel of both poses sits on the 24 x 24 grid, by day and at night, for the whole cast", () => {
    for (const key of ["dawn", "ray", "goldie", "star", "moon"]) {
      for (const pose of ["talk", "listen"] as const)
        for (const night of [false, true])
          for (let f = 0; f < FRAMES[pose].length; f++)
            for (const [x, y] of pixels(companionOf(key), pose, f, night)) {
              expect(x).toBeGreaterThanOrEqual(0);
              expect(x).toBeLessThan(GRID);
              expect(y).toBeGreaterThanOrEqual(0);
              expect(y).toBeLessThan(GRID);
            }
    }
  });

  it("listening is calm: sound arcs beside its head, a soft mouth, eyes open, then a blink (nothing over its face)", () => {
    expect(FRAMES.listen.map((f) => f.eyes)).toEqual(["open", "closed"]);
    expect(FRAMES.listen.every((f) => f.arms === 0 && f.ear === 2 && f.mouth === "soft")).toBe(true);
  });

  it("they are reactions of the page, so they play even asleep at night, and take the place of the day's pose", () => {
    const base = { follow: true, moved: false, sleep: true, morning: false, reduce: true, tick: 0 };
    expect(choosePose({ ...base, doing: "talk" })).toBe("talk");
    expect(choosePose({ ...base, doing: "listen" })).toBe("listen");
  });
});

describe("the mouth follows the level of the voice", () => {
  it("opens wider as the voice gets louder", () => {
    expect([0, 0.03, 0.1, 0.4].map((l) => mouthFrame(l, false))).toEqual([0, 1, 2, 3]);
  });
  it("with reduced motion it is only ever closed or open, two still frames", () => {
    const seen = new Set([0, 0.01, 0.03, 0.08, 0.2, 0.9].map((l) => mouthFrame(l, true)));
    expect([...seen].sort()).toEqual([0, 2]);
  });
  it("the pose follows what the call is doing", () => {
    expect(poseForPhase("speaking")).toBe("talk");
    expect(poseForPhase("hearing")).toBe("listen");
    expect(poseForPhase("listening")).toBe("listen");
    expect(poseForPhase("thinking")).toBe("think");
    expect(poseForPhase("ended")).toBeNull();
  });
});

describe("the call address", () => {
  it("is OpenAI's own unless the model server is on this machine (the end-to-end tests' stand-in)", () => {
    expect(localCallUrl(undefined)).toBeUndefined();
    expect(localCallUrl("https://api.openai.com/v1")).toBeUndefined();
    expect(localCallUrl("https://evil.example/v1")).toBeUndefined();
    expect(localCallUrl("http://127.0.0.1.evil.example/v1")).toBeUndefined();
    expect(localCallUrl("http://127.0.0.1:4196/v1")).toBe("http://127.0.0.1:4196/v1/realtime/calls");
    expect(localCallUrl("http://localhost:4010/v1/")).toBe("http://localhost:4010/v1/realtime/calls");
  });
});
