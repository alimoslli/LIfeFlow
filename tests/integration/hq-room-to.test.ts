import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { GET as inboxGET } from "@/app/api/hq/inbox/route";
import { closeDb, getDb } from "@/server/db/client";
import { HQ_ROLES, hqActivity, hqApprovals, hqChats, hqKeys, hqMissions, hqRoomMessages, rateLimitBuckets } from "@/server/db/schema";
import { HqError } from "@/server/hq/validate";
import { ownerMessagesFor, postOwnerMessage, recipientsOf } from "@/server/services/hq-room";
import { roomFeed, type FeedMessage } from "@/server/services/hq-room-feed";

/*
 * Track 1 step 4 (ONE-SCREEN.md): the To: row. A room message for picked heads is stored with them and reaches only
 * their inboxes, plus the COO's for the record. A head he didn't pick never sees it, by key or by query.
 */

afterAll(closeDb);

const db = () => getDb();
const owner = { email: "owner@test.local" };

beforeEach(async () => {
  const d = db();
  await d.delete(hqRoomMessages);
  await d.delete(hqActivity);
  await d.delete(hqApprovals);
  await d.delete(hqMissions);
  await d.delete(hqChats);
  await d.delete(hqKeys);
  await d.delete(rateLimitBuckets);
});

/** A key tied to one head, straight into the table (HQ settings allows five active at once; this needs nine). */
async function keyFor(role: string | null) {
  const token = `lfq_${randomBytes(24).toString("base64url")}`;
  await db()
    .insert(hqKeys)
    .values({
      name: `${role ?? "shared"} chat`,
      role: role as never,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      createdByEmail: owner.email,
    });
  return token;
}

const inbox = async (key: string, query = "") => {
  const r = await inboxGET(new Request(`https://lifeflow.test/api/hq/inbox${query}`, { headers: { authorization: `Bearer ${key}` } }));
  expect(r.status).toBe(200);
  return ((await r.json()) as { messages: { id: string; body: string }[] }).messages.map((m) => m.body);
};

describe("the To: row", () => {
  it("stores the picked heads once each, and nobody or everybody picked as everyone", () => {
    expect(recipientsOf(["marketing", "developer", "developer"])).toEqual(["developer", "marketing"]);
    expect(recipientsOf([])).toBeNull();
    expect(recipientsOf(null)).toBeNull();
    expect(recipientsOf([...HQ_ROLES])).toBeNull();
    expect(recipientsOf(["boss"])).toBeNull();
  });

  it("a message to two heads lands only in their inboxes and the COO's; a head not picked never sees it", async () => {
    const keys: Record<string, string> = {};
    for (const r of HQ_ROLES) keys[r] = await keyFor(r);
    const shared = await keyFor(null);
    await postOwnerMessage(db(), owner, { text: "CTO and CMO: the launch video first.", to: ["developer", "marketing"] });
    await postOwnerMessage(db(), owner, { text: "Morning, everyone." });

    for (const role of HQ_ROLES) {
      const box = await inbox(keys[role]);
      const forThem = role === "developer" || role === "marketing" || role === "assistant";
      expect(box.includes("CTO and CMO: the launch video first."), role).toBe(forThem);
      expect(box, role).toContain("Morning, everyone.");
      // Naming a picked head in the query never opens it either.
      if (!forThem) expect(await inbox(keys[role], "?role=developer"), role).not.toContain("CTO and CMO: the launch video first.");
    }
    // A shared key (no head) gets only what is for everyone.
    expect(await inbox(shared)).toEqual(["Morning, everyone."]);
    expect((await ownerMessagesFor(db(), "qa")).map((m) => m.body)).toEqual(["Morning, everyone."]);

    // Stored on the message, and his bubble knows who it went to.
    const mine = (await roomFeed(db())).filter((i): i is FeedMessage => i.type === "message" && i.from === "owner");
    expect(mine.map((m) => [m.body, m.to])).toEqual([
      ["CTO and CMO: the launch video first.", ["developer", "marketing"]],
      ["Morning, everyone.", null],
    ]);
  });

  it("is for the room only, and refuses anyone who isn't on the team", async () => {
    await expect(postOwnerMessage(db(), owner, { chat: "developer", text: "Just you.", to: ["marketing"] })).rejects.toThrow(HqError);
    await expect(postOwnerMessage(db(), owner, { text: "Hi.", to: ["boss"] })).rejects.toThrow(HqError);
    expect(await db().select().from(hqRoomMessages)).toEqual([]);
  });
});
