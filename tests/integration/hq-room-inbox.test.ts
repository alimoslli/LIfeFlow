import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { GET as inboxGET } from "@/app/api/hq/inbox/route";
import { POST as reportPOST } from "@/app/api/hq/report/route";
import { closeDb, getDb } from "@/server/db/client";
import { hqActivity, hqApprovals, hqChats, hqKeys, hqMissions, hqRoomMessages, rateLimitBuckets } from "@/server/db/schema";
import { ROOM } from "@/server/hq/wording";
import { createHqKey, saveChat } from "@/server/services/hq";
import { HELD_ANSWER_MS, INBOX_WINDOW_MS, ownerMessagesFor, postAgentMessage, postOwnerMessage } from "@/server/services/hq-room";
import { privateFeed, roomFeed, type FeedMessage } from "@/server/services/hq-room-feed";
import { makeUser } from "../helpers";

/*
 * Track 1 step 3: the owner's typed or dictated words reach the team. They are saved as his message, carried by the
 * agents' inbox (the room to every head, a private line only to its own head), stamped "Seen" when first carried, and
 * answered through `say --reply`, which goes through the same voice check as any message.
 */

afterAll(closeDb);

const db = () => getDb();
const owner = { email: "owner@test.local" };
const MAPPED = "session_01InboxDesignChatAbcdef";
let admin: { id: string; email: string };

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

const post = (body: unknown, key: string) =>
  reportPOST(
    new Request("https://lifeflow.test/api/hq/report", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    }),
  );
const inbox = async (key: string, query = "") => {
  const r = await inboxGET(new Request(`https://lifeflow.test/api/hq/inbox${query}`, { headers: { authorization: `Bearer ${key}` } }));
  expect(r.status).toBe(200);
  return (await r.json()) as {
    messages: { id: string; type: string; chat: string; body: string; replyTo: { from: string; body: string } | null; answerWith: string }[];
  };
};
const mine = (items: Awaited<ReturnType<typeof roomFeed>>) => items.filter((i): i is FeedMessage => i.type === "message" && i.from === "owner");

