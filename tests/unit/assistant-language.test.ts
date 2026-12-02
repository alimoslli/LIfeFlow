import { describe, expect, it } from "vitest";
import { ASSISTANT_LANGUAGES, HALABI_REFERENCE, languageLine, rtlText } from "@/lib/assistant-language";
import { buildContext, INSTRUCTIONS } from "@/server/jarvis/prompt";

describe("the language line", () => {
  it("has the five choices, in plain words that name no model", () => {
    expect(Object.keys(ASSISTANT_LANGUAGES)).toEqual(["match", "en", "fr", "ar", "ar-sy-aleppo"]);
    for (const l of Object.values(ASSISTANT_LANGUAGES)) expect(`${l.label} ${l.hint}`).not.toMatch(/model|gpt|openai|token/i);
  });
  it("match me follows the person, and every choice follows a switch mid-talk and keeps class and app names as written", () => {
    expect(languageLine("match")).toMatch(/answer in the language they speak/);
    expect(languageLine(undefined)).toBe(languageLine("match"));
    for (const c of ["match", "en", "fr", "ar", "ar-sy-aleppo"] as const) {
      expect(languageLine(c)).toMatch(/switch language in the middle of a talk, follow them/);
      expect(languageLine(c)).toMatch(/BIO 110, Canvas/);
    }
    expect(languageLine("en")).toMatch(/English/);
    expect(languageLine("fr")).toMatch(/French/);
    expect(languageLine("ar")).toMatch(/formal Arabic/);
  });
  it("Halabi is the dialect in every sentence, never formal Arabic with a few words, and carries the reference in Arabic script", () => {
    const line = languageLine("ar-sy-aleppo");
    expect(line).toMatch(/entirely in Aleppo \(Halabi\) Syrian Arabic, in EVERY sentence/);
    expect(line).toMatch(/Never Modern Standard Arabic/);
    expect(line).toMatch(/never formal Arabic with a few dialect words sprinkled in/);
    expect(line).toMatch(/Write it in Arabic script/);
    expect(line).toContain(HALABI_REFERENCE);
    for (const w of [
      "بدي",
      "بروح",
      "لك",
      "شو",
      "هلق",
      "هلأ",
      "منيح",
      "كتير",
      "هيك",
      "لسا",
      "بس",
      "رح",
      "ما في",
      "شلون",
      "كيفك",
      "دوام",
      "محاضرة",
      "نهار الخميس",
    ])
      expect(HALABI_REFERENCE, w).toContain(w);
    expect(line).not.toMatch(/Out loud/);
    expect(languageLine("ar-sy-aleppo", { voice: true })).toMatch(/Out loud: speak it like a friend on a call/);
  });
  it("is per person: in the context, never in the static instructions", () => {
    expect(INSTRUCTIONS).not.toMatch(/Halabi|Language: answer/);
    const ctx = buildContext({
      userName: "Sam",
      tz: "UTC",
      now: new Date("2026-12-02T15:00:00Z"),
      accountKind: "standard",
      memories: [],
      preferences: { assistantLanguage: "fr" },
    });
    expect(ctx).toContain("Language: answer in French");
  });
  it("tells Arabic script apart so a message keeps a right-to-left layout", () => {
    expect(rtlText("شو عندي اليوم؟")).toBe(true);
    expect(rtlText("What's due today?")).toBe(false);
  });
});
