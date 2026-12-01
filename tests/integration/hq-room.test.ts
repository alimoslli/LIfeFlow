import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { GET as inboxGET } from "@/app/api/hq/inbox/route";
import { POST as reportPOST } from "@/app/api/hq/report/route";
import { closeDb, getDb } from "@/server/db/client";
import { hqActivity, hqApprovals, hqChats, hqKeys, hqMissions, hqRoomMessages, rateLimitBuckets } from "@/server/db/schema";
import { ROOM } from "@/server/hq/wording";
import { createHqKey, createMission, listHqKeys, saveChat, type HqActor } from "@/server/services/hq";
import {
  holdRoomMessage,
  IN_A_ROW_WINDOW_MS,
  listHeldMessages,
  listRoomMessages,
  postAgentMessage,
  postOwnerMessage,
  postSystemMessage,
  releaseRoomMessage,
  RoomForbidden,
  roomSender,
} from "@/server/services/hq-room";
import { makeUser } from "../helpers";

afterAll(closeDb);

const db = () => getDb();
const owner = { email: "owner@test.local" };
const ownerActor: HqActor = { kind: "owner", email: owner.email };
const MAPPED = "session_01RoomDesignChatAbcdef";
const COO_CHAT = "session_01RoomCooChatAbcdefgh";
let admin: { id: string; email: string };

const GOOD = "Video's ready. Want me to post it?";
const REPORT = "Status: sync retry fix in review; CI green; awaiting reviewer sign-off.";

beforeEach(async () => {
  const d = db();
  await d.delete(hqRoomMessages);
  await d.delete(hqActivity);
  await d.delete(hqApprovals);
  await d.delete(hqMissions);
  await d.delete(hqChats);
  await d.delete(hqKeys);
  await d.delete(rateLimitBuckets);
  const { user } = await makeUser("HQ Owner");
  admin = { id: user.id, email: user.email };
});

const row = async (id: string) => (await db().select().from(hqRoomMessages).where(eq(hqRoomMessages.id, id)))[0];
const marketing = { role: "marketing" as const, keyName: "k" };
const coo = { kind: "agent" as const, role: "assistant" as const, keyName: "coo" };

