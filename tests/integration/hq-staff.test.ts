import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db/client";
import { hqActivity, hqApprovals, hqChats, hqKeys, hqMissions, hqPauses, hqRoomMessages } from "@/server/db/schema";
import { createHqKey } from "@/server/services/hq";
import { listRoomMessages, ownerMessagesFor, postAgentMessage, postOwnerMessage } from "@/server/services/hq-room";
import { hqHome, roomFeed } from "@/server/services/hq-room-feed";
import { pause } from "@/server/services/hq-rules";
import { fitReply, STAFF_INSTRUCTIONS, staffReply, type StaffAnswer, type StaffLlm } from "@/server/services/hq-staff";
import { makeUser } from "../helpers";

/*
 * The Chief of Staff (owner, 2026-11-30): what he says to everyone in the room is answered at once from HQ itself, a
 * question when only he can settle it, and real work handed to one head with a brief. The model is a script here.
 */

afterAll(closeDb);

const db = () => getDb();
const owner = { email: "owner@test.local" };
let admin: { id: string; email: string };

beforeEach(async () => {
  const d = db();
  await d.delete(hqRoomMessages);
  await d.delete(hqPauses);
  await d.delete(hqActivity);
  await d.delete(hqApprovals);
  await d.delete(hqMissions);
  await d.delete(hqChats);
  await d.delete(hqKeys);
  const { user } = await makeUser("HQ Owner");
  admin = { id: user.id, email: user.email };
});

const BRIEF = {
  goal: "Stop the sync from stalling.",
  context: "It stalled twice this week.",
  doneMeans: "A test shows it recovers.",
  limits: "No change to what people see.",
  openQuestions: "None",
};
const scripted = (a: StaffAnswer | null) => {
  const seen: { system: string; facts: string }[] = [];
  const llm: StaffLlm = async (system, facts) => {
    seen.push({ system, facts });
    return a;
  };
  return { llm, seen };
};
const say = async (text: string, extra: Record<string, unknown> = {}) => (await postOwnerMessage(db(), owner, { text, ...extra })).message;

