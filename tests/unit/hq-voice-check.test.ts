import { describe, expect, it } from "vitest";
import { BUBBLE_MAX, checkVoice, countSentences, IN_A_ROW_MAX, VOICE_FIX, VOICE_REASON_CODES, type VoiceReasonCode } from "@/server/hq/voice-check";

/**
 * The voice check (VOICE.md, owner 2026-11-29). A labelled set: each case says whether a person would read it in a
 * group chat (pass) or skip it as agent-speak (fail), and for a fail which rule catches it. The check must be right on
 * at least 95% of the set, and on every row of VOICE.md's bad-and-good table.
 */

type Case = { text: string; pass: true } | { text: string; pass: false; code: VoiceReasonCode };

const CASES: Case[] = [
  // Good: like a coworker texting (VOICE.md examples and more).
  { text: "Video's ready. Want me to post it?", pass: true },
  { text: "Sync fix is done 👍 Sam's checking it now. Nothing for you.", pass: true },
  { text: "Training's going well. Should be done around 6 tonight.", pass: true },
  { text: '"Study with me" is ready. Can I post it Monday 7:30?', pass: true },
  { text: "Heads up, the chat was failing for some people for 10 minutes. Fixed now.", pass: true },
  { text: "Nothing for you, just keeping you posted.", pass: true },
  { text: "I broke the sync earlier. Fixed it, nobody saw it.", pass: true },
  { text: "About 2 hours left on the training.", pass: true },
  { text: "We've used 18 of 60 credits this week.", pass: true },
  { text: "Got it, on it.", pass: true },
  { text: "Done, it's live.", pass: true },
  { text: "My bad, I sent the wrong file to Sam. Fixed, and I'll double-check from now on.", pass: true },
  { text: "I'd push the price test to next week, the video's going out Monday. OK?", pass: true },
  { text: "Heads up, training might run an hour long tonight.", pass: true },
  { text: "Sure, holding.", pass: true },
  { text: "Can I post it Monday at 7:30?", pass: true },
  { text: "No rush, tomorrow's fine.", pass: true },
  { text: "The waitlist grew by about 40 people today. Nothing for you.", pass: true },
  { text: "Four students said the morning note helped. Want the short version tonight?", pass: true },
  { text: "Should the trial be 7 days or 14?", pass: true },
  { text: "The new price page looks good on phones now. Nothing needed from you.", pass: true },
  { text: "Sorry, I missed the 5 PM check. Caught up now, all fine.", pass: true },
  { text: "The ad costs $5.99 a day. Go for it, or wait till Friday?", pass: true },
  { text: "Rent bill reminder went out to 12 people this morning, all on time.", pass: true },
  { text: "Back in 2026 we said students first, and it still holds.", pass: true },
  { text: "The iPhone install works now. Try it when you're free?", pass: true },
  { text: "We spent about $1,250 on ads last month.", pass: true },

  // Bad: VOICE.md's agent-speak column.
  { text: "Status: sync retry fix in review; CI green; awaiting reviewer sign-off.", pass: false, code: "label" },
  { text: "Training run #14: step 4,180/10,000, loss 1.84 (down from 2.31). ETA 06:00.", pass: false, code: "number" },
  { text: 'Approval required: publish "Study with me" to TikTok/Reels (cost: 0, risk: low, reversible).', pass: false, code: "label" },
  { text: "Error rate exceeded threshold on /api/jarvis/chat (p95 5xx 2.1%).", pass: false, code: "branch_or_file" },

  // Bad: one rule each.
  { text: "", pass: false, code: "empty" },
  { text: `${"The sync is fine again and the team checked it twice so it should hold now, ".repeat(4)}ok.`, pass: false, code: "too_long" },
  { text: "Sync is fixed. Sam checked it. Video is ready. Price test is next week.", pass: false, code: "too_many_sentences" },
  { text: "# Update\nThe sync is fixed.", pass: false, code: "heading" },
  { text: "Done today:\n- the sync\n- the video", pass: false, code: "list" },
  { text: "1. Fixed the sync\n2. Posted the video", pass: false, code: "list" },
  { text: "Update: the video is ready to go.", pass: false, code: "label" },
  { text: "Video goes out tonight, ETA about an hour.", pass: false, code: "label" },
  { text: "The sync is **fixed** now.", pass: false, code: "formatting" },
  { text: "The sync is fixed; the video is ready.", pass: false, code: "semicolons" },
  { text: "Fixed in PR 482, it's merged.", pass: false, code: "ticket" },
  { text: "That's done, see #212 for more.", pass: false, code: "ticket" },
  { text: "The fix is on claude/hq-app now.", pass: false, code: "branch_or_file" },
  { text: "I changed hq-room.ts so it works.", pass: false, code: "branch_or_file" },
  { text: "Pushed 2bd2895f with the fix.", pass: false, code: "branch_or_file" },
  { text: "The COO chat session_01Mhcz6BYyF8TLLXwBiWcWyk is stuck.", pass: false, code: "session" },
  { text: "GPT-5 wrote the captions this time.", pass: false, code: "model" },
  { text: "Claude finished the draft for you.", pass: false, code: "model" },
  { text: "Jarvis is answering faster now.", pass: false, code: "code_name" },
  { text: "The hq_missions table has the new task.", pass: false, code: "code_name" },
  { text: "I turned on OPENAI_REASONING_EFFORT for this.", pass: false, code: "code_name" },
  { text: "I fixed checkVoice so it holds fewer.", pass: false, code: "code_name" },
  { text: "The video is at https://example.com/v now.", pass: false, code: "link" },
  { text: "It's up on lifeflowweb.com now.", pass: false, code: "link" },
  { text: "About 4,180 people opened it today.", pass: false, code: "number" },
  { text: "Retention went up to 41.37 this week.", pass: false, code: "number" },
  { text: "The job finishes at 18:30.", pass: false, code: "clock" },
  { text: "The CI run is green again.", pass: false, code: "jargon" },
  { text: "The fix is awaiting review.", pass: false, code: "report_speak" },
  { text: "Can I post it Monday? Or Tuesday?", pass: false, code: "two_questions" },
  { text: "Video's ready, let me know.", pass: false, code: "vague_ask" },
  { text: "The price card needs your approval.", pass: false, code: "vague_ask" },
];

