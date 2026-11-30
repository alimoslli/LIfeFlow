import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as inboxGET } from "@/app/api/hq/inbox/route";
import { endRuleAction, makeRuleAction } from "@/app/hq/actions";
import { closeDb, getDb } from "@/server/db/client";
import { adminActions, hqActivity, hqChats, hqKeys, hqMissions, hqOwnerRules, hqRoomMessages, rateLimitBuckets } from "@/server/db/schema";
import { OWNER_RULES } from "@/server/hq/wording";
import { createHqKey, createMission, saveChat } from "@/server/services/hq";
import { deskView } from "@/server/services/hq-desk";
import { activeRules, endRule, makeRuleFromMessage, rulesFor } from "@/server/services/hq-owner-rules";
import { postAgentMessage, postOwnerMessage } from "@/server/services/hq-room";
import { privateFeed, roomFeed } from "@/server/services/hq-room-feed";
import { makeUser } from "../helpers";

// "Say it once, it's a rule" (Track 1 step 8): saved and ended only by the owner, in his words from HQ's own record,
// returned to the right heads only with every inbox read, and gone once removed.

const h = vi.hoisted(() => ({ admin: false, adminId: "", redirects: [] as string[] }));
vi.mock("@/server/auth/require-admin", () => ({
  requireAdmin: async () => {
    if (!h.admin) throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
    return { id: h.adminId, email: "owner@test.local" };
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    h.redirects.push(to);
    throw new Error("NEXT_REDIRECT");
  },
}));

afterAll(closeDb);

const db = () => getDb();
let admin: { id: string; email: string };
const MAPPED = "session_01RulesMappedChatAbcdef";

beforeEach(async () => {
  const d = db();
  await d.delete(hqOwnerRules);
  await d.delete(hqRoomMessages);
  await d.delete(hqActivity);
  await d.delete(hqMissions);
  await d.delete(hqChats);
  await d.delete(hqKeys);
  await d.delete(adminActions);
  await d.delete(rateLimitBuckets);
  h.admin = false;
  h.redirects = [];
  const { user } = await makeUser("HQ Owner");
  admin = { id: user.id, email: user.email };
  h.adminId = user.id;
});

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const say = async (text: string, chat = "room") => (await postOwnerMessage(db(), admin, { chat, text })).message;
const inbox = async (key: string, q = "") =>
  (await (await inboxGET(new Request(`https://lifeflow.test/api/hq/inbox${q}`, { headers: { authorization: `Bearer ${key}` } }))).json()) as {
    rules: { id: string; text: string; for: string }[];
    messages?: unknown[];
    missions?: unknown[];
  };
const keyFor = async (role: Parameters<typeof createHqKey>[3]) => (await createHqKey(db(), admin, `${role ?? "shared"} key`, role)).token;
const mineIn = async (role?: "developer") =>
  (role ? await privateFeed(db(), role) : await roomFeed(db())).filter((i) => i.type === "message" && i.from === "owner");

