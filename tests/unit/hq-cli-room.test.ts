import { describe, expect, it } from "vitest";
import { buildRequest, inboxSummary, parseArgs } from "../../scripts/hq";

const S = { sessionId: "session_01Mhcz6BYyF8TLLXwBiWcWyk" };
const ID = "4b0c4c4e-8a1d-4c55-9d1f-0d6f3c1e2a7b";

describe("hq cli: the room", () => {
  it("say posts the words, never a sender", () => {
    const r = buildRequest("say", parseArgs(["say", "Video's ready. Want me to post it?"]), S);
    expect(r).toEqual({ method: "POST", path: "/api/hq/report", body: { type: "say", text: "Video's ready. Want me to post it?", ...S } });
    expect(r.body).not.toHaveProperty("from");
    expect(r.body).not.toHaveProperty("role");
  });

  it("say takes a chat, a reply, a card, a mission and a client id", () => {
    const r = buildRequest(
      "say",
      parseArgs(["say", "--text", "Yes, Monday.", "--chat", "marketing", "--reply", ID, "--approval", ID, "--mission", ID, "--client-id", "m-1"]),
    );
    expect(r.body).toEqual({ type: "say", text: "Yes, Monday.", chat: "marketing", replyTo: ID, approvalId: ID, missionId: ID, clientId: "m-1" });
  });

  it("say --rewrite sends the COO's simpler words for a held message", () => {
    expect(buildRequest("say", parseArgs(["say", "--rewrite", ID, "Sync's fixed. Nothing for you."])).body).toEqual({
      type: "say",
      rewrite: ID,
      text: "Sync's fixed. Nothing for you.",
    });
  });

  it("refuses an empty say and a bad room id", () => {
    expect(() => buildRequest("say", parseArgs(["say"]))).toThrow(/Usage: say/);
    expect(() => buildRequest("room hold", parseArgs(["room", "hold", "nope", "--reason", "x"]))).toThrow(/Usage: room/);
    expect(() => buildRequest("room hold", parseArgs(["room", "hold", ID]))).toThrow(/Missing --reason/);
  });

  it("room hold and release", () => {
    expect(buildRequest("room hold", parseArgs(["room", "hold", ID, "--reason", "Wrong day"])).body).toEqual({
      type: "room",
      action: "hold",
      id: ID,
      reason: "Wrong day",
    });
    expect(buildRequest("room release", parseArgs(["room", "release", ID])).body).toEqual({ type: "room", action: "release", id: ID });
  });

  it("the COO's inbox lists held messages first, with how to say them simpler", () => {
    const lines = inboxSummary({ held: [{ id: ID, from: "marketing", body: "Status: done", reasons: [{ fix: "Drop the report labels." }] }] });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(`say --rewrite ${ID}`);
    expect(lines[0]).toContain("Drop the report labels.");
  });

  it("say --reply answers one of the owner's messages, in his private line or the room", () => {
    expect(buildRequest("say", parseArgs(["say", "--chat", "developer", "--reply", ID, "Shouldn't. A new check catches it first."])).body).toEqual({
      type: "say",
      text: "Shouldn't. A new check catches it first.",
      chat: "developer",
      replyTo: ID,
    });
  });

  it("inbox sends which chat is asking, so a shared key reads only its own head's line", () => {
    expect(buildRequest("inbox", parseArgs(["inbox"]), S).path).toBe(`/api/hq/inbox?session=${S.sessionId}`);
    expect(buildRequest("inbox", parseArgs(["inbox"])).path).toBe("/api/hq/inbox");
  });

  it("inbox prints the owner's words first, with the exact command to answer", () => {
    const lines = inboxSummary({
      held: [{ id: ID, from: "qa", body: "Status: done", reasons: [{ fix: "Drop the report labels." }] }],
      messages: [
        {
          id: ID,
          type: "room",
          chat: "room",
          body: "Thanks. Will it happen again?",
          replyTo: { from: "developer", body: "Fixed now." },
          answerWith: `say --reply ${ID} "..."`,
        },
        { id: ID, type: "private", chat: "developer", body: "What broke earlier?", replyTo: null, answerWith: `say --chat developer --reply ${ID} "..."` },
      ],
    });
    expect(lines[0]).toBe(
      `THE OWNER SAID in the room: "Thanks. Will it happen again?" (${ID}), answering developer: "Fixed now.". Answer with: say --reply ${ID} "..."`,
    );
    expect(lines[1]).toContain("to you, just you two");
    expect(lines[1]).toContain(`say --chat developer --reply ${ID}`);
    expect(lines[2]).toContain("SAY IT SIMPLER");
  });
});

describe("hq cli: the rulebook (step 5)", () => {
  it("spend reserve, settle and release name a key and cents, never a head", () => {
    expect(buildRequest("spend reserve", parseArgs(["spend", "reserve", "--key", "video-1", "--cents", "1250", "--note", "Higgsfield"]), S).body).toEqual({
      type: "spend",
      action: "reserve",
      key: "video-1",
      cents: 1250,
      note: "Higgsfield",
      ...S,
    });
    expect(buildRequest("spend settle", parseArgs(["spend", "settle", "--key", "video-1", "--cents", "1100"])).body).toEqual({
      type: "spend",
      action: "settle",
      key: "video-1",
      cents: 1100,
    });
    const rel = buildRequest("spend release", parseArgs(["spend", "release", "--key", "video-1"])).body;
    expect(rel).toEqual({ type: "spend", action: "release", key: "video-1" });
    expect(rel).not.toHaveProperty("role");
  });

  it("refuses spend without a key or with cents that aren't a whole number", () => {
    expect(() => buildRequest("spend reserve", parseArgs(["spend", "reserve", "--cents", "5"]))).toThrow(/Missing --key/);
    expect(() => buildRequest("spend reserve", parseArgs(["spend", "reserve", "--key", "a", "--cents", "1.5"]))).toThrow(/Usage: spend reserve/);
    expect(() => buildRequest("spend settle", parseArgs(["spend", "settle", "--key", "a"]))).toThrow(/Usage: spend settle/);
  });

  it("a paused inbox says so before anything else", () => {
    const lines = inboxSummary({
      paused: { scope: "agent", note: "Paused by the owner." },
      messages: [{ id: ID, type: "room", chat: "room", body: "Hi", answerWith: "say ..." }],
    });
    expect(lines[0]).toMatch(/^PAUSED: Paused by the owner\. Stop work now\./);
    expect(lines[1]).toContain("THE OWNER SAID");
  });
});
