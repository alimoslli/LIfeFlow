import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db/client";
import { hqActivity, hqApprovals, hqBriefs, hqChats, hqMissions, hqRoomMessages } from "@/server/db/schema";
import { checkinLine, hqHome, roomFeed, roomSeenSince, roomUnread } from "@/server/services/hq-room-feed";
import { holdRoomMessage, postAgentMessage, postOwnerMessage } from "@/server/services/hq-room";
import { sql } from "drizzle-orm";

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
  await d.delete(hqBriefs);
});

async function card(title: string, opts: { role?: string; status?: string; why?: string | null; at?: Date; superseded?: boolean } = {}) {
  const r = await db().execute(sql`
    insert into hq_approvals (role, kind, title, summary, source, status, why, changes, on_yes, on_no, effort, risk, recommendation, previews, created_at, superseded_at, decided_at)
    values (${opts.role ?? "marketing"}, 'publish', ${title}, 'x', 'agent', ${opts.status ?? "pending"}, ${opts.why === undefined ? "People asked for it." : opts.why},
      '["Post it"]'::jsonb, 'It goes out.', 'It waits.', 'small', 'Low.', 'Yes.', '[]'::jsonb, ${(opts.at ?? new Date()).toISOString()}::timestamptz,
      ${opts.superseded ? new Date().toISOString() : null}::timestamptz, ${opts.status && opts.status !== "pending" ? new Date().toISOString() : null}::timestamptz)
    returning id`);
  return (r.rows[0] as { id: string }).id;
}

describe("Home", () => {
  it("is all clear with nothing waiting and no catch-up yet", async () => {
    expect(await hqHome(db())).toEqual({ needsYou: null, questions: [], needsCount: 0, catchUp: null });
  });
  it("shows the oldest card that needs him, counts them all, and skips one being rewritten", async () => {
    await card("Newer ask", { at: new Date(Date.now() - 60_000) });
    const oldest = await card("Study with me is ready. Can I post it Monday 7:30 PM?", { at: new Date(Date.now() - 3_600_000) });
    await card("Old request with no card", { why: null, at: new Date(Date.now() - 7_200_000) });
    await card("Already answered", { status: "approved", at: new Date(Date.now() - 9_000_000) });
    const h = await hqHome(db());
    expect(h.needsCount).toBe(2);
    expect(h.needsYou).toMatchObject({
      id: oldest,
      from: "marketing",
      ask: "Study with me is ready. Can I post it Monday 7:30 PM?",
      why: "People asked for it.",
    });
  });
  it("reads the COO's latest catch-up, scrubbed", async () => {
    await db()
      .insert(hqBriefs)
      .values({ body: "Old one.", createdAt: new Date(Date.now() - 60_000) });
    await db().insert(hqBriefs).values({ body: "The app's chat broke for 10 minutes, it's fixed. Mail me at a@b.co" });
    const h = await hqHome(db());
    expect(h.catchUp?.body).toMatch(/^The app's chat broke for 10 minutes, it's fixed\./);
    expect(h.catchUp?.body).not.toContain("a@b.co");
  });
});

