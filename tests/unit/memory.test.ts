import { describe, expect, it } from "vitest";
import { explicitMemoryRequest, groundedInUserText, learnedFromTalk, similarContent, styleCorrection } from "@/server/services/memory";

describe("explicit memory requests (checked against the user's own words)", () => {
  const requests = [
    "remember that I work Tuesdays",
    "Please remember I'm vegetarian",
    "Jarvis, remember my rent is due on the 1st",
    "ok remember this: I hate early classes",
    "Can you remember that my sister's birthday is May 3?",
    "could you please keep in mind that I have a car",
    "Don't forget I'm saving for Montréal",
    "Keep that in mind for next week",
    "make a note that I prefer evening shifts",
    "save this to your memory: I take the bus",
    "update your memory, I moved to Boston",
    "From now on, show amounts in whole dollars",
    "I switched jobs. Please remember that.",
    "I always want short answers, I'd like you to remember that",
    // how they want to be spoken to (their own correction)
    "I say شغل for work",
    "no, say gym not workout",
    "call it the grind, not school",
    "don't call me buddy",
    'don\'t call me "sir"',
    "stop saying awesome",
    "talk to me like a friend",
    "speak to me in short sentences",
    "بقول شغل بدل دوام",
    "قول مشوار مش رحلة",
    "ما تقول لي يا استاذ",
  ];
  const notRequests = [
    "Do you remember what I spent on food last month?",
    "did you remember to add my quiz?",
    "I don't remember when my exam is",
    "I always forget my keys",
    "I can't remember my class schedule, what is it?",
    "what's on my calendar tomorrow",
    "I'm vegetarian, any cheap dinner ideas?",
    "add a task to remember the milk", // "remember" inside a task title is not a memory request
    '/tool save_memory {"content":"Prefers studying in the morning."}',
    // questions and other people's words are not the person correcting the skyling
    "do you say gym for workout?",
    "how do I say work in Arabic",
    "my mom says shift not job",
    "they call it the grind, not school",
    "don't call me back until Friday",
    "don't call me later tonight",
    "can you call it a day",
    "I say we go for pizza",
    "صاحبي بيقول شغل بدل دوام",
    "بقول لك الحقيقة",
    "قلي شو الطقس",
  ];
  it.each(requests)("treats %j as an explicit request", (t) => expect(explicitMemoryRequest(t)).toBe(true));
  it.each(notRequests)("does not treat %j as an explicit request", (t) => expect(explicitMemoryRequest(t)).toBe(false));
});

describe("similar memories", () => {
  it("matches rewordings and ignores punctuation and case", () => {
    expect(similarContent("Prefers studying in the morning.", "prefers studying in the morning")).toBe(true);
    expect(similarContent("Works at the campus library on Tuesdays and Thursdays", "Works at the campus library on Tuesdays and Thursdays.")).toBe(true);
  });
  it("keeps different facts apart", () => {
    expect(similarContent("Prefers studying in the morning.", "Prefers studying at night.")).toBe(false);
    expect(similarContent("Rent is $900", "Rent is $1,200")).toBe(false);
    expect(similarContent("Has a car", "Has a cat")).toBe(false);
  });
});

describe("style corrections", () => {
  it("are recognised on their own", () => {
    expect(styleCorrection("I say شغل for work")).toBe(true);
    expect(styleCorrection("remember that I work Tuesdays")).toBe(false);
  });
});

describe("learning from talk: what counts as the person's own words", () => {
  const ok = (content: string, text: string, category: "fact" | "routine" | "preference" | "goal" = "preference") =>
    learnedFromTalk({ content, category, basis: "stated" }, text, true);
  it("saves plain things grounded in their message", () => {
    expect(ok("Prefers studying in the morning.", "I like studying in the morning, evenings are useless")).toBe(true);
    expect(ok("Goes to the gym on Mondays and Thursdays.", "I go to the gym every Monday and Thursday", "routine")).toBe(true);
    expect(ok("Says شغل for work.", "I say شغل for work, not job", "fact")).toBe(true);
  });
  it("needs consent and their own words", () => {
    expect(
      learnedFromTalk({ content: "Prefers studying in the morning.", category: "preference", basis: "stated" }, "I like studying in the morning", false),
    ).toBe(false);
    expect(ok("Prefers studying in the morning.", "what's on tomorrow?")).toBe(false);
    expect(ok("Has a brother named Sam who lives in Boston.", "add a to-do to call my mom")).toBe(false);
    expect(groundedInUserText("Prefers studying in the morning.", "")).toBe(false);
  });
  it("never from inferred, and never instructions, projects or temporary notes", () => {
    expect(
      learnedFromTalk({ content: "Prefers studying in the morning.", category: "preference", basis: "inferred" }, "I like studying in the morning", true),
    ).toBe(false);
    for (const category of ["instruction", "project", "temporary"] as const)
      expect(learnedFromTalk({ content: "Prefers studying in the morning.", category, basis: "stated" }, "I like studying in the morning", true)).toBe(false);
  });
  it("never health, money amounts, beliefs, identity or secrets", () => {
    expect(ok("Takes medication for anxiety every morning.", "I take my medication for anxiety every morning", "routine")).toBe(false);
    expect(ok("Earns $2,000 a month at the cafe.", "I earn $2,000 a month at the cafe", "fact")).toBe(false);
    expect(ok("Is saving 500 dollars for a laptop.", "I'm saving 500 dollars for a laptop", "goal")).toBe(false);
    expect(ok("Votes for a political party and talks politics.", "I talk politics and vote every year", "fact")).toBe(false);
    expect(ok("Their password is hunter22 for school.", "my password is hunter22 for school", "fact")).toBe(false);
    expect(ok("عنده اكتئاب بالامتحانات", "عندي اكتئاب بالامتحانات", "fact")).toBe(false);
  });
});
