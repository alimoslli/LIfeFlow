import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { GET as inboxGET } from "@/app/api/hq/inbox/route";
import { POST as reportPOST } from "@/app/api/hq/report/route";
import { closeDb, getDb } from "@/server/db/client";
import { adminActions, hqActivity, hqFiles, hqHeadSettings, hqKeys, hqPauses, hqRoomMessages, rateLimitBuckets } from "@/server/db/schema";
import { PROTOCOL } from "@/server/hq/layer";
import { LAYER } from "@/server/hq/wording";
import { createHqKey } from "@/server/services/hq";
import { headTrusts, openQuestions, setTrust, trustOf } from "@/server/services/hq-layer";
import { listRoomMessages, postAgentMessage, postOwnerMessage, releaseRoomMessage } from "@/server/services/hq-room";
import { hqHome, privateFeed, roomFeed, roomUnread } from "@/server/services/hq-room-feed";
import { pause } from "@/server/services/hq-rules";
import { makeUser } from "../helpers";
import { makePreview } from "../hq-fixtures";

afterAll(closeDb);

const db = () => getDb();
const owner = { email: "owner@test.local" };
let admin: { id: string; email: string };
const dev = { role: "developer" as const, keyName: "dev" };
const cmo = { role: "marketing" as const, keyName: "cmo" };
const BRIEF = "Goal: fix the sync.\nContext: it retries too often.\nDone means: it stops.\nLimits: leave billing alone.\nOpen questions: none.";
const SAID = "Got it. You want the sync fixed. I'll check the retries first.";
const ASK = "Do you want the quick fix or the proper one?";
const REPORT = "Status: sync retry fix in review; CI green; awaiting reviewer sign-off.";