const codesOf = (text: string) => checkVoice(text).reasons.map((r) => r.code);

describe("checkVoice: the labelled set", () => {
  it("has at least 40 cases, both kinds, and every reason code", () => {
    expect(CASES.length).toBeGreaterThanOrEqual(40);
    expect(CASES.filter((c) => c.pass).length).toBeGreaterThanOrEqual(15);
    expect(CASES.filter((c) => !c.pass).length).toBeGreaterThanOrEqual(25);
    const covered = new Set(CASES.flatMap((c) => (c.pass ? [] : [c.code])));
    // in_a_row is a count, tested below.
    expect(VOICE_REASON_CODES.filter((c) => c !== "in_a_row" && !covered.has(c))).toEqual([]);
  });

  it("is right on at least 95% of the set", () => {
    const wrong = CASES.filter((c) => checkVoice(c.text).ok !== c.pass).map((c) => `${c.pass ? "should pass" : "should fail"}: ${c.text}`);
    expect(wrong).toEqual([]);
    expect((CASES.length - wrong.length) / CASES.length).toBeGreaterThanOrEqual(0.95);
  });

  it.each(CASES.filter((c): c is Extract<Case, { pass: false }> => !c.pass))("catches $code: $text", (c) => {
    expect(codesOf(c.text)).toContain(c.code);
  });

  it("every reason comes with a plain fix", () => {
    for (const c of VOICE_REASON_CODES) expect(VOICE_FIX[c].length).toBeGreaterThan(10);
    const r = checkVoice("Status: done; see PR 12.");
    expect(r.ok).toBe(false);
    for (const x of r.reasons) expect(x.fix).toBe(VOICE_FIX[x.code]);
  });
});

describe("checkVoice: VOICE.md's own table", () => {
  // Every row of the bad-and-good table in docs/design/2026-11-29-headquarters-platform/VOICE.md, word for word.
  const rows = [
    {
      bad: "Status: sync retry fix in review; CI green; awaiting reviewer sign-off.",
      good: "Sync fix is done 👍 Sam's checking it now. Nothing for you.",
    },
    { bad: "Training run #14: step 4,180/10,000, loss 1.84 (down from 2.31). ETA 06:00.", good: "Training's going well. Should be done around 6 tonight." },
    {
      bad: 'Approval required: publish "Study with me" to TikTok/Reels (cost: 0, risk: low, reversible).',
      good: '"Study with me" is ready. Can I post it Monday 7:30?',
    },
    {
      bad: "Error rate exceeded threshold on /api/jarvis/chat (p95 5xx 2.1%).",
      good: "Heads up, the chat was failing for some people for 10 minutes. Fixed now.",
    },
  ];
  it.each(rows)("holds the agent-speak and passes the human version: $good", ({ bad, good }) => {
    expect(checkVoice(bad).ok).toBe(false);
    expect(checkVoice(good)).toEqual({ ok: true, reasons: [] });
  });
});

describe("checkVoice: counts", () => {
  it("allows three bubbles in a row and holds the fourth", () => {
    expect(checkVoice("Sync's fixed. Nothing for you.", { inARow: IN_A_ROW_MAX - 1 }).ok).toBe(true);
    expect(checkVoice("Sync's fixed. Nothing for you.", { inARow: IN_A_ROW_MAX }).reasons.map((r) => r.code)).toEqual(["in_a_row"]);
  });
  it("measures a bubble in characters, emoji counted once", () => {
    expect(checkVoice("👍".repeat(BUBBLE_MAX)).ok).toBe(true);
    expect(codesOf("a".repeat(BUBBLE_MAX + 1))).toContain("too_long");
  });
  it("counts sentences on the words, not on decimals, abbreviations or ellipses", () => {
    expect(countSentences("Done, it's live.")).toBe(1);
    expect(countSentences("It costs $5.99, e.g. less than lunch... Want it?")).toBe(2);
    expect(countSentences("One. Two! Three? Four.")).toBe(4);
    expect(countSentences("First line\nSecond line")).toBe(2);
  });
  it("keeps money, years, round numbers and normal times", () => {
    for (const t of ["It's $9.99 a month.", "We hit 10,000 people.", "Since 2025 it's been fine.", "Call at 7:30 or 10:15 then.", "We're at 41% of the week."])
      expect(codesOf(t)).toEqual([]);
  });
  it("lets a real camelCase name through", () => {
    expect(codesOf("It works on iPhone and iPad now, and on macOS.")).toEqual([]);
  });
});
