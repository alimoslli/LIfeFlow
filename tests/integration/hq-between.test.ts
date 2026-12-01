import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { GET as inboxGET } from "@/app/api/hq/inbox/route";
import { POST as reportPOST } from "@/app/api/hq/report/route";
import { closeDb, getDb } from "@/server/db/client";
import { hqActivity, hqChats, hqHeadSettings, hqKeys, hqMissions, hqRoomMessages, rateLimitBuckets } from "@/server/db/schema";
import { repliesToHim } from "@/server/hq/home";
import { createHqKey } from "@/server/services/hq";
import { hqDepartments } from "@/server/services/hq-departments";
import { listRoomMessages, postOwnerMessage } from "@/server/services/hq-room";
import { hqHome, roomFeed, roomUnread } from "@/server/services/hq-room-feed";
import { makeUser } from "../helpers";

afterAll(closeDb);
const db = () => getDb();
let admin: { id: string; email: string };

beforeEach(async () => {
  const d = db();
  await d.delete(hqRoomMessages);
  await d.delete(hqHeadSettings);
  await d.delete(hqActivity);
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
const keyFor = async (role: Parameters<typeof createHqKey>[3]) => (await createHqKey(db(), admin, `${role ?? "shared"} key`, role)).token;
const say = (key: string, o: Record<string, unknown>) => post({ type: "say", ...o }, key);

describe("posting between heads through /api/hq/report", () => {
  it("accepts each of the four levels with who it is for", async () => {
    const cto = await keyFor("developer");
    const design = await keyFor("designer");
    const qa = await keyFor("qa");
    const a = await say(cto, { text: "The waitlist page is live. You can film it now.", level: "hand_off", to: "marketing" });
    const b = await say(design, { text: "Design is waiting on Engineering for the Face ID screen.", level: "blocked", to: "developer" });
    const c = await say(qa, { text: "I'd ship it Monday. Engineering would wait for one more check.", level: "disagreement", to: "developer" });
    const w = await say(cto, { text: "First run is live. QA checked it on a phone.", level: "win" });
    for (const r of [a, b, c, w]) {
      expect(r.status).toBe(200);
      expect((await r.json()).held).toBe(false);
    }
    const rows = await db().select().from(hqRoomMessages);
    const by = (l: string) => rows.find((r) => r.level === l)!;
    expect(by("hand_off")).toMatchObject({ fromRole: "developer", recipients: ["marketing"] });
    expect(by("blocked")).toMatchObject({ fromRole: "designer", recipients: ["developer"] });
    expect(by("disagreement").recipients).toEqual(["developer"]);
    expect(by("win").recipients).toBeNull();
  });

  it("refuses a hand-off with no head, a head on a plain level, a bad head, itself, and a private line", async () => {
    const cto = await keyFor("developer");
    const bad = async (o: Record<string, unknown>) => (await say(cto, { text: "The waitlist page is live. You can film it now.", ...o })).status;
    expect(await bad({ level: "hand_off" })).toBe(400);
    expect(await bad({ level: "blocked" })).toBe(400);
    expect(await bad({ level: "done", to: "marketing" })).toBe(400);
    expect(await bad({ to: "marketing" })).toBe(400);
    expect(await bad({ level: "hand_off", to: "nobody" })).toBe(400);
    expect(await bad({ level: "hand_off", to: "developer" })).toBe(400);
    expect(await bad({ level: "hand_off", to: "marketing", chat: "developer" })).toBe(400);
    expect(await db().select().from(hqRoomMessages)).toHaveLength(0);
  });
});

describe("what he sees in the room", () => {
  it("shows his words, replies to him, levelled messages and between-head messages, and hides plain agent chatter", async () => {
    const cto = await keyFor("developer");
    const mk = await keyFor("marketing");
    await say(cto, { text: "Moving on to the next thing now." });
    await say(mk, { text: "Thanks, I am reading it." });
    const mine = (await postOwnerMessage(db(), { email: admin.email }, { text: "How is the page going?" })).message;
    await say(cto, { text: "Nearly there.", replyTo: mine.id });
    await say(cto, { text: "The waitlist page is live. You can film it now.", level: "hand_off", to: "marketing" });
    await say(mk, { text: "Marketing is waiting on Engineering for the invite link.", level: "blocked", to: "developer" });
    const feed = await roomFeed(db());
    const bodies = feed.filter((f) => f.type === "message").map((f) => (f as { body: string }).body);
    expect(bodies).toEqual([
      "How is the page going?",
      "Nearly there.",
      "The waitlist page is live. You can film it now.",
      "Marketing is waiting on Engineering for the invite link.",
    ]);
    const hand = feed.find((f) => f.type === "message" && f.level === "hand_off");
    expect(hand).toMatchObject({ from: "developer", toHead: "marketing" });
    // The messages stay on record and in the agents' own reads; only his view is narrower.
    expect(await db().select().from(hqRoomMessages)).toHaveLength(6);
    expect(await listRoomMessages(db(), "room")).toHaveLength(6);
    expect(await listRoomMessages(db(), "room", { ownerView: true })).toHaveLength(4);
  });

  it("counts only what is shown as new, and a hand-off is never a reply to him", async () => {
    const cto = await keyFor("developer");
    await say(cto, { text: "Moving on to the next thing now." });
    await say(cto, { text: "The waitlist page is live. You can film it now.", level: "hand_off", to: "marketing" });
    await say(cto, { text: "Done. The sign-in page is ready for your look.", level: "done" });
    expect(await roomUnread(db(), new Date(0))).toBe(2);
    const feed = await roomFeed(db());
    expect(repliesToHim(feed).map((m) => m.level)).toEqual(["done"]);
  });

  it("counts a disagreement in Needs you only when it asks him (a question)", async () => {
    const qa = await keyFor("qa");
    await say(qa, { text: "I'd ship it Monday. Engineering would wait for one more check.", level: "disagreement", to: "developer" });
    expect((await hqHome(db())).needsCount).toBe(0);
    await say(qa, { text: "Do you want it Monday or after one more check?", level: "question" });
    expect((await hqHome(db())).needsCount).toBe(1);
  });

  it("keeps a quiet head's win, which changes something for another head, and holds back its heads-up", async () => {
    await db().insert(hqHeadSettings).values({ role: "developer", trust: "quiet" });
    const cto = await keyFor("developer");
    await say(cto, { text: "Heads up, I'm touching the retry timer. It was too long.", level: "heads_up" });
    await say(cto, { text: "First run is live. QA checked it on a phone.", level: "win" });
    const bodies = (await roomFeed(db())).map((f) => (f as { body: string }).body);
    expect(bodies).toEqual(["First run is live. QA checked it on a phone."]);
  });
});

describe("the department cards read real records", () => {
  it("builds Done, Now and Next from missions, its done message and its live chat", async () => {
    const now = new Date();
    const ago = (min: number) => new Date(now.getTime() - min * 60_000);
    await db()
      .insert(hqMissions)
      .values([
        { role: "developer", title: "Waitlist page is live", status: "done", source: "agent", doneAt: ago(30) },
        { role: "developer", title: "Face ID screen", status: "todo", source: "agent", priority: "high" },
        { role: "marketing", title: "Film the waitlist page", status: "doing", source: "agent" },
        { role: "designer", title: "Dropped idea", status: "dropped", source: "agent" },
      ]);
    await db().insert(hqChats).values({
      id: "session_01DeptCardsCtoChat00000",
      role: "developer",
      title: "LF Main",
      isPrimary: true,
      status: "working",
      liveState: "busy",
      liveLine: "Moving HQ to its own address",
      liveAt: now,
    });
    const cmo = await keyFor("marketing");
    await say(cmo, { text: "Done. The first video is cut and ready for your look.", level: "done" });
    const cards = await hqDepartments(db(), now);
    expect(cards.map((c) => c.role)).toEqual(["developer", "marketing"]);
    expect(cards[0]).toMatchObject({
      done: { text: "Waitlist page is live" },
      now: { text: "Moving HQ to its own address", live: true },
      next: { text: "Face ID screen" },
    });
    expect(cards[1]).toMatchObject({
      done: { text: "Done. The first video is cut and ready for your look." },
      now: { text: "Film the waitlist page" },
      next: null,
    });
  });

  it("is empty with no records", async () => {
    expect(await hqDepartments(db())).toEqual([]);
  });
});

describe("a hand-off or blocker reaches the head it is for", () => {
  const inbox = async (key: string) =>
    (await (await inboxGET(new Request("https://lifeflow.test/api/hq/inbox", { headers: { authorization: `Bearer ${key}` } }))).json()) as {
      fromHeads: { from: string; level: string; body: string }[];
    };
  it("shows it once in that head's inbox, never in another's, and never a win or disagreement", async () => {
    const cto = await keyFor("developer");
    const mk = await keyFor("marketing");
    const design = await keyFor("designer");
    await say(cto, { text: "The waitlist page is live. You can film it now.", level: "hand_off", to: "marketing" });
    await say(design, { text: "Design is waiting on Engineering for the Face ID screen.", level: "blocked", to: "developer" });
    await say(design, { text: "I'd ship it Monday. Engineering would wait.", level: "disagreement", to: "marketing" });
    const first = await inbox(mk);
    expect(first.fromHeads).toEqual([
      expect.objectContaining({ from: "developer", level: "hand_off", body: "The waitlist page is live. You can film it now." }),
    ]);
    expect((await inbox(mk)).fromHeads).toEqual([]);
    expect((await inbox(cto)).fromHeads).toEqual([expect.objectContaining({ from: "designer", level: "blocked" })]);
    expect((await inbox(design)).fromHeads).toEqual([]);
  });
});
