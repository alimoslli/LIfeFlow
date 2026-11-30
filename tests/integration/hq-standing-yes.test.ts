import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { POST as reportPOST } from "@/app/api/hq/report/route";
import { closeDb, getDb } from "@/server/db/client";
import { adminActions, hqActivity, hqApprovals, hqKeys, hqMissions, hqRoomMessages, hqStandingYeses, rateLimitBuckets } from "@/server/db/schema";
import { STANDING } from "@/server/hq/wording";
import { agentInbox, createApproval, createHqKey, HqError, listApprovals } from "@/server/services/hq";
import { hqHome, roomFeed } from "@/server/services/hq-room-feed";
import {
  answerByStandingYes,
  editStandingYes,
  endStandingYes,
  grantStandingYes,
  listStandingYeses,
  pullBackStandingYes,
} from "@/server/services/hq-standing-yes";
import { makeUser } from "../helpers";
import { card, cardBody } from "../hq-fixtures";

afterAll(closeDb);

const db = () => getDb();
let admin: { id: string; email: string };

beforeEach(async () => {
  const d = db();
  await d.delete(hqRoomMessages);
  await d.delete(hqActivity);
  await d.delete(hqApprovals);
  await d.delete(hqStandingYeses);
  await d.delete(hqMissions);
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
const fixCard = (over: Record<string, unknown> = {}) => cardBody({ role: "developer", kind: "other", title: "Can I fix the sync on Today?", ...over });
const smallFixes = (over: Partial<Parameters<typeof grantStandingYes>[2]> = {}) =>
  grantStandingYes(db(), admin, { role: "developer", kind: "other", what: "small fixes", maxUses: 2, ...over });
const card1 = async (id: string) => (await db().select().from(hqApprovals).where(eq(hqApprovals.id, id)))[0];

describe("a card that fits a standing yes", () => {
  it("is answered yes by HQ as his standing yes, counted, and told to him after in the room", async () => {
    const y = await smallFixes();
    const key = await keyFor("developer");
    const r = await post(await fixCard(), key);
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j).toMatchObject({ ok: true, status: "approved", standingYes: true, note: STANDING.answered });
    const c = await card1(j.id);
    expect(c).toMatchObject({ status: "approved", standingYesId: y.id, pulledBackAt: null });
    expect(c.decidedAt).toBeInstanceOf(Date);
    const [row] = await listStandingYeses(db(), { role: "developer" });
    expect(row).toMatchObject({ uses: 1, state: "active" });
    // Recorded as HQ's standing yes, never as a live tap of his.
    const acts = await db().select().from(hqActivity).where(eq(hqActivity.approvalId, j.id));
    expect(acts.map((a) => [a.actor, a.kind])).toContainEqual(["system", "approval_standing_yes"]);
    expect(acts.some((a) => a.kind === "approval_approved")).toBe(false);
    // Nothing waits for him; the room has HQ's note with "Pull it back".
    expect((await hqHome(db())).needsCount).toBe(0);
    const feed = await roomFeed(db());
    const note = feed.find((i) => i.type === "message" && i.from === "system");
    expect(note).toMatchObject({ body: STANDING.usedFor("small fixes", "Can I fix the sync on Today?"), standing: { approvalId: j.id, pulledBack: false } });
    // The card isn't shown twice.
    expect(feed.filter((i) => i.type === "card")).toHaveLength(0);
    // The head sees the yes in its inbox like any other.
    expect((await agentInbox(db(), { role: "developer" })).decisions.map((d) => d.id)).toEqual([j.id]);
  });

  it("a note falls back to fixed words when the card's ask reads like a report", async () => {
    await smallFixes();
    const j = await (await post(await fixCard({ title: "Status: fix sync; CI green" }), await keyFor("developer"))).json();
    expect(j.standingYes).toBe(true);
    const [m] = await db().select().from(hqRoomMessages);
    expect(m.body).toBe(STANDING.usedForShort("small fixes"));
  });

  it("only from the head's own key: a shared key, another head's key or another kind waits for him", async () => {
    await smallFixes();
    expect((await (await post(await fixCard(), await keyFor(null))).json()).standingYes).toBeUndefined();
    expect((await (await post(await fixCard(), await keyFor("designer"))).json()).standingYes).toBeUndefined();
    expect((await (await post(await fixCard({ kind: "design" }), await keyFor("developer"))).json()).standingYes).toBeUndefined();
    // The owner's own cards and service calls without a key's head never use it.
    await createApproval(db(), { kind: "owner", email: admin.email }, await card({ role: "developer", kind: "other", title: "A note" }));
    expect((await listApprovals(db(), { status: ["pending"] })).length).toBe(4);
    expect((await listStandingYeses(db()))[0].uses).toBe(0);
    expect(await db().select().from(hqRoomMessages)).toHaveLength(0);
  });
});

describe("limits", () => {
  it("over the count it waits for him", async () => {
    await smallFixes({ maxUses: 1 });
    const key = await keyFor("developer");
    expect((await (await post(await fixCard(), key)).json()).standingYes).toBe(true);
    const second = await (await post(await fixCard({ title: "Can I fix the dots too?" }), key)).json();
    expect(second.standingYes).toBeUndefined();
    expect((await card1(second.id)).status).toBe("pending");
    expect((await listStandingYeses(db()))[0]).toMatchObject({ uses: 1, state: "used_up" });
  });

  it("a dollar limit counts only priced cards, and only what's left", async () => {
    await grantStandingYes(db(), admin, { role: "developer", kind: "paid", what: "spend under $5", maxCents: 500 });
    const key = await keyFor("developer");
    const paid = (cost: number | undefined, title: string) => fixCard({ kind: "paid", title, ...(cost == null ? {} : { costCents: cost }) });
    expect((await (await post(await paid(undefined, "Can I buy a test phone credit?"), key)).json()).standingYes).toBeUndefined();
    expect((await (await post(await paid(300, "Can I buy 30 credits?"), key)).json()).standingYes).toBe(true);
    expect((await (await post(await paid(300, "Can I buy 30 more credits?"), key)).json()).standingYes).toBeUndefined();
    expect((await (await post(await paid(200, "Can I buy 20 credits?"), key)).json()).standingYes).toBe(true);
    expect((await listStandingYeses(db()))[0]).toMatchObject({ uses: 2, centsUsed: 500, state: "used_up" });
  });

  it("two cards at once can't both take the last use", async () => {
    await smallFixes({ maxUses: 1 });
    const key = await keyFor("developer");
    const [a, b] = await Promise.all([post(await fixCard({ title: "Can I fix one?" }), key), post(await fixCard({ title: "Can I fix two?" }), key)]);
    const answered = [await a.json(), await b.json()].filter((j) => j.standingYes);
    expect(answered).toHaveLength(1);
    expect((await listStandingYeses(db()))[0].uses).toBe(1);
  });

  it("an expired yes never answers", async () => {
    const y = await smallFixes();
    await db()
      .update(hqStandingYeses)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(hqStandingYeses.id, y.id));
    const j = await (await post(await fixCard(), await keyFor("developer"))).json();
    expect(j.standingYes).toBeUndefined();
    expect((await listStandingYeses(db()))[0]).toMatchObject({ uses: 0, state: "expired" });
  });

  it("an ended yes never answers", async () => {
    const y = await smallFixes();
    expect((await endStandingYes(db(), admin, y.id)).state).toBe("ended");
    expect((await (await post(await fixCard(), await keyFor("developer"))).json()).standingYes).toBeUndefined();
    await expect(endStandingYes(db(), admin, y.id)).rejects.toThrow(STANDING.over);
  });
});