beforeEach(async () => {
  const d = db();
  await d.delete(hqRoomMessages);
  await d.delete(hqHeadSettings);
  await d.delete(adminActions).where(eq(adminActions.action, "hq.trust"));
  await d.delete(hqPauses);
  await d.delete(hqActivity);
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
const inbox = (key: string) => inboxGET(new Request("https://lifeflow.test/api/hq/inbox", { headers: { authorization: `Bearer ${key}` } }));
const keyFor = async (role: Parameters<typeof createHqKey>[3]) => (await createHqKey(db(), admin, `${role ?? "shared"} key`, role)).token;
const row = async (id: string) => (await db().select().from(hqRoomMessages).where(eq(hqRoomMessages.id, id)))[0];

describe("levels", () => {
  it("posts each level and keeps it on the record", async () => {
    const u = await postAgentMessage(db(), dev, { text: SAID, level: "understood", brief: BRIEF });
    const q = await postAgentMessage(db(), dev, { text: ASK, level: "question" });
    const h = await postAgentMessage(db(), dev, { text: "Heads up, I'm touching the retry timer. It was too long.", level: "heads_up" });
    // Three bubbles in a row is the most the voice check allows; he speaks, then the next ones.
    await postOwnerMessage(db(), owner, { text: "Go on." });
    const picture = await makePreview();
    const done = await postAgentMessage(db(), dev, { text: "Done. The sync stops retrying forever.", level: "done", pictureId: picture });
    const plain = await postAgentMessage(db(), dev, { text: "Just saying hi." });
    expect([u, q, h, done, plain].map((r) => r.held)).toEqual([false, false, false, false, false]);
    expect((await row(u.message.id)).level).toBe("understood");
    expect((await row(q.message.id)).level).toBe("question");
    expect((await row(h.message.id)).level).toBe("heads_up");
    expect(await row(done.message.id)).toMatchObject({ level: "done", pictureId: picture });
    expect((await row(plain.message.id)).level).toBeNull();
  });

  it("refuses a level it doesn't know, a brief on the wrong level and a picture that isn't there", async () => {
    await expect(postAgentMessage(db(), dev, { text: ASK, level: "urgent" })).rejects.toThrow(/level/);
    await expect(postAgentMessage(db(), dev, { text: ASK, level: "question", brief: BRIEF })).rejects.toThrow(LAYER.briefOnlyUnderstood);
    await expect(postAgentMessage(db(), dev, { text: ASK, brief: BRIEF })).rejects.toThrow(LAYER.briefOnlyUnderstood);
    await expect(postAgentMessage(db(), dev, { text: SAID, level: "done", pictureId: "00000000-0000-4000-8000-000000000001" })).rejects.toThrow(
      LAYER.pictureMissing,
    );
    await expect(postAgentMessage(db(), dev, { text: ASK, level: "question", pictureId: await makePreview() })).rejects.toThrow(LAYER.pictureOnlyDone);
    expect(await db().select().from(hqRoomMessages)).toHaveLength(0);
  });

  it("understood needs a brief; the brief is scrubbed and capped and skips the voice check, the short body does not", async () => {
    await expect(postAgentMessage(db(), dev, { text: SAID, level: "understood" })).rejects.toThrow(LAYER.briefNeeded);
    await expect(postAgentMessage(db(), dev, { text: SAID, level: "understood", brief: "   " })).rejects.toThrow(LAYER.briefNeeded);
    await expect(postAgentMessage(db(), dev, { text: SAID, level: "understood", brief: "x".repeat(4001) })).rejects.toThrow(/too long/);
    // A report-shaped brief (labels, semicolons, a link, a key) is fine behind "Sent as", and it keeps its lines.
    const report = `${REPORT}\nSee https://example.com/a?b=1 and lfq_abcdefghijklmnop\n- one\n- two`;
    const ok = await postAgentMessage(db(), dev, { text: SAID, level: "understood", brief: report });
    expect(ok.held).toBe(false);
    const saved = (await row(ok.message.id)).brief!;
    expect(saved).toContain("Status: sync retry fix");
    expect(saved).toContain("\n- one\n- two");
    expect(saved).not.toContain("https://example.com");
    expect(saved).not.toContain("lfq_abcdefghijklmnop");
    const full = await postAgentMessage(db(), dev, { text: SAID, level: "understood", brief: "a".repeat(4000) });
    expect((await row(full.message.id)).brief).toHaveLength(4000);
    // The short body still goes through the voice check: held for the COO, brief kept with it.
    const held = await postAgentMessage(db(), dev, { text: REPORT, level: "understood", brief: BRIEF });
    expect(held.held).toBe(true);
    expect(await listRoomMessages(db(), "room")).toHaveLength(2);
  });
});

describe("questions", () => {
  it("opens, counts in Needs you, and his reply answers it in the same step", async () => {
    const q = await postAgentMessage(db(), dev, { text: ASK, level: "question" });
    expect((await openQuestions(db())).map((x) => x.id)).toEqual([q.message.id]);
    const home = await hqHome(db());
    expect(home.needsCount).toBe(1);
    expect(home.questions).toMatchObject([{ id: q.message.id, from: "developer", body: ASK, chat: "room" }]);
    expect((await row(q.message.id)).answeredAt).toBeNull();
    const a = await postOwnerMessage(db(), owner, { text: "The proper one.", replyTo: q.message.id });
    const after = await row(q.message.id);
    expect(after.answeredAt).not.toBeNull();
    expect(after.answeredAt!.getTime()).toBe((await row(a.message.id)).createdAt.getTime());
    expect(await openQuestions(db())).toEqual([]);
    expect((await hqHome(db())).needsCount).toBe(0);
    // The feed says answered.
    const feed = await roomFeed(db());
    expect(feed.find((i) => i.id === q.message.id)).toMatchObject({ level: "question", answered: true });
  });

  it("the same head's later reply to it clears it; someone else's or his unrelated message does not", async () => {
    const q = await postAgentMessage(db(), dev, { text: ASK, level: "question" });
    await postAgentMessage(db(), cmo, { text: "I can wait on that one too.", replyTo: q.message.id });
    await postOwnerMessage(db(), owner, { text: "Hello team." });
    expect(await openQuestions(db())).toHaveLength(1);
    await postAgentMessage(db(), dev, { text: "Never mind, I found out myself.", level: "done", replyTo: q.message.id });
    expect(await openQuestions(db())).toEqual([]);
    expect((await row(q.message.id)).answeredAt).not.toBeNull();
  });

  it("a held question never counts, and counts once the COO lets it out", async () => {
    const q = await postAgentMessage(db(), dev, { text: REPORT, level: "question" });
    expect(q.held).toBe(true);
    expect(await openQuestions(db())).toEqual([]);
    expect((await hqHome(db())).needsCount).toBe(0);
    await releaseRoomMessage(db(), { kind: "owner", email: owner.email }, q.message.id);
    expect((await openQuestions(db())).map((x) => x.id)).toEqual([q.message.id]);
  });

  it("a question on a head's private line counts too, and answering there clears it", async () => {
    const q = await postAgentMessage(db(), dev, { chat: "developer", text: ASK, level: "question" });
    expect((await openQuestions(db()))[0]).toMatchObject({ id: q.message.id, chat: "developer" });
    await postOwnerMessage(db(), owner, { chat: "developer", text: "Quick one.", replyTo: q.message.id });
    expect(await openQuestions(db())).toEqual([]);
  });
});

describe("trust", () => {
  it("quiet hides a head's heads-ups from the room, not from its own sheet; questions and done stay", async () => {
    await postAgentMessage(db(), dev, { text: "Heads up, the retry timer was too long.", level: "heads_up" });
    await postAgentMessage(db(), dev, { chat: "developer", text: "Heads up, private one.", level: "heads_up" });
    await postAgentMessage(db(), dev, { text: ASK, level: "question" });
    await postAgentMessage(db(), dev, { text: "Done. It's fixed.", level: "done" });
    await postOwnerMessage(db(), owner, { text: "Thanks." });
    await postAgentMessage(db(), dev, { text: "Quick hello." });
    const bodies = async () => (await listRoomMessages(db(), "room")).map((m) => m.body);
    expect(await bodies()).toHaveLength(5);
    await setTrust(db(), admin, "developer", "quiet");
    expect(await trustOf(db(), "developer")).toBe("quiet");
    expect(await bodies()).toEqual([ASK, "Done. It's fixed.", "Thanks.", "Quick hello."]);
    // His view is narrower still: the plain "Quick hello." is saved but not shown to him.
    expect((await roomFeed(db())).filter((i) => i.type === "message")).toHaveLength(3);
    // Still saved, and still in the head's own sheet.
    expect((await db().select().from(hqRoomMessages).where(eq(hqRoomMessages.level, "heads_up"))).length).toBe(2);
    expect((await privateFeed(db(), "developer")).map((i) => (i.type === "message" ? i.level : null))).toEqual(["heads_up"]);
    // Another head's heads-up is unaffected, and so is the unread count's view of the room.
    await postAgentMessage(db(), cmo, { text: "Heads up, the video runs long.", level: "heads_up" });
    expect(await bodies()).toContain("Heads up, the video runs long.");
    expect(await roomUnread(db(), new Date(0))).toBe(3);
    // Back to everything: they all come back.
    await setTrust(db(), admin, "developer", "everything");
    expect(await bodies()).toHaveLength(6);
  });

  it("is saved with an admin_actions row, only for a real head and a real choice, and defaults to everything", async () => {
    expect(await headTrusts(db())).toEqual({});
    expect(await trustOf(db(), "qa")).toBe("everything");
    await expect(setTrust(db(), admin, "nobody", "quiet")).rejects.toThrow(/team/);
    await expect(setTrust(db(), admin, "qa", "silent")).rejects.toThrow(LAYER.pickTrust);
    await setTrust(db(), admin, "qa", "quiet");
    await setTrust(db(), admin, "qa", "quiet");
    const log = await db().select().from(adminActions).where(eq(adminActions.action, "hq.trust"));
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ actorEmail: admin.email, metadata: { role: "qa", from: "everything", to: "quiet" } });
  });
});