describe("the offer on his bubble", () => {
  it("shows only for his own correction-like messages", async () => {
    await say("Thanks. Will it happen again?");
    await say("Never post before 9 AM.");
    await postAgentMessage(db(), { role: "developer", keyName: "cto", sessionId: null }, { text: "Never again, I promise." });
    const feed = await roomFeed(db());
    const rules = Object.fromEntries(feed.filter((i) => i.type === "message").map((i) => [i.body, i.type === "message" ? i.rule : null]));
    expect(rules).toEqual({ "Thanks. Will it happen again?": null, "Never post before 9 AM.": "offer", "Never again, I promise.": null });
  });

  it("a tap saves his words from HQ's record, for everyone, once, and the bubble says so", async () => {
    const m = await say("Don't ship on Fridays.");
    h.admin = true;
    await expect(makeRuleAction(fd({ id: m.id, chat: "room", for: "everyone", text: "something else" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(h.redirects.at(-1)).toBe(`/hq?done=${encodeURIComponent(OWNER_RULES.saved)}#latest`);
    const rows = await db().select().from(hqOwnerRules);
    expect(rows).toMatchObject([{ text: "Don't ship on Fridays.", scope: "everyone", role: null, sourceMessageId: m.id, createdByEmail: "owner@test.local" }]);
    expect((await db().select().from(adminActions)).map((a) => a.action)).toEqual(["hq.rule_added"]);
    expect((await mineIn()).map((i) => (i.type === "message" ? i.rule : null))).toEqual([{ for: "everyone" }]);
    // A second tap (another tab) saves nothing more.
    await expect(makeRuleAction(fd({ id: m.id, chat: "room", for: "everyone" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(h.redirects.at(-1)).toContain(`error=${encodeURIComponent(OWNER_RULES.already)}`);
    expect(await db().select().from(hqOwnerRules)).toHaveLength(1);
  });

  it("refuses a message that isn't his, isn't a correction, or a scope he can't pick from there", async () => {
    const plain = await say("Thanks.");
    const team = (await postAgentMessage(db(), { role: "developer", keyName: "cto", sessionId: null }, { text: "Never again, I promise." })).message;
    await expect(makeRuleFromMessage(db(), admin, plain.id, { scope: "everyone" })).rejects.toThrow(OWNER_RULES.notACorrection);
    await expect(makeRuleFromMessage(db(), admin, team.id, { scope: "everyone" })).rejects.toThrow(OWNER_RULES.notFound);
    await expect(makeRuleFromMessage(db(), admin, "not-an-id", { scope: "everyone" })).rejects.toThrow(OWNER_RULES.notFound);
    // From the room, "just one head" isn't offered, so it's refused.
    const m = await say("Stop adding dashes.");
    h.admin = true;
    await expect(makeRuleAction(fd({ id: m.id, chat: "room", for: "developer" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(h.redirects.at(-1)).toContain("error=");
    expect(await db().select().from(hqOwnerRules)).toHaveLength(0);
  });

  it("is the owner's only: anyone else gets a 404 and nothing is saved or removed", async () => {
    const m = await say("Never post before 9 AM.");
    await expect(makeRuleAction(fd({ id: m.id, chat: "room", for: "everyone" }))).rejects.toThrow(/404/);
    expect(await db().select().from(hqOwnerRules)).toHaveLength(0);
    const r = await makeRuleFromMessage(db(), admin, m.id, { scope: "everyone" });
    await expect(endRuleAction(fd({ id: r.id }))).rejects.toThrow(/404/);
    expect(await activeRules(db())).toHaveLength(1);
  });
});

describe("agents get the rules", () => {
  it("with every inbox read, scoped to them; a removed rule stops appearing", async () => {
    const everyone = await makeRuleFromMessage(db(), admin, (await say("Never post before 9 AM.")).id, { scope: "everyone" });
    const ctoOnly = await makeRuleFromMessage(db(), admin, (await say("Don't touch the money screens.", "developer")).id, {
      scope: "agent",
      role: "developer",
    });
    const cto = await keyFor("developer");
    const cmo = await keyFor("marketing");
    const shared = await keyFor(null);
    await saveChat(db(), admin, { id: MAPPED, title: "CTO cloud", role: "developer", isPrimary: false });

    expect((await inbox(cto)).rules.map((r) => [r.text, r.for])).toEqual([
      ["Don't touch the money screens.", "developer"],
      ["Never post before 9 AM.", "everyone"],
    ]);
    expect((await inbox(cmo)).rules.map((r) => r.text)).toEqual(["Never post before 9 AM."]);
    // A shared key reads the head its chat is mapped to by the owner, else everyone's only.
    expect((await inbox(shared)).rules.map((r) => r.text)).toEqual(["Never post before 9 AM."]);
    expect((await inbox(shared, `?session=${MAPPED}`)).rules.map((r) => r.text)).toEqual(["Don't touch the money screens.", "Never post before 9 AM."]);
    // ?role= is a filter for missions, never who the rules are for.
    expect((await inbox(cmo, "?role=developer")).rules.map((r) => r.text)).toEqual(["Never post before 9 AM."]);

    // Rules only: his messages stay unseen.
    await say("Quick one for everyone.");
    const only = await inbox(cmo, "?only=rules");
    expect(Object.keys(only)).toEqual(["rules"]);
    expect((await db().select().from(hqRoomMessages).where(eq(hqRoomMessages.body, "Quick one for everyone.")))[0].pickedUpAt).toBeNull();

    h.admin = true;
    await expect(endRuleAction(fd({ id: ctoOnly.id }))).rejects.toThrow("NEXT_REDIRECT");
    expect(h.redirects.at(-1)).toBe(`/admin/hq/settings?done=${encodeURIComponent(OWNER_RULES.removed)}`);
    expect((await inbox(cto)).rules.map((r) => r.text)).toEqual(["Never post before 9 AM."]);
    expect(await endRule(db(), admin, ctoOnly.id)).toBe(false);
    expect((await db().select().from(adminActions).where(eq(adminActions.action, "hq.rule_removed"))).map((a) => a.metadata)).toEqual([{ ruleId: ctoOnly.id }]);
    // A removed rule's message isn't offered again.
    expect((await mineIn("developer")).map((i) => (i.type === "message" ? i.rule : "x"))).toEqual([null]);
    expect((await rulesFor(db(), null)).map((r) => r.id)).toEqual([everyone.id]);
  });

  it("in a desk task's first prompt, for that task's head", async () => {
    await makeRuleFromMessage(db(), admin, (await say("Never post before 9 AM.")).id, { scope: "everyone" });
    await makeRuleFromMessage(db(), admin, (await say("Always run the phone tests.", "qa")).id, { scope: "agent", role: "qa" });
    const m = await createMission(
      db(),
      { kind: "agent", keyName: "LF COO", sessionId: null },
      { role: "developer", title: "Fix the sync", deskPrompt: "Run the Plaid tests." },
    );
    const file = (await deskView(db())).files.find((f) => f.mission.id === m.id)!;
    expect(file.link.prompt).toContain(OWNER_RULES.agentLead);
    expect(file.link.prompt).toContain("- Never post before 9 AM.");
    expect(file.link.prompt).not.toContain("Always run the phone tests.");
    // The CLI's `desk <id>` reads the same rules from the inbox.
    const cto = await keyFor("developer");
    expect((await inbox(cto, `?mission=${m.id}`)).rules.map((r) => r.text)).toEqual(["Never post before 9 AM."]);
  });
});
