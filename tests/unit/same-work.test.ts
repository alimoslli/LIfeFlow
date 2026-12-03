import { describe, expect, it } from "vitest";
import { sameWork, studyWords } from "@/lib/same-work";
import { VOICE_MONEY_ANSWERS, SOURCE_ORDER } from "@/lib/source-order";
import { SCREEN_COACH } from "@/lib/integrity";
import { buildContext, REPLY_SHAPE } from "@/server/jarvis/prompt";
import { VOICE_TOOLS, voiceInstructions } from "@/server/jarvis/voice";

describe("the same piece of work said another way", () => {
  const course = ["Calculus 101", "CALC101"];
  it("matches an exam however it is worded", () => {
    expect(sameWork("Midterm", "Calc midterm exam", course)).toBe(true);
    expect(sameWork("Calculus 101: Midterm", "Midterm exam", course)).toBe(true);
    expect(sameWork("Exam 2", "BIO 110 Exam 2", ["BIO 110"])).toBe(true);
  });
  it("keeps different work apart: numbers count, and a study block is not the exam it is for", () => {
    expect(sameWork("Quiz", "Quiz 2")).toBe(false);
    expect(sameWork("Reading 1", "Reading 2")).toBe(false);
    expect(sameWork("Midterm", "Final exam", course)).toBe(false);
    expect(sameWork("Study for the midterm", "Midterm", course)).toBe(false);
    expect(sameWork("Study for the midterm", "Prep for the midterm", course)).toBe(true);
    expect(sameWork("Calculus 101", "Midterm", course)).toBe(false);
  });
  it("reads a study title's target", () => {
    expect(studyWords("Study for Calc midterm")).toEqual({ study: true, rest: "for calc midterm" });
    expect(studyWords("Calc midterm").study).toBe(false);
  });
});

describe("the source order: records first, the screen only when pointed at, a circle is the circle, a match is not new", () => {
  it("states each rule", () => {
    expect(SOURCE_ORDER).toMatch(/LifeFlow records, through your tools, first/);
    expect(SOURCE_ORDER).toMatch(/Never say you will "look at the screen" for something your tools can tell you/);
    expect(SOURCE_ORDER).toMatch(/"this", "what's on my screen", "look at this"/);
    expect(SOURCE_ORDER).toMatch(/circle means exactly the circled part/);
    expect(SOURCE_ORDER).toMatch(/already on their sky/);
    expect(SOURCE_ORDER).toMatch(/Never treat it as new/);
  });
  it("is in every call, with or without a look, and the money answers are short and spoken", () => {
    const context = buildContext({
      userName: "Sam",
      tz: "America/New_York",
      now: new Date("2026-12-02T15:00:00Z"),
      accountKind: "standard",
      module: null,
      memories: [],
      otherMemoryCount: 0,
      preferences: {},
    } as never);
    for (const look of [false, true]) {
      const text = voiceInstructions(context, look);
      expect(text).toContain(SOURCE_ORDER);
      expect(text).toContain(VOICE_MONEY_ANSWERS);
      expect(text.includes(SCREEN_COACH)).toBe(look);
      expect(text).toContain(REPLY_SHAPE);
    }
    expect(VOICE_MONEY_ANSWERS).toMatch(/two sentences at most/);
  });
  it("a call can read spending: the same read-only money tools the chat uses, inside the 21-tool budget", () => {
    for (const t of ["spending_summary", "query_transactions", "money_overview"]) expect(VOICE_TOOLS).toContain(t);
    expect(VOICE_TOOLS.length).toBeLessThanOrEqual(21);
    for (const t of VOICE_TOOLS) expect(t).not.toMatch(/set_budget|transfer|delete_transaction|contribute/);
  });
});
