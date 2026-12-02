import { describe, expect, it } from "vitest";
import { soundSummary } from "@/components/jarvis/voice-call";
import { instructionSection } from "@/server/jarvis/prompt";

describe("the call's sound line", () => {
  it("holds only yes or no, the answer modes and codes: never words, never a byte count", () => {
    const line = soundSummary({
      modalities: "audio",
      effective: "audio/tools15/instry",
      track: true,
      bytes: 123456,
      playing: false,
      muted: false,
      errors: ["unknown_parameter"],
    });
    expect(line).toBe("Voice no sound: asked=audio service=audio/tools15/instry track=y bytes=some playing=n trackMuted=n errors=unknown_parameter");
    expect(soundSummary({ modalities: "none", effective: "", track: false, bytes: 0, playing: false, muted: false, errors: [] })).toContain(
      "service=? track=n bytes=0",
    );
  });
});

describe("instructionSection", () => {
  it("cuts exactly the named section, not one that starts with the same words", () => {
    const you = instructionSection("What you are");
    expect(you).toMatch(/^# What you are\n/);
    expect(you).toMatch(/say plainly that you're an AI/);
    expect(you).not.toMatch(/north star/);
    expect(instructionSection("When someone is struggling")).toMatch(/988/);
    expect(() => instructionSection("Nothing like this")).toThrow();
  });
});