describe("the owner's words reach the team", () => {
  it("a room message shows in the room feed and in every head's inbox; a private one only in that head's", async () => {
    const cto = (await createHqKey(db(), admin, "CTO", "developer")).token;
    const cmo = (await createHqKey(db(), admin, "CMO", "marketing")).token;
    const coo = (await createHqKey(db(), admin, "COO", "assistant")).token;
    const room = (await postOwnerMessage(db(), owner, { text: "Morning all. Anything stuck?" })).message;
    const dm = (await postOwnerMessage(db(), owner, { chat: "developer", text: "What broke earlier?" })).message;

    // The feeds: the room shows only the room's words; the private line only its own.
    expect(mine(await roomFeed(db())).map((m) => m.body)).toEqual(["Morning all. Anything stuck?"]);
    expect((await privateFeed(db(), "developer")).map((m) => (m as FeedMessage).body)).toEqual(["What broke earlier?"]);
    expect(await privateFeed(db(), "marketing")).toEqual([]);

    const ctoBox = await inbox(cto);
    expect(ctoBox.messages.map((m) => [m.id, m.type, m.chat])).toEqual([
      [room.id, "room", "room"],
      [dm.id, "private", "developer"],
    ]);
    expect(ctoBox.messages[1].answerWith).toBe(`say --chat developer --reply ${dm.id} "..."`);
    expect(ctoBox.messages[0].answerWith).toBe(`say --reply ${room.id} "..."`);
    // Another head, and even the COO, never sees the CTO's private line.
    expect((await inbox(cmo)).messages.map((m) => m.id)).toEqual([room.id]);
    expect((await inbox(coo)).messages.map((m) => m.id)).toEqual([room.id]);
    // `role` in the query never opens another head's line.
    expect((await inbox(cmo, "?role=developer")).messages.map((m) => m.id)).toEqual([room.id]);
  });

  it("a shared key reads the room only, even naming a mapped head's chat", async () => {
    const shared = (await createHqKey(db(), admin, "Shared")).token;
    const dm = (await postOwnerMessage(db(), owner, { chat: "designer", text: "Love the new sky." })).message;
    const room = (await postOwnerMessage(db(), owner, { text: "Thanks all." })).message;
    expect((await inbox(shared)).messages.map((m) => m.id)).toEqual([room.id]);
    await saveChat(db(), admin, { id: MAPPED, role: "designer", title: "Design", isPrimary: true });
    // The session is the client's own word, so it never opens a head's private line.
    expect((await inbox(shared, `?session=${MAPPED}`)).messages.map((m) => m.id)).toEqual([room.id]);
    const designer = (await createHqKey(db(), admin, "Design", "designer")).token;
    expect((await inbox(designer)).messages.map((m) => m.id)).toEqual([dm.id, room.id]);
    const bad = await inboxGET(new Request("https://lifeflow.test/api/hq/inbox?session=nope", { headers: { authorization: `Bearer ${shared}` } }));
    expect(bad.status).toBe(400);
  });

  it("a shared key the owner let speak for its chat reads that head's private line and gets the layer's instructions", async () => {
    const shared = (await createHqKey(db(), admin, "Cloud environment")).token;
    await db().execute(sql`update hq_keys set speaks_for_chat = true where name = 'Cloud environment'`);
    await saveChat(db(), admin, { id: MAPPED, role: "designer", title: "Design", isPrimary: true });
    const dm = (await postOwnerMessage(db(), owner, { chat: "designer", text: "Love the new sky." })).message;
    const room = (await postOwnerMessage(db(), owner, { text: "Thanks all." })).message;
    // With no chat named it is nobody: the room only, and no instructions.
    const plain = await inbox(shared);
    expect(plain.messages.map((m) => m.id)).toEqual([room.id]);
    const mine = (await (
      await inboxGET(new Request(`https://lifeflow.test/api/hq/inbox?session=${MAPPED}`, { headers: { authorization: `Bearer ${shared}` } }))
    ).json()) as { messages: { id: string }[]; protocol: string | null; trust: string | null };
    expect(mine.messages.map((m) => m.id)).toEqual([dm.id, room.id]);
    expect(mine.protocol).toContain("understood");
    expect(mine.trust).toBe("everything");
  });

  it("his bubble says sent, then seen when an inbox first carries it, then answered when a reply is out", async () => {
    const cto = (await createHqKey(db(), admin, "CTO", "developer")).token;
    const m = (await postOwnerMessage(db(), owner, { text: "Will it happen again?" })).message;
    expect(mine(await roomFeed(db()))[0].receipt).toBe("sent");
    await inbox(cto);
    const first = (await db().select().from(hqRoomMessages).where(eq(hqRoomMessages.id, m.id)))[0].pickedUpAt;
    expect(first).toBeInstanceOf(Date);
    expect(mine(await roomFeed(db()))[0].receipt).toBe("seen");
    // Stamped once: a second read keeps the first time.
    await inbox(cto);
    expect((await db().select().from(hqRoomMessages).where(eq(hqRoomMessages.id, m.id)))[0].pickedUpAt).toEqual(first);

    const r = await post({ type: "say", text: "Shouldn't. A new check catches it first.", replyTo: m.id }, cto);
    expect(await r.json()).toMatchObject({ ok: true, held: false });
    expect(mine(await roomFeed(db()))[0].receipt).toBe("answered");
    // Answered: it leaves every inbox.
    expect((await inbox(cto)).messages).toEqual([]);
    // The team's own words never carry a receipt.
    expect((await roomFeed(db())).filter((i) => i.type === "message" && i.from !== "owner").every((i) => (i as FeedMessage).receipt === null)).toBe(true);
  });

  it("an answer goes through the voice check: a report-like one is held, never shown, and his message stays 'seen'", async () => {
    const cto = (await createHqKey(db(), admin, "CTO", "developer")).token;
    const m = (await postOwnerMessage(db(), owner, { chat: "developer", text: "What broke earlier?" })).message;
    await inbox(cto);
    const r = await post({ type: "say", chat: "developer", replyTo: m.id, text: "Status: PR #41 merged; CI green; see src/app/x.ts." }, cto);
    expect(await r.json()).toMatchObject({ ok: true, held: true, note: ROOM.heldForCoo });
    const feed = await privateFeed(db(), "developer");
    expect(feed.map((i) => (i as FeedMessage).body)).toEqual(["What broke earlier?"]);
    expect((feed[0] as FeedMessage).receipt).toBe("seen");
    // A held answer still counts as answered for the inbox: the COO says it simpler, so the head doesn't answer twice.
    expect((await inbox(cto)).messages).toEqual([]);
    // Never released within a day: it comes back so someone answers it.
    expect((await ownerMessagesFor(db(), "developer", new Date(Date.now() + HELD_ANSWER_MS + 60_000))).map((x) => x.id)).toEqual([m.id]);
  });

  it("a head answers in its own line or the room, never another head's", async () => {
    const cmo = (await createHqKey(db(), admin, "CMO", "marketing")).token;
    const dm = (await postOwnerMessage(db(), owner, { chat: "developer", text: "What broke earlier?" })).message;
    expect((await post({ type: "say", chat: "developer", replyTo: dm.id, text: "Not mine, sorry." }, cmo)).status).toBe(403);
    // A reply must be in the same chat as what it answers.
    expect((await post({ type: "say", replyTo: dm.id, text: "Not mine, sorry." }, cmo)).status).toBe(400);
  });

  it("quotes the team's message he answered, and never a held one", async () => {
    const coo = (await createHqKey(db(), admin, "COO", "assistant")).token;
    const said = (await postAgentMessage(db(), { role: "marketing", keyName: "k" }, { text: "Video's ready. Want me to post it?" })).message;
    const m = (await postOwnerMessage(db(), owner, { text: "Yes, post it Monday.", replyTo: said.id })).message;
    const box = await inbox(coo);
    expect(box.messages).toEqual([
      expect.objectContaining({ id: m.id, replyTo: { id: said.id, from: "marketing", body: "Video's ready. Want me to post it?" } }),
    ]);
  });

  it("only the last week waits, oldest first", async () => {
    const cto = (await createHqKey(db(), admin, "CTO", "developer")).token;
    const now = new Date();
    await postOwnerMessage(db(), owner, { text: "Old one." }, new Date(now.getTime() - INBOX_WINDOW_MS - 60_000));
    const a = (await postOwnerMessage(db(), owner, { text: "First." }, new Date(now.getTime() - 60_000))).message;
    const b = (await postOwnerMessage(db(), owner, { text: "Second." }, now)).message;
    expect((await inbox(cto)).messages.map((x) => x.id)).toEqual([a.id, b.id]);
    expect((await ownerMessagesFor(db(), null)).map((x) => x.id)).toEqual([a.id, b.id]);
  });
});
