import { describe, expect, it } from "vitest";
import { chooseEffort } from "@/server/jarvis/effort";
import { routeSkills } from "@/server/jarvis/skills";
import { buildSystemPrompt } from "@/server/jarvis/prompt";

const effort = (text: string) => chooseEffort({ text, skills: routeSkills(text), hasFiles: false, coachMode: false });

describe("deciding an evening is never a small-model lookup", () => {
  for (const q of [
    "hey what can i do tonight",
    "What can I do tonight?",
    "anything to do tonight?",
    "what's left tonight",
    "am I free tonight",
    "what's on this evening",
    "what do I have after work",
    "what should I do tonight",
  ])
    it(q, () => expect(effort(q)).not.toBe("low"));

  it("a plain save about tonight stays a plain save", () => {
    expect(effort("add a to-do for tonight: call mom")).toBe("low");
  });
});

describe("the static prompt's time and plan rules", () => {
  it("never lets the model do time maths, and treats calendar blocks as plans", () => {
    const p = buildSystemPrompt({ userName: "Robin", tz: "America/New_York", now: new Date("2026-11-26T15:00:00Z"), accountKind: "standard", memories: [] });
    expect(p).toMatch(/never do time or date maths yourself/);
    expect(p).toMatch(/A block on their calendar is a plan, never proof/);
    expect(p).toMatch(/lead with the one best move and why/);
    expect(p).toMatch(/never tell them to "do" a presentation/);
  });
});

import { clockIn, durationWords } from "@/lib/dates";

describe("durations and clock times are said by our code", () => {
  it("words", () => {
    expect([0, 1, 22, 60, 82, 141].map(durationWords)).toEqual(["0 minutes", "1 minute", "22 minutes", "1 hour", "1 hour 22 minutes", "2 hours 21 minutes"]);
    expect(durationWords(-5)).toBe("0 minutes");
    expect(clockIn(new Date("2026-11-13T04:00:00Z"), "America/New_York")).toBe("11 PM");
    expect(clockIn(new Date("2026-11-13T02:30:00Z"), "America/New_York")).toBe("9:30 PM");
  });
});