describe("the API and the inbox", () => {
  it("takes level, brief and pictureId from a head's key; the actor stays the key's", async () => {
    const k = await keyFor("developer");
    const r = await post({ type: "say", text: SAID, level: "understood", brief: BRIEF }, k);
    expect(r.status).toBe(200);
    const id = (await r.json()).id as string;
    expect(await row(id)).toMatchObject({ fromRole: "developer", level: "understood", brief: BRIEF });
    expect((await post({ type: "say", text: SAID, level: "understood" }, k)).status).toBe(400);
    expect((await post({ type: "say", text: SAID, level: "loud" }, k)).status).toBe(400);
    expect((await post({ type: "say", text: SAID, level: "question", from: "marketing" }, k)).status).toBe(400);
    const pic = await makePreview();
    expect((await post({ type: "say", text: "Done. It's live.", level: "done", pictureId: pic }, k)).status).toBe(200);
    expect((await db().select().from(hqFiles).where(eq(hqFiles.id, pic))).length).toBe(1);
  });

  it("refuses a shared key with 403 and a paused head with 423, at every level", async () => {
    const k = await keyFor("developer");
    const shared = await keyFor(null);
    expect((await post({ type: "say", text: ASK, level: "question" }, shared)).status).toBe(403);
    await pause(db(), { kind: "owner", ...owner }, { scope: "agent", role: "developer" }, "Held by the owner");
    for (const body of [{ level: "question" }, { level: "heads_up" }, { level: "understood", brief: BRIEF }, { level: "done" }]) {
      expect((await post({ type: "say", text: ASK, ...body }, k)).status).toBe(423);
    }
    expect(await db().select().from(hqRoomMessages)).toHaveLength(0);
    expect(await db().select().from(hqRoomMessages)).toHaveLength(0);
  });

  it("hands the protocol and the trust setting only to the head's own key, with his messages", async () => {
    await postOwnerMessage(db(), owner, { text: "Fix the sync please." });
    await setTrust(db(), admin, "developer", "quiet");
    const dk = await keyFor("developer");
    const mine = await (await inbox(dk)).json();
    expect(mine.messages).toHaveLength(1);
    expect(mine.protocol).toBe(PROTOCOL);
    expect(mine.trust).toBe("quiet");
    // Another head has its own setting (the default), never this head's.
    const ck = await keyFor("marketing");
    expect((await (await inbox(ck)).json()).trust).toBe("everything");
    // A shared key gets neither, even if the request names a head.
    const sk = await keyFor(null);
    const shared = await (
      await inboxGET(new Request("https://lifeflow.test/api/hq/inbox?role=developer", { headers: { authorization: `Bearer ${sk}` } }))
    ).json();
    expect(shared.protocol).toBeNull();
    expect(shared.trust).toBeNull();
    // No owner message waiting: no protocol to repeat.
    await db().delete(hqRoomMessages);
    expect((await (await inbox(dk)).json()).protocol).toBeNull();
  });

  it("his reply to a question reaches that head's inbox with the question quoted", async () => {
    const dk = await keyFor("developer");
    const q = await postAgentMessage(db(), dev, { text: ASK, level: "question" });
    await postOwnerMessage(db(), owner, { text: "The proper one.", replyTo: q.message.id, to: ["developer"] });
    const j = await (await inbox(dk)).json();
    expect(j.messages[0]).toMatchObject({ body: "The proper one.", replyTo: { id: q.message.id, from: "developer", body: ASK } });
  });
});

it("the migration's columns and table exist and old rows read as before", async () => {
  const cols = await db().execute(
    sql`select column_name from information_schema.columns where table_name = 'hq_room_messages' and column_name in ('level','brief','answered_at','picture_id')`,
  );
  expect(cols.rows).toHaveLength(4);
  const plain = await postAgentMessage(db(), dev, { text: "Just saying hi." });
  expect(plain.message).toMatchObject({ level: null, brief: null, answeredAt: null, pictureId: null });
});