describe("the meeting room feed", () => {
  it("weaves his words and the cards in time order, and shows neither a held message, plain agent chatter nor a check-in", async () => {
    const t0 = Date.now() - 3_600_000;
    await card("Can I post it Monday 7:30 PM?", { at: new Date(t0) });
    const a = await postAgentMessage(
      db(),
      { role: "developer", keyName: "k" },
      { text: "My fault, the app's chat broke for 10 minutes." },
      new Date(t0 + 60_000),
    );
    const held = await postAgentMessage(
      db(),
      { role: "developer", keyName: "k" },
      { text: "Status: sync retry fix in review; CI green." },
      new Date(t0 + 90_000),
    );
    expect(held.held).toBe(true);
    await postOwnerMessage(db(), owner, { text: "Thanks. Will it happen again?", replyTo: a.message.id }, new Date(t0 + 120_000));
    await db()
      .insert(hqChats)
      .values({
        id: "session_01FeedDesignChatAbcd",
        role: "designer",
        title: "LF V3",
        lastCheckinAt: new Date(t0 + 180_000),
        summary: "Drew the new Home. Nothing for you yet.",
      });
    await db()
      .insert(hqChats)
      .values({
        id: "session_01FeedQaChatAbcdefg",
        role: "qa",
        title: "QA",
        lastCheckinAt: new Date(t0 + 200_000),
        summary: "Status: 4/4 suites green; PR #12 merged",
      });
    const feed = await roomFeed(db());
    expect(feed.map((f) => f.type)).toEqual(["card", "message"]);
    expect(feed[0]).toMatchObject({ type: "card", from: "marketing", ask: "Can I post it Monday 7:30 PM?", status: "pending" });
    // The CTO's plain line is not shown, but his reply to it still quotes it.
    expect(feed[1]).toMatchObject({ from: "owner", quote: { from: "developer", body: "My fault, the app's chat broke for 10 minutes." } });
    // Check-ins are progress: none reaches the room (owner, 2026-12-01).
    expect(feed.some((f) => f.type === "checkin")).toBe(false);
    expect(feed.some((f) => f.from === "qa" || f.from === "designer")).toBe(false);
    expect(JSON.stringify(feed)).not.toContain("CI green");
    expect(JSON.stringify(feed)).not.toContain("session_");
  });
  it("leaves out cards older than the room's window and ones being rewritten, and doesn't show a posted card twice", async () => {
    await card("Too old", { at: new Date(Date.now() - 5 * 86_400_000) });
    await card("Rewritten", { superseded: true });
    const id = await card("Posted as a bubble");
    await db().insert(hqRoomMessages).values({ chat: "room", fromRole: "system", kind: "card", body: "The CMO asked about the video.", approvalId: id });
    const feed = await roomFeed(db());
    expect(feed).toHaveLength(1);
    expect(feed[0]).toMatchObject({ type: "message", from: "system" });
  });
  it("never quotes a held message", async () => {
    const h = await postAgentMessage(db(), { role: "developer", keyName: "k" }, { text: "Fixed the sync. Nothing for you." });
    await postOwnerMessage(db(), owner, { text: "Which one?", replyTo: h.message.id });
    // Taken out of the room after he answered it.
    await holdRoomMessage(db(), { kind: "owner", email: owner.email }, h.message.id, "Say which sync.");
    const feed = await roomFeed(db());
    expect(feed).toHaveLength(1);
    expect(feed[0]).toMatchObject({ from: "owner", quote: null });
  });
});

describe("the Room tab's dot", () => {
  it("counts only the team's messages out in the room since he looked", async () => {
    const since = new Date(Date.now() - 60_000);
    await postAgentMessage(db(), { role: "developer", keyName: "k" }, { text: "Old news." }, new Date(Date.now() - 120_000));
    await postAgentMessage(db(), { role: "developer", keyName: "k" }, { text: "Fixed now. Nothing for you.", level: "done" });
    await postAgentMessage(db(), { role: "developer", keyName: "k" }, { text: "Status: CI green; PR #4 merged." });
    await postOwnerMessage(db(), owner, { text: "Thanks!" });
    expect(await roomUnread(db(), since)).toBe(1);
  });
  it("reads the cookie, falling back to the last day for a missing, bad or future value", () => {
    const now = new Date("2026-11-29T22:00:00Z");
    const day = new Date(now.getTime() - 86_400_000);
    expect(roomSeenSince(String(now.getTime() - 5_000), now).getTime()).toBe(now.getTime() - 5_000);
    expect(roomSeenSince(undefined, now)).toEqual(day);
    expect(roomSeenSince("nope", now)).toEqual(day);
    expect(roomSeenSince(String(now.getTime() + 60_000), now)).toEqual(day);
  });
});

describe("check-in lines", () => {
  it("keep a person's line, drop a report and scrub links", () => {
    expect(checkinLine("Training's going well. Should be done around 6 AM.")).toBe("Training's going well. Should be done around 6 AM.");
    expect(checkinLine("Status: step 4180/10000, loss 1.84")).toBeNull();
    expect(checkinLine("")).toBeNull();
    expect(checkinLine(null)).toBeNull();
  });
});