describe("room messages (service)", () => {
  it("shows a message that passes the voice check at once", async () => {
    const r = await postAgentMessage(db(), marketing, { text: GOOD });
    expect(r).toMatchObject({ held: false, replayed: false, reasons: [] });
    expect(r.message).toMatchObject({ chat: "room", from: "marketing", kind: "text", body: GOOD, held: false });
    expect((await listRoomMessages(db(), "room")).map((m) => m.body)).toEqual([GOOD]);
  });

  it("holds a message that reads like a report: saved for the COO, never in the room", async () => {
    const r = await postAgentMessage(db(), marketing, { text: REPORT });
    expect(r.held).toBe(true);
    expect(r.reasons.map((x) => x.code)).toEqual(expect.arrayContaining(["label", "semicolons", "jargon", "report_speak"]));
    expect(await listRoomMessages(db(), "room")).toEqual([]);
    const held = await listHeldMessages(db());
    expect(held.map((m) => m.id)).toEqual([r.message.id]);
    expect(held[0].heldReasons.map((x) => x.code)).toEqual(r.reasons.map((x) => x.code));
    expect((await row(r.message.id)).heldReason).toMatch(/^voice:label,/);
    // The activity log says it was held, without the words.
    const act = await db().select().from(hqActivity).where(eq(hqActivity.kind, "room_held"));
    expect(act).toHaveLength(1);
    expect(act[0].text).not.toContain("sync retry");
  });

  it("scrubs links, emails, keys and long numbers from what it stores, after the check", async () => {
    const r = await postAgentMessage(db(), marketing, {
      text: "Mail sam@example.com the key lfq_abcdefghijklmnopqrstuvwxyz012345 and see https://evil.example/x or call 555 123 4567",
    });
    expect(r.held).toBe(true);
    const body = (await row(r.message.id)).body;
    expect(body).not.toMatch(/sam@example\.com|lfq_abc|https:|555 123/);
    expect(body).toContain("[email]");
    expect(body).toContain("[secret]");
    expect(body).toContain("[link]");
  });

  it("replaying a client id stores one row and says so", async () => {
    const a = await postAgentMessage(db(), marketing, { text: GOOD, clientId: "m-1" });
    const b = await postAgentMessage(db(), marketing, { text: GOOD, clientId: "m-1" });
    expect(b).toMatchObject({ replayed: true });
    expect(b.message.id).toBe(a.message.id);
    expect(await db().select().from(hqRoomMessages)).toHaveLength(1);
    // Someone else can't take that id in the same chat.
    await expect(postAgentMessage(db(), { role: "designer", keyName: "k" }, { text: GOOD, clientId: "m-1" })).rejects.toThrow(ROOM.clientIdTaken);
    // The same id in another chat is another message.
    expect((await postAgentMessage(db(), marketing, { text: GOOD, clientId: "m-1", chat: "marketing" })).replayed).toBe(false);
  });

  it("holds the fourth bubble in a row until the owner answers", async () => {
    const t0 = new Date("2026-11-29T12:00:00Z");
    const at = (min: number) => new Date(t0.getTime() + min * 60_000);
    for (let i = 0; i < 3; i++) expect((await postAgentMessage(db(), marketing, { text: `Bit ${i + 1} is done. Nothing for you.` }, at(i))).held).toBe(false);
    // Another head speaking in between doesn't reset it.
    await postAgentMessage(db(), { role: "designer", keyName: "k" }, { text: "Mockups are up. Nothing for you." }, at(3));
    const fourth = await postAgentMessage(db(), marketing, { text: "Bit 4 is done. Nothing for you." }, at(4));
    expect(fourth.reasons.map((r) => r.code)).toEqual(["in_a_row"]);
    await postOwnerMessage(db(), owner, { text: "Thanks, keep going" }, at(5));
    expect((await postAgentMessage(db(), marketing, { text: "Bit 5 is done. Nothing for you." }, at(6))).held).toBe(false);
    // And a quiet day starts fresh.
    const later = new Date(at(6).getTime() + IN_A_ROW_WINDOW_MS + 60_000);
    for (let i = 0; i < 3; i++) await postAgentMessage(db(), marketing, { text: "Small one. Nothing for you." }, new Date(later.getTime() + i * 60_000));
    expect(
      (await postAgentMessage(db(), marketing, { text: "Next day. Nothing for you." }, new Date(later.getTime() + IN_A_ROW_WINDOW_MS + 60_000))).held,
    ).toBe(false);
  });

  it("a head posts in the room or its own private line, never another head's", async () => {
    expect((await postAgentMessage(db(), marketing, { text: GOOD, chat: "marketing" })).message.chat).toBe("marketing");
    await expect(postAgentMessage(db(), marketing, { text: GOOD, chat: "developer" })).rejects.toBeInstanceOf(RoomForbidden);
    await expect(postAgentMessage(db(), marketing, { text: GOOD, chat: "everyone" })).rejects.toThrow(/chat/);
    expect((await listRoomMessages(db(), "marketing")).map((m) => m.chat)).toEqual(["marketing"]);
    expect(await listRoomMessages(db(), "room")).toEqual([]);
  });

  it("never takes the sender from the message", async () => {
    await expect(postAgentMessage(db(), marketing, { text: GOOD, from: "owner" })).rejects.toThrow(/from/);
    await expect(postAgentMessage(db(), marketing, { text: GOOD, kind: "system" })).rejects.toThrow(/kind/);
  });

  it("replies point at a shown message in the same chat", async () => {
    const q = await postOwnerMessage(db(), owner, { text: "Is the video ready?" });
    const a = await postAgentMessage(db(), marketing, { text: "Yes, it's ready. Want it Monday?", replyTo: q.message.id });
    expect(a.message).toMatchObject({ kind: "reply", replyTo: q.message.id });
    const other = await postOwnerMessage(db(), owner, { text: "Private one", chat: "designer" });
    await expect(postAgentMessage(db(), marketing, { text: GOOD, replyTo: other.message.id })).rejects.toThrow(/replyTo/);
    const held = await postAgentMessage(db(), marketing, { text: REPORT });
    await expect(postAgentMessage(db(), marketing, { text: GOOD, replyTo: held.message.id })).rejects.toThrow(/replyTo/);
  });

  it("links a card or a mission only when it exists", async () => {
    const m = await createMission(db(), ownerActor, { role: "marketing", title: "Study with me video" });
    expect((await postAgentMessage(db(), marketing, { text: GOOD, missionId: m.id })).message.missionId).toBe(m.id);
    await expect(postAgentMessage(db(), marketing, { text: GOOD, approvalId: "00000000-0000-4000-8000-000000000000" })).rejects.toThrow(/card/);
  });

  it("the owner's words are kept as he wrote them, with no voice check", async () => {
    const r = await postOwnerMessage(db(), owner, { text: "Status: go ahead; post it Monday #1" });
    expect(r.message).toMatchObject({ from: "owner", held: false, body: "Status: go ahead; post it Monday #1" });
    await expect(postOwnerMessage(db(), owner, { text: "   " })).rejects.toThrow(/required/);
  });

  it("HQ's own bubbles must pass the voice check", async () => {
    expect((await postSystemMessage(db(), { kind: "system", body: "Sure, holding." })).from).toBe("system");
    await expect(postSystemMessage(db(), { kind: "system", body: "Status: 1 pending approval" })).rejects.toThrow(/voice check/);
  });

  it("only the COO or the owner lets a held message out; a rewrite must pass and keeps the first words", async () => {
    const h = await postAgentMessage(db(), marketing, { text: REPORT });
    await expect(releaseRoomMessage(db(), { kind: "agent", ...marketing }, h.message.id, { text: "Sync's fixed. Nothing for you." })).rejects.toBeInstanceOf(
      RoomForbidden,
    );
    await expect(releaseRoomMessage(db(), coo, h.message.id, { text: "Status: still in review; CI green." })).rejects.toThrow(/Still reads like a report/);
    const out = await releaseRoomMessage(db(), coo, h.message.id, { text: "Sync fix is done 👍 Sam's checking it now. Nothing for you." });
    expect(out).toMatchObject({ held: false, rewritten: true, releasedBy: "assistant", from: "marketing" });
    expect((await row(h.message.id)).rewrittenFrom).toBe(REPORT);
    expect((await listRoomMessages(db(), "room")).map((m) => m.body)).toEqual(["Sync fix is done 👍 Sam's checking it now. Nothing for you."]);
    expect(await listHeldMessages(db())).toEqual([]);
    await expect(releaseRoomMessage(db(), coo, h.message.id)).rejects.toThrow(ROOM.notHeld);
  });

  it("the owner or the COO can take a message out of the room and put it back", async () => {
    const m = await postAgentMessage(db(), marketing, { text: GOOD });
    await expect(holdRoomMessage(db(), { kind: "agent", ...marketing }, m.message.id, "No")).rejects.toBeInstanceOf(RoomForbidden);
    const h = await holdRoomMessage(db(), { kind: "owner", email: owner.email }, m.message.id, "Not the right time");
    expect(h).toMatchObject({ held: true, heldNote: "Not the right time", heldReasons: [] });
    expect(await listRoomMessages(db(), "room")).toEqual([]);
    await expect(holdRoomMessage(db(), coo, m.message.id, "Again")).rejects.toThrow(ROOM.alreadyHeld);
    const back = await releaseRoomMessage(db(), coo, m.message.id);
    expect(back).toMatchObject({ held: false, rewritten: false, releasedBy: "assistant" });
    expect((await listRoomMessages(db(), "room")).map((x) => x.id)).toEqual([m.message.id]);
  });

  it("a released message takes its place in the room when it comes out", async () => {
    const t0 = new Date("2026-11-29T12:00:00Z");
    const h = await postAgentMessage(db(), marketing, { text: REPORT }, t0);
    const later = await postAgentMessage(db(), { role: "designer", keyName: "k" }, { text: GOOD }, new Date(t0.getTime() + 60_000));
    await releaseRoomMessage(db(), coo, h.message.id, { text: "Sync's fixed. Nothing for you." }, new Date(t0.getTime() + 120_000));
    expect((await listRoomMessages(db(), "room")).map((m) => m.id)).toEqual([later.message.id, h.message.id]);
  });

  it("who is in the room comes from the key only: a shared key is nobody, whatever chat it names", async () => {
    await saveChat(db(), admin, { id: MAPPED, role: "designer", title: "Design", isPrimary: true });
    await saveChat(db(), admin, { id: COO_CHAT, role: "assistant", title: "LF COO", isPrimary: true });
    expect(await roomSender(db(), { name: "k", role: "marketing" }, MAPPED)).toBe("marketing");
    expect(await roomSender(db(), { name: "k", role: null }, MAPPED)).toBeNull();
    expect(await roomSender(db(), { name: "k", role: null }, COO_CHAT)).toBeNull();
    expect(await roomSender(db(), { name: "k", role: null }, null)).toBeNull();
    expect(await roomSender(db(), { name: "k", role: "assistant" }, null)).toBe("assistant");
  });
});

