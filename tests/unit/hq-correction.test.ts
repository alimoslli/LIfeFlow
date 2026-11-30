import { describe, expect, it } from "vitest";
import { looksLikeCorrection } from "@/server/hq/correction";
import { firstPrompt, deskPin, rulesLines } from "@/server/hq/desk";
import { buildRequest, deskTaskPrompt, inboxSummary, parseArgs, rulesOf, rulesPrintout } from "../../scripts/hq";
import { OWNER_RULES } from "@/server/hq/wording";

// "Say it once, it's a rule" (Track 1 step 8): the offer shows only for messages that read like a correction, from plain
// word checks (never AI), and the rules reach the agents in his words.
describe("looksLikeCorrection", () => {
  it.each([
    "Never post before 9 AM.",
    "Always show me a phone picture first",
    "Don't use the word assistant",
    "dont ping me at night",
    "Don’t ship on Fridays",
    "Please do not   email students directly",
    "Stop adding dashes",
    "No more long reports",
    "From now on, ask the COO first",
    "I don't like the blue on the cards",
    "STOP.",
  ])("offers for %j", (text) => expect(looksLikeCorrection(text)).toBe(true));

  it.each([
    "Thanks. Will it happen again?",
    "Go for it",
    "What broke earlier?",
    "The bus stopped early today", // inside another word
    "Neverland is a place", // inside another word
    "Can you nonstop this?",
    "doing nothing",
    "",
    null,
    undefined,
  ])("does not offer for %j", (text) => expect(looksLikeCorrection(text)).toBe(false));
});

describe("the rules in a desk task's first prompt and the CLI", () => {
  const task = {
    id: "8d7d3d1e-6b52-4a59-9a3b-1f3f6a2a0c11",
    title: "Fix the sync",
    role: "developer" as const,
    deskPrompt: "Run the Plaid tests.",
    sessionId: null,
  };

  it("adds his rules after the task, and leaves the pin alone", () => {
    const rules = [
      { text: "Never post before 9 AM.", for: "everyone" },
      { text: "Don't touch the money screens.", for: "developer" },
    ];
    const p = firstPrompt(task, rules);
    expect(p).toContain(OWNER_RULES.agentLead);
    expect(p).toContain("- Never post before 9 AM.");
    expect(p).toContain("- Don't touch the money screens. (just for you)");
    expect(p.indexOf("Run the Plaid tests.")).toBeLessThan(p.indexOf(OWNER_RULES.agentLead));
    expect(firstPrompt(task)).not.toContain(OWNER_RULES.agentLead);
    expect(rulesLines([])).toEqual([]);
    // The CLI builds the same prompt from HQ's answer, with the rules, and the pin still matches.
    const printed = deskTaskPrompt({ missions: [task], rules }, task.id, deskPin(task));
    expect(printed).toBe(p);
  });

  it("prints the rules first in the inbox summary and on their own", () => {
    const j = { rules: [{ id: "r1", text: "Never post before 9 AM.", for: "everyone", since: "2026-11-29T00:00:00Z" }], messages: [] };
    expect(inboxSummary(j)).toEqual([`THE OWNER'S RULE: "Never post before 9 AM." Follow it always.`]);
    expect(rulesPrintout(j)).toEqual([OWNER_RULES.agentLead, "- Never post before 9 AM."]);
    expect(rulesPrintout({ rules: [] })).toEqual(["The owner hasn't set any rules for you yet."]);
    expect(rulesOf({ rules: [{ text: 3 }, null, { text: " ", for: "everyone" }] })).toEqual([]);
  });

  it("rules asks for the rules only, so his messages aren't marked seen", () => {
    expect(buildRequest("rules", parseArgs(["rules"]), { sessionId: "session_01RulesChatAbcdefghij" })).toEqual({
      method: "GET",
      path: "/api/hq/inbox?only=rules&session=session_01RulesChatAbcdefghij",
      body: undefined,
    });
  });
});
