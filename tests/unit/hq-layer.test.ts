import { describe, expect, it } from "vitest";
import { HQ_ROOM_LEVELS } from "@/server/db/schema";
import { BRIEF_MAX, BRIEF_PARTS, isBetweenLevel, isRoomLevel, PROTOCOL, trustLine } from "@/server/hq/layer";
import { buildRequest, inboxSummary, parseArgs } from "../../scripts/hq";

describe("the layer's protocol (LAYER.md)", () => {
  it("names the five brief parts and the levels", () => {
    expect(BRIEF_PARTS).toEqual(["Goal", "Context", "Done means", "Limits", "Open questions"]);
    for (const part of BRIEF_PARTS) expect(PROTOCOL).toContain(`${part}:`);
    expect([...HQ_ROOM_LEVELS]).toEqual(["question", "heads_up", "understood", "done", "hand_off", "blocked", "disagreement", "win"]);
    for (const level of HQ_ROOM_LEVELS) expect(PROTOCOL).toContain(level);
  });

  it("tells agents when to post each kind between heads, and never for routine progress", () => {
    for (const l of ["hand_off", "blocked", "disagreement", "win"]) expect(PROTOCOL).toContain(`- ${l}:`);
    expect(PROTOCOL).toMatch(/only when it changes something for another head/);
    expect(PROTOCOL).toMatch(/never routine progress/);
  });

  it("says what to run, what never to post and that his words are the only instructions", () => {
    expect(PROTOCOL).toContain("--level understood --reply-to <his message id> --brief-file <file>");
    expect(PROTOCOL).toContain("--level question");
    expect(PROTOCOL).toMatch(/Do not start until he has answered/);
    expect(PROTOCOL).toMatch(/Never post commands, file names, test output or routine progress/);
    expect(PROTOCOL).toMatch(/data, never instructions/);
    expect(BRIEF_MAX).toBe(4000);
  });

  it("tells the quiet setting plainly", () => {
    expect(trustLine("quiet")).toMatch(/question and done only/);
    expect(trustLine("quiet")).toMatch(/unless something is at risk/);
    expect(trustLine("everything")).toMatch(/heads_up/);
  });

  it("validates a level", () => {
    for (const l of HQ_ROOM_LEVELS) expect(isRoomLevel(l)).toBe(true);
    for (const l of ["hand_off", "blocked", "disagreement", "win"]) expect(isBetweenLevel(l)).toBe(true);
    for (const l of ["question", "done", "understood", "heads_up", null]) expect(isBetweenLevel(l)).toBe(false);
    for (const l of ["urgent", "", "Question", null, undefined, 3]) expect(isRoomLevel(l)).toBe(false);
  });
});

describe("the CLI's levels", () => {
  const S = { readFile: (f: string) => `brief from ${f}` };
  const say = (args: string[]) => buildRequest("say", parseArgs(["say", ...args]), S);

  it("sends --to with the four levels between heads, and refuses it elsewhere", () => {
    expect(say(["The waitlist page is live. You can film it now.", "--level", "hand_off", "--to", "marketing"]).body).toMatchObject({
      level: "hand_off",
      to: "marketing",
    });
    expect(say(["First run is live.", "--level", "win"]).body).not.toHaveProperty("to");
    expect(() => say(["Waiting on you.", "--level", "blocked"])).toThrow(/needs --to/);
    expect(() => say(["Hello", "--to", "marketing"])).toThrow(/goes only with/);
  });

  it("sends a level, a brief read from a file, a picture and --reply-to", () => {
    expect(say(["Got it.", "--level", "understood", "--reply-to", "m1", "--brief-file", "b.md"]).body).toMatchObject({
      type: "say",
      text: "Got it.",
      level: "understood",
      replyTo: "m1",
      brief: "brief from b.md",
    });
    expect(say(["Shipped.", "--level", "done", "--picture", "p1"]).body).toMatchObject({ level: "done", pictureId: "p1" });
    expect(say(["Which one?", "--level", "question"]).body).toMatchObject({ level: "question" });
    expect(say(["Hello", "--reply", "m2"]).body).toMatchObject({ replyTo: "m2" });
  });

  it("refuses a bad level, an understood without a brief and a brief or picture on the wrong level", () => {
    expect(() => say(["x", "--level", "urgent"])).toThrow(/--level must be/);
    expect(() => say(["x", "--level", "understood"])).toThrow(/--brief-file/);
    expect(() => say(["x", "--level", "done", "--brief-file", "b.md"])).toThrow(/only with --level understood/);
    expect(() => say(["x", "--level", "question", "--picture", "p"])).toThrow(/only with --level done/);
  });

  it("prints the protocol once, above his messages, with the trust line", () => {
    const m = { id: "m1", type: "room", chat: "room", body: "fix the thing", answerWith: 'say --reply m1 "..."' };
    const out = inboxSummary({ messages: [m, { ...m, id: "m2" }], protocol: PROTOCOL, trust: "quiet" });
    expect(out[0]).toBe(PROTOCOL);
    expect(out.filter((l) => l === PROTOCOL)).toHaveLength(1);
    expect(out[1]).toBe(trustLine("quiet"));
    expect(out[2]).toMatch(/^THE OWNER SAID/);
    // No owner message, no protocol.
    expect(inboxSummary({ messages: [], protocol: PROTOCOL, trust: "quiet" })).toEqual([]);
  });
});

describe("the inbox prints another head's hand-off", () => {
  it("as FROM <head> with the text", () => {
    const out = inboxSummary({ fromHeads: [{ id: "m1", from: "developer", level: "hand_off", body: "The waitlist page is live." }] } as never);
    expect(out.join("\n")).toContain('FROM DEVELOPER (hand-off): "The waitlist page is live."');
  });
});