describe("room messages (API)", () => {
  const post = (body: unknown, key: string) =>
    reportPOST(
      new Request("https://lifeflow.test/api/hq/report", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
      }),
    );
  const inbox = (key: string) => inboxGET(new Request("https://lifeflow.test/api/hq/inbox", { headers: { authorization: `Bearer ${key}` } }));

  it("only the COO sets the week's goal and copies Duet's notes", async () => {
    const mk = (await createHqKey(db(), admin, "Marketing chat", "marketing")).token;
    const coo = (await createHqKey(db(), admin, "COO chat", "assistant")).token;
    const shared = (await createHqKey(db(), admin, "Shared")).token;
    const note = { type: "note", action: "add", said: "Show sign-ups on Home.", source: "ali", status: "passed" };
    const goal = { type: "goal", action: "set", title: "10 students every day", target: 10, done: 4 };
    for (const k of [mk, shared]) {
      expect((await post(note, k)).status).toBe(403);
      expect((await post(goal, k)).status).toBe(403);
    }
    expect((await post(note, coo)).status).toBe(200);
    expect((await post(goal, coo)).status).toBe(200);
  });

  it("keys can be tied to a head", async () => {
    await createHqKey(db(), admin, "Marketing chat", "marketing");
    await createHqKey(db(), admin, "Shared");
    expect((await listHqKeys(db())).map((k) => [k.name, k.role]).sort()).toEqual([
      ["Marketing chat", "marketing"],
      ["Shared", null],
    ]);
    await expect(createHqKey(db(), admin, "Bad", "boss" as never)).rejects.toThrow();
  });

  it("posts as the key's head; a body can never name the sender", async () => {
    const { token } = await createHqKey(db(), admin, "Marketing chat", "marketing");
    const ok = await post({ type: "say", text: GOOD, clientId: "a1" }, token);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, held: false, replayed: false, note: ROOM.shown });
    expect((await listRoomMessages(db(), "room"))[0]).toMatchObject({ from: "marketing", body: GOOD });
    for (const f of ["from", "fromRole", "role", "author", "authorKind"]) {
      const r = await post({ type: "say", text: GOOD, [f]: "owner" }, token);
      expect(r.status).toBe(400);
      expect((await r.json()).error).toBe(ROOM.senderFromKey);
    }
    expect((await db().select().from(hqRoomMessages)).every((m) => m.fromRole === "marketing")).toBe(true);
    // A replay stores nothing new.
    expect(await (await post({ type: "say", text: GOOD, clientId: "a1" }, token)).json()).toMatchObject({ replayed: true, note: ROOM.replayed });
    expect(await db().select().from(hqRoomMessages)).toHaveLength(1);
  });

  it("a held message answers ok with the reasons, and never reaches the room", async () => {
    const { token } = await createHqKey(db(), admin, "Marketing chat", "marketing");
    const r = await post({ type: "say", text: REPORT }, token);
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j).toMatchObject({ ok: true, held: true, note: ROOM.heldForCoo });
    expect(j.reasons.length).toBeGreaterThan(0);
    expect(j.reasons[0]).toHaveProperty("fix");
    expect(await listRoomMessages(db(), "room")).toEqual([]);
  });

  it("a shared key the owner let speak for its chat is that chat's head, and nobody for a chat with no head (migration 0085)", async () => {
    const { token } = await createHqKey(db(), admin, "Cloud environment");
    await db().execute(sql`update hq_keys set speaks_for_chat = true where name = 'Cloud environment'`);
    await saveChat(db(), admin, { id: MAPPED, role: "designer", title: "Design", isPrimary: true });
    // No chat named, or one nobody mapped: still nobody.
    expect((await post({ type: "say", text: GOOD }, token)).status).toBe(403);
    expect((await post({ type: "say", text: GOOD, sessionId: COO_CHAT }, token)).status).toBe(403);
    const ok = await post({ type: "say", text: GOOD, sessionId: MAPPED }, token);
    expect(ok.status).toBe(200);
    expect((await listRoomMessages(db(), "room")).map((m) => m.from)).toEqual(["designer"]);
  });

  it("a shared key never speaks, not even for a chat the owner mapped (rulebook step 5)", async () => {
    const { token } = await createHqKey(db(), admin, "Shared");
    const none = await post({ type: "say", text: GOOD }, token);
    expect(none.status).toBe(403);
    expect((await none.json()).error).toBe(ROOM.noSender);
    await saveChat(db(), admin, { id: MAPPED, role: "designer", title: "Design", isPrimary: true });
    await saveChat(db(), admin, { id: COO_CHAT, role: "assistant", title: "LF COO", isPrimary: true });
    expect((await post({ type: "say", text: GOOD, sessionId: MAPPED }, token)).status).toBe(403);
    expect((await post({ type: "say", text: GOOD, sessionId: COO_CHAT }, token)).status).toBe(403);
    expect(await listRoomMessages(db(), "room")).toEqual([]);
  });

  it("only the COO's own key sees held messages and says them simpler", async () => {
    const mk = (await createHqKey(db(), admin, "Marketing chat", "marketing")).token;
    const ck = (await createHqKey(db(), admin, "COO", "assistant")).token;
    const held = (await (await post({ type: "say", text: REPORT }, mk)).json()).id as string;
    // Not in another head's inbox.
    expect(await (await inbox(mk)).json()).not.toHaveProperty("held");
    const ci = await (await inbox(ck)).json();
    expect(ci.held.map((h: { id: string }) => h.id)).toEqual([held]);
    expect(ci.held[0]).toMatchObject({ from: "marketing", chat: "room" });
    expect(ci.heldNote).toBe(ROOM.saySimpler);
    // A head can't rewrite or let it out.
    expect((await post({ type: "say", rewrite: held, text: "Sync's fixed. Nothing for you." }, mk)).status).toBe(403);
    expect((await post({ type: "room", action: "release", id: held }, mk)).status).toBe(403);
    // The COO can.
    const rw = await post({ type: "say", rewrite: held, text: "Sync's fixed. Nothing for you." }, ck);
    expect(rw.status).toBe(200);
    expect(await rw.json()).toMatchObject({ ok: true, held: false, note: ROOM.rewritten });
    expect((await listRoomMessages(db(), "room")).map((m) => [m.from, m.body])).toEqual([["marketing", "Sync's fixed. Nothing for you."]]);
    // And take one out again, then back.
    expect(await (await post({ type: "room", action: "hold", id: held, reason: "Wrong day" }, ck)).json()).toMatchObject({ held: true, note: ROOM.heldByHand });
    expect(await (await post({ type: "room", action: "release", id: held }, ck)).json()).toMatchObject({ held: false, note: ROOM.released });
    expect((await post({ type: "room", action: "nuke", id: held }, ck)).status).toBe(400);
  });

  it("the API can never write a message as the owner", async () => {
    const ck = (await createHqKey(db(), admin, "COO", "assistant")).token;
    await post({ type: "say", text: GOOD }, ck);
    await post({ type: "say", text: GOOD, chat: "assistant" }, ck);
    expect((await db().select().from(hqRoomMessages)).map((m) => m.fromRole)).toEqual(["assistant", "assistant"]);
  });
});
