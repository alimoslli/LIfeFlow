import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildContext, INSTRUCTIONS, instructionSection } from "@/server/jarvis/prompt";
import { voiceInstructions } from "@/server/jarvis/voice";
import { EVAL } from "../fixtures/jarvis-eval";

describe("the automatic language rule (owner, 2026-12-03: no setting)", () => {
  const rule = instructionSection("Language");
  it("is one static rule: language and dialect as they speak, Halabi, Egyptian, no formal fallback, names kept", () => {
    expect(INSTRUCTIONS).toContain(rule);
    expect(rule).toMatch(/language AND dialect/);
    expect(rule).toMatch(/Aleppo \(Halabi\)/);
    expect(rule).toMatch(/Egyptian/);
    expect(rule).toMatch(/Never fall back to formal Arabic/);
    expect(rule).toMatch(/BIO 110, Canvas/);
    for (const w of ["بدي", "شو", "هلق", "منيح", "عايز", "إزيك", "إيه", "دلوقتي", "كده", "أوي", "مش", "فين", "ليه", "بكرة", "امبارح", "هروح"])
      expect(rule, w).toContain(w);
  });
  it("is the same for everyone: no per-person language line, and a saved old value changes nothing", () => {
    const ctx = buildContext({
      userName: "Sam",
      tz: "UTC",
      now: new Date("2026-12-03T15:00:00Z"),
      accountKind: "standard",
      memories: [],
      preferences: { assistantLanguage: "fr" },
    });
    expect(ctx).not.toMatch(/Language: answer|Halabi/);
    expect(INSTRUCTIONS).not.toMatch(/\$\{/);
  });
  it("is in the voice instructions too", () => {
    expect(voiceInstructions("ctx")).toContain(rule);
  });
  it("has eval cases routed by the person's own Arabic message", () => {
    for (const id of ["today-halabi", "today-egyptian"]) {
      const q = EVAL.find((x) => x.id === id);
      expect(q, id).toBeTruthy();
      expect(q!.question).toMatch(/[؀-ۿ]/);
      expect(q!.answer).toMatch(/[؀-ۿ]/);
    }
  });
  it("Arabic chat bubbles keep dir=auto", () => {
    expect(readFileSync("src/components/jarvis/chat.tsx", "utf8")).toMatch(/dir="auto" className="lf-bubble-me/);
    expect(readFileSync("src/components/jarvis/markdown.tsx", "utf8")).toMatch(/dir="auto"/);
  });
});