describe("the Chief of Staff", () => {
  it("answers small talk from HQ's own facts, once, and that answer is the answer (no head finds it to do)", async () => {
    const cto = (await createHqKey(db(), admin, "CTO", "developer")).token;
    expect(cto).toBeTruthy();
    const m = await say("yo whats up team");
    const { llm, seen } = scripted({ reply: "Hey Ali. All quiet, nothing is waiting on you.", asks: false, to: null, brief: null });
    const r = await staffReply(db(), m.id, llm);
    expect(r).toMatchObject({ posted: true, to: null, asks: false });
    // His words and HQ's records are the facts; the rules are the same static text every time.
    expect(seen[0].system).toBe(STAFF_INSTRUCTIONS);
    expect(seen[0].facts).toContain("<ali_said>\nyo whats up team\n</ali_said>");
    expect(seen[0].facts).toContain("Needs Ali: 0");
    const room = await listRoomMessages(db(), "room");
    expect(room.map((x) => [x.from, x.body])).toEqual([
      ["owner", "yo whats up team"],
      ["staff", "Hey Ali. All quiet, nothing needs you."],
    ]);
    expect(room[1]).toMatchObject({ level: "understood", brief: null, replyTo: m.id, held: false });
    // Answered: no head's inbox carries it, and a second call changes nothing.
    expect(await ownerMessagesFor(db(), "developer")).toEqual([]);
    expect(await staffReply(db(), m.id, llm)).toEqual({ posted: false, why: "answered" });
    expect(await listRoomMessages(db(), "room")).toHaveLength(2);
    // His bubble reads as answered in the room.
    const feed = await roomFeed(db());
    expect(feed.find((f) => f.type === "message" && f.from === "owner")).toMatchObject({ receipt: "answered" });
  });

  it("hands real work to one head with a brief: only that head (and the COO) finds it, with the brief attached", async () => {
    const m = await say("the sync keeps stalling, fix it");
    const r = await staffReply(
      db(),
      m.id,
      scripted({ reply: "Got it. The CTO has this: stop the sync from stalling.", asks: false, to: "developer", brief: BRIEF }).llm,
    );
    expect(r).toMatchObject({ posted: true, to: "developer" });
    const [mine] = await ownerMessagesFor(db(), "developer");
    expect(mine).toMatchObject({ id: m.id, body: "the sync keeps stalling, fix it" });
    expect(mine.brief).toBe(
      "Goal: Stop the sync from stalling.\nContext: It stalled twice this week.\nDone means: A test shows it recovers.\nLimits: No change to what people see.\nOpen questions: None",
    );
    expect(await ownerMessagesFor(db(), "marketing")).toEqual([]);
    expect((await ownerMessagesFor(db(), "assistant")).map((x) => x.id)).toEqual([m.id]);
    // Once the head answers, it is answered for everyone.
    await postAgentMessage(
      db(),
      { role: "developer", keyName: "CTO" },
      { text: "On it. I'll tell you when the test passes.", replyTo: m.id, level: "understood", brief: "Goal: x" },
    );
    expect(await ownerMessagesFor(db(), "developer")).toEqual([]);
  });

  it("asks one question when only he can settle it: it needs him, the work waits, and his reply gets a new answer", async () => {
    const m = await say("make the home page better");
    const q = await staffReply(
      db(),
      m.id,
      scripted({ reply: "Do you mean the app's Today or the website's front page?", asks: true, to: "designer", brief: BRIEF }).llm,
    );
    expect(q).toMatchObject({ posted: true, asks: true, to: null });
    const room = await listRoomMessages(db(), "room");
    expect(room[1]).toMatchObject({ from: "staff", level: "question", brief: null });
    expect((await hqHome(db())).needsCount).toBe(1);
    expect(await ownerMessagesFor(db(), "designer")).toEqual([]);
    // He answers the question: it clears, and his answer is a new message the Chief of Staff answers too.
    const a = await say("the app's Today", { replyTo: room[1].id });
    expect((await hqHome(db())).needsCount).toBe(0);
    expect(await staffReply(db(), a.id, scripted({ reply: "Clear. The design lead has it.", asks: false, to: "designer", brief: BRIEF }).llm)).toMatchObject({
      posted: true,
      to: "designer",
    });
  });

  it("stays out when he picked who hears it, when he answers a head, on a private line, while everything is paused, and with no model", async () => {
    const { llm, seen } = scripted({ reply: "Hi.", asks: false, to: null, brief: null });
    const picked = await say("ship it", { to: ["developer"] });
    expect(await staffReply(db(), picked.id, llm)).toEqual({ posted: false, why: "not_his" });
    const fromCto = (await postAgentMessage(db(), { role: "developer", keyName: "CTO" }, { text: "Fixed now. Nothing for you." })).message;
    const toCto = await say("thanks", { replyTo: fromCto.id });
    expect(await staffReply(db(), toCto.id, llm)).toEqual({ posted: false, why: "not_his" });
    const dm = (await postOwnerMessage(db(), owner, { chat: "designer", text: "Love the new sky." })).message;
    expect(await staffReply(db(), dm.id, llm)).toEqual({ posted: false, why: "not_his" });
    expect(await staffReply(db(), fromCto.id, llm)).toEqual({ posted: false, why: "not_his" });
    const open = await say("anyone there?");
    expect(await staffReply(db(), open.id, null)).toEqual({ posted: false, why: "no_model" });
    expect(await staffReply(db(), open.id, scripted(null).llm)).toEqual({ posted: false, why: "no_answer" });
    await pause(db(), { kind: "owner", email: owner.email }, { scope: "company" }, "Hold everything");
    expect(await staffReply(db(), open.id, llm)).toEqual({ posted: false, why: "paused" });
    expect(seen).toEqual([]);
    expect((await listRoomMessages(db(), "room")).some((x) => x.from === "staff")).toBe(false);
  });

  it("never posts a wall of text: a long answer is cut to its first sentences, and one that still breaks the voice rules isn't posted", async () => {
    const long = "Hey Ali. One thing waits on you. The CTO is fixing the sync. The CMO is drafting a post. Research is quiet.";
    expect(fitReply(long)).toBe("Hey Ali. One thing waits on you. The CTO is fixing the sync.");
    expect(fitReply("All quiet: nothing is waiting on you.")).toBe("All quiet: nothing needs you.");
    expect(fitReply("Status: done — see PR #12")).toBeNull();
    const m = await say("status?");
    expect(await staffReply(db(), m.id, scripted({ reply: "Status: done; CI green; PR #12 merged", asks: false, to: null, brief: null }).llm)).toEqual({
      posted: false,
      why: "voice",
    });
  });

  it("an unknown head or a missing brief is no hand-over: the reply still posts, and everyone still finds his words", async () => {
    const m = await say("look into churn");
    expect(
      await staffReply(db(), m.id, scripted({ reply: "Got it. I'll get this to the right person.", asks: false, to: "cfo", brief: BRIEF }).llm),
    ).toMatchObject({ posted: true, to: null });
    // No brief on the reply, so it counts as the answer.
    expect(await ownerMessagesFor(db(), "researcher")).toEqual([]);
  });
});