describe("the never-list (in the service)", () => {
  it("refuses a grant for the never kinds and never words", async () => {
    for (const kind of ["deploy", "v3_merge", "destructive", "security"]) await expect(smallFixes({ kind })).rejects.toThrow(STANDING.never);
    for (const what of [
      "sign-in fixes",
      "password resets",
      "money rules",
      "anything for kids under 13",
      "deleting old data",
      "production deploys",
      "merges to main",
    ])
      await expect(smallFixes({ what })).rejects.toThrow(STANDING.never);
    expect(await db().select().from(hqStandingYeses)).toHaveLength(0);
  });

  it("the database refuses a never kind even if the service were skipped", async () => {
    await expect(
      db().execute(
        sql`insert into hq_standing_yeses (role, kind, what, max_uses, expires_at, created_by_email) values ('developer', 'deploy', 'x', 1, now() + interval '1 day', 'a@b.c')`,
      ),
    ).rejects.toThrow();
  });

  it("a card about a never-list area waits for him even under a fitting kind", async () => {
    await smallFixes({ maxUses: 10 });
    const key = await keyFor("developer");
    for (const title of [
      "Can I fix the sign-in page?",
      "Can I delete the old rows?",
      "Can I merge it into main?",
      "Can I deploy the fix?",
      "Can I change the age lock?",
    ]) {
      const j = await (await post(await fixCard({ title }), key)).json();
      expect(j.standingYes, title).toBeUndefined();
    }
    const hidden = await (await post(await fixCard({ title: "Can I tidy this?", onYes: "I push it to production tonight." }), key)).json();
    expect(hidden.standingYes).toBeUndefined();
    expect((await listStandingYeses(db()))[0].uses).toBe(0);
  });

  it("answerByStandingYes skips a deploy card even if a row slipped in", async () => {
    const [c] = await db()
      .insert(hqApprovals)
      .values({ role: "developer", kind: "deploy", title: "Ship it", summary: "x", why: "x", source: "agent" })
      .returning();
    expect(await db().transaction((tx) => answerByStandingYes(tx, "developer", c))).toBeNull();
  });
});

describe("granting, changing and ending", () => {
  it("needs a limit, a dollar limit for spending, and 1 to 90 days (14 by default)", async () => {
    await expect(smallFixes({ maxUses: null })).rejects.toThrow(STANDING.needsLimit);
    await expect(grantStandingYes(db(), admin, { role: "developer", kind: "paid", what: "credits", maxUses: 3 })).rejects.toThrow(STANDING.needsDollars);
    await expect(smallFixes({ days: 91 })).rejects.toThrow(STANDING.badDays);
    await expect(smallFixes({ days: 0 })).rejects.toThrow(STANDING.badDays);
    const now = new Date("2026-11-29T12:00:00Z");
    const y = await grantStandingYes(db(), admin, { role: "developer", kind: "other", what: "small fixes", maxUses: 3 }, now);
    expect(y.expiresAt.toISOString()).toBe("2026-12-13T12:00:00.000Z");
  });

  it("one open yes per head and kind; one that ran out is replaced", async () => {
    const y = await smallFixes();
    await expect(smallFixes()).rejects.toThrow(STANDING.twice);
    await db()
      .update(hqStandingYeses)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(hqStandingYeses.id, y.id));
    const fresh = await smallFixes({ what: "tiny fixes" });
    const all = await db().select().from(hqStandingYeses);
    expect(all.find((r) => r.id === y.id)?.endReason).toBe("replaced");
    expect((await listStandingYeses(db())).map((r) => r.id)).toEqual([fresh.id]);
  });

  it("changes words, limits and days, never under what's used, and records each as an admin action", async () => {
    const y = await smallFixes({ maxUses: 3 });
    await post(await fixCard(), await keyFor("developer"));
    await post(await fixCard({ title: "Can I fix the dots?" }), await keyFor("developer"));
    await expect(editStandingYes(db(), admin, y.id, { what: "small fixes", maxUses: 1, days: 5 })).rejects.toBeInstanceOf(HqError);
    await expect(editStandingYes(db(), admin, y.id, { what: "security fixes", maxUses: 5, days: 5 })).rejects.toThrow(STANDING.never);
    const e = await editStandingYes(db(), admin, y.id, { what: "little fixes", maxUses: 5, days: 30 });
    expect(e).toMatchObject({ what: "little fixes", maxUses: 5, uses: 2 });
    await endStandingYes(db(), admin, y.id);
    const acts = (await db().select().from(adminActions).where(eq(adminActions.actorUserId, admin.id))).map((a) => a.action);
    expect(acts).toEqual(expect.arrayContaining(["hq.standing_yes_given", "hq.standing_yes_changed", "hq.standing_yes_ended"]));
  });
});

describe("Pull it back", () => {
  it("ends the yes, turns the card into a no the head sees, and marks the note", async () => {
    const y = await smallFixes({ maxUses: 5 });
    const key = await keyFor("developer");
    const j = await (await post(await fixCard(), key)).json();
    const r = await pullBackStandingYes(db(), admin, j.id);
    expect(r).toMatchObject({ role: "developer", what: "small fixes", already: false });
    const c = await card1(j.id);
    expect(c).toMatchObject({ status: "declined", decisionNote: STANDING.pulledNote });
    expect(c.pulledBackAt).toBeInstanceOf(Date);
    expect((await db().select().from(hqStandingYeses).where(eq(hqStandingYeses.id, y.id)))[0]).toMatchObject({ endReason: "pulled_back" });
    expect(await listStandingYeses(db())).toHaveLength(0);
    // The head's inbox has it as a no, and the next card asks him again.
    expect((await agentInbox(db(), { role: "developer" })).decisions[0]).toMatchObject({ id: j.id, status: "declined" });
    expect((await (await post(await fixCard({ title: "Can I fix the dots?" }), key)).json()).standingYes).toBeUndefined();
    // The room's note says it was pulled back; twice changes nothing.
    const note = (await roomFeed(db())).find((i) => i.type === "message" && i.from === "system");
    expect(note).toMatchObject({ standing: { approvalId: j.id, pulledBack: true } });
    expect((await pullBackStandingYes(db(), admin, j.id)).already).toBe(true);
    const acts = (await db().select().from(adminActions).where(eq(adminActions.actorUserId, admin.id))).map((a) => a.action);
    expect(acts.filter((a) => a === "hq.standing_yes_pulled_back")).toHaveLength(1);
  });

  it("refuses a card his standing yes didn't answer", async () => {
    const a = await createApproval(db(), { kind: "owner", email: admin.email }, await card({ role: "developer", kind: "other", title: "x" }));
    await expect(pullBackStandingYes(db(), admin, a.id)).rejects.toThrow(STANDING.notStanding);
  });
});
