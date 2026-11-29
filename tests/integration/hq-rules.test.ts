import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { POST as filesPOST } from "@/app/api/hq/files/route";
import { GET as inboxGET } from "@/app/api/hq/inbox/route";
import { POST as reportPOST } from "@/app/api/hq/report/route";
import { closeDb, getDb } from "@/server/db/client";
import {
  hqActivity,
  hqApprovals,
  hqBudgets,
  hqChats,
  hqConsequences,
  hqFiles,
  hqKeys,
  hqMissions,
  hqPauses,
  hqRoomMessages,
  hqSpend,
  rateLimitBuckets,
} from "@/server/db/schema";
import { ACKS, ROOM, RULES } from "@/server/hq/wording";
import { createHqKey, saveChat } from "@/server/services/hq";
import { listRoomMessages, postAgentMessage } from "@/server/services/hq-room";
import {
  budgets,
  HqOverBudget,
  ladderStep,
  listConsequences,
  pause,
  pauseFor,
  pauseLog,
  pauseState,
  recordBreach,
  releaseSpend,
  reserveSpend,
  resume,
  setBudget,
  settleSpend,
  slipsThisMonth,
  spendThisMonth,
} from "@/server/services/hq-rules";
import { makeUser } from "../helpers";
import { PNG } from "../hq-fixtures";

afterAll(closeDb);

const db = () => getDb();
const owner = { email: "owner@test.local" };
let admin: { id: string; email: string };
const MAPPED = "session_01RulesDesignChatAbcdef";
const REPORT = "Status: sync retry fix in review; CI green; awaiting reviewer sign-off.";

beforeEach(async () => {
  const d = db();
  // The log refuses deletes row by row, so the tests start it over with TRUNCATE (which only a migration-level owner can run).
  await d.execute(sql`truncate hq_consequences`);
  await d.delete(hqPauses);
  await d.delete(hqSpend);
  await d.delete(hqBudgets);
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
const inbox = (key: string, q = "") => inboxGET(new Request(`https://lifeflow.test/api/hq/inbox${q}`, { headers: { authorization: `Bearer ${key}` } }));
const keyFor = async (role: Parameters<typeof createHqKey>[3], name = `${role ?? "shared"} key`) => (await createHqKey(db(), admin, name, role)).token;
const mission = { type: "mission", title: "Fix the sync", role: "marketing" };
const consequences = () => db().select().from(hqConsequences);

describe("pause (RULEBOOK 9)", () => {
  it("a paused head is refused at its next write with 423 and nothing saved; reading and checking in still work", async () => {
    const mk = await keyFor("marketing");
    await pause(db(), { kind: "owner", ...owner }, { scope: "agent", role: "marketing" }, "Held by the owner");
    const r = await post(mission, mk);
    expect(r.status).toBe(423);
    expect(await r.json()).toMatchObject({ error: RULES.pausedAgent, paused: true });
    expect(await db().select().from(hqMissions)).toHaveLength(0);
    // Saying anything but the ack is refused too; the ack goes through.
    expect((await post({ type: "say", text: "Video's ready. Want me to post it?" }, mk)).status).toBe(423);
    expect((await post({ type: "say", text: ACKS.holding }, mk)).status).toBe(200);
    expect((await listRoomMessages(db(), "room")).map((m) => m.body)).toEqual([ACKS.holding]);
    // Check-ins and live pings are kept, and the inbox says so first.
    expect((await post({ type: "checkin", sessionId: "session_01RulesMarketingChatAbc", status: "idle" }, mk)).status).toBe(200);
    const ib = await inbox(mk);
    expect(ib.status).toBe(200);
    expect((await ib.json()).paused).toMatchObject({ scope: "agent", note: RULES.pausedAgent });
    // Someone else keeps working.
    expect((await post({ ...mission, role: "developer" }, await keyFor("developer"))).status).toBe(200);
  });

  it("a paused head can't upload pictures either; a shared key waits while anyone is held", async () => {
    const upload = (token: string) =>
      filesPOST(
        new Request("https://lifeflow.test/api/hq/files", {
          method: "POST",
          headers: { "content-type": "image/png", authorization: `Bearer ${token}` },
          body: PNG as BodyInit,
        }),
      );
    await db().delete(hqFiles);
    const mk = await keyFor("marketing");
    await pause(db(), { kind: "owner", ...owner }, { scope: "agent", role: "marketing" }, "Held by the owner");
    const r = await upload(mk);
    expect(r.status).toBe(423);
    expect(await r.json()).toMatchObject({ error: RULES.pausedAgent, paused: true });
    expect((await upload(await keyFor(null))).status).toBe(423);
    expect(await db().select().from(hqFiles)).toHaveLength(0);
    expect((await upload(await keyFor("developer"))).status).toBe(200);
  });

  it("resume is one call, and every pause and resume is on the log", async () => {
    const mk = await keyFor("marketing");
    const first = await pause(db(), { kind: "owner", ...owner }, { scope: "agent", role: "marketing" }, "Held");
    expect(first.already).toBe(false);
    expect((await pause(db(), { kind: "owner", ...owner }, { scope: "agent", role: "marketing" }, "Held")).already).toBe(true);
    expect(await resume(db(), owner, { scope: "agent", role: "marketing" })).toBe(true);
    expect(await resume(db(), owner, { scope: "agent", role: "marketing" })).toBe(false);
    expect((await post(mission, mk)).status).toBe(200);
    const log = await pauseLog(db());
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ scope: "agent", role: "marketing", byKind: "owner", byEmail: owner.email, resumedByEmail: owner.email });
    expect(log[0].resumedAt).toBeInstanceOf(Date);
    const acts = await db().select().from(hqActivity);
    expect(
      acts
        .filter((a) => a.kind === "paused" || a.kind === "resumed")
        .map((a) => a.kind)
        .sort(),
    ).toEqual(["paused", "resumed"]);
  });

  it("a company pause refuses every head, the COO too, and a shared key; the hourly sync and check-ins still land", async () => {
    const keys = [await keyFor("marketing"), await keyFor("assistant"), await keyFor(null)];
    await pause(db(), { kind: "owner", ...owner }, { scope: "company" }, "Paused everything");
    for (const k of keys) {
      const r = await post({ type: "brief", body: "Quiet night." }, k);
      expect(r.status).toBe(423);
      expect((await r.json()).error).toBe(RULES.pausedCompany);
    }
    expect((await post({ type: "sessions", sessions: [] }, keys[2])).status).toBe(200);
    expect((await post({ type: "checkin", sessionId: "session_01RulesCooChatAbcdefgh", status: "idle" }, keys[1])).status).toBe(200);
    expect(await pauseFor(db(), "developer")).toMatchObject({ scope: "company" });
    expect((await pauseState(db())).company).not.toBeNull();
    await resume(db(), owner, { scope: "company" });
    expect((await post({ type: "brief", body: "Quiet night." }, keys[1])).status).toBe(200);
  });

  it("a shared key is held by the pause of the head its chat is mapped to", async () => {
    await saveChat(db(), admin, { id: MAPPED, role: "designer", title: "Design", isPrimary: true });
    const shared = await keyFor(null);
    await pause(db(), { kind: "owner", ...owner }, { scope: "agent", role: "designer" }, "Held");
    expect((await post({ ...mission, sessionId: MAPPED }, shared)).status).toBe(423);
    expect((await (await inbox(shared, `?session=${MAPPED}`)).json()).paused).toMatchObject({ scope: "agent" });
  });

  it("while any head is held, a shared key can't slip past it by leaving its chat out or naming an unmapped one", async () => {
    await saveChat(db(), admin, { id: MAPPED, role: "designer", title: "Design", isPrimary: true });
    const shared = await keyFor(null);
    await pause(db(), { kind: "owner", ...owner }, { scope: "agent", role: "marketing" }, "Held");
    for (const body of [
      mission,
      { ...mission, sessionId: "session_01RulesUnmappedChatAbcdef" },
      { ...mission, sessionId: MAPPED },
      { type: "activity", role: "marketing", text: "Posted the video." },
    ]) {
      const r = await post(body, shared);
      expect(r.status).toBe(423);
      expect((await r.json()).error).toBe(RULES.pausedShared);
    }
    expect(await db().select().from(hqMissions)).toHaveLength(0);
    // Check-ins, the hourly sync and reading still work, and the inbox says why.
    expect((await post({ type: "checkin", sessionId: "session_01RulesUnmappedChatAbcdef", status: "idle" }, shared)).status).toBe(200);
    expect((await post({ type: "sessions", sessions: [] }, shared)).status).toBe(200);
    expect((await (await inbox(shared)).json()).paused).toMatchObject({ scope: "agent", note: RULES.pausedShared });
    // A key tied to another head isn't held; once nobody is held, the shared key is free again.
    expect((await post({ ...mission, role: "developer" }, await keyFor("developer"))).status).toBe(200);
    await resume(db(), owner, { scope: "agent", role: "marketing" });
    expect((await post(mission, shared)).status).toBe(200);
    expect((await (await inbox(shared)).json()).paused).toBeNull();
  });

  it("refused calls while paused write one warning per pause, never a ladder climb", async () => {
    const mk = await keyFor("marketing");
    const p = await pause(db(), { kind: "owner", ...owner }, { scope: "agent", role: "marketing" }, "Held");
    for (let i = 0; i < 3; i++) await post(mission, mk);
    let rows = await consequences();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ role: "marketing", rule: "paused", step: "warning", severity: "minor", decidedBy: "auto", detail: RULES.detail.paused });
    // A new pause is a new record.
    await resume(db(), owner, { scope: "agent", role: "marketing" });
    await pause(db(), { kind: "owner", ...owner }, { scope: "agent", role: "marketing" }, "Held", new Date(p.pause.createdAt.getTime() + 60_000));
    await post(mission, mk);
    rows = await consequences();
    expect(rows.map((r) => r.step)).toEqual(["warning", "warning"]);
  });
});

describe("budgets and spend (RULEBOOK 1)", () => {
  const now = new Date("2026-11-20T12:00:00Z");

  it("off by default: spend is still set aside and recorded", async () => {
    expect(await budgets(db())).toEqual({});
    const r = await reserveSpend(db(), "marketing", { key: "video-1", cents: 1250 }, now);
    expect(r).toMatchObject({ state: "held", cents: 1250, budgetCents: null, heldCents: 1250, usedCents: 0, replayed: false });
    const s = await settleSpend(db(), "marketing", { key: "video-1", cents: 1100 }, now);
    expect(s).toMatchObject({ state: "settled", cents: 1100, usedCents: 1100, heldCents: 0 });
    expect((await spendThisMonth(db(), now)).marketing).toEqual({ usedCents: 1100, heldCents: 0 });
  });

  it("a reservation over the budget is refused with nothing set aside, a consequence row and a pause", async () => {
    await setBudget(db(), owner, "marketing", 500);
    await reserveSpend(db(), "marketing", { key: "a", cents: 300 }, now);
    await expect(reserveSpend(db(), "marketing", { key: "b", cents: 300 }, now)).rejects.toBeInstanceOf(HqOverBudget);
    expect((await db().select().from(hqSpend)).map((r) => r.key)).toEqual(["a"]);
    const [c] = await consequences();
    expect(c).toMatchObject({ role: "marketing", rule: "budget", step: "pause", severity: "serious", decidedBy: "auto", detail: RULES.detail.budget });
    const p = await pauseFor(db(), "marketing");
    expect(p).toMatchObject({ scope: "agent", byKind: "auto" });
  });

  it("the same key never counts twice", async () => {
    await setBudget(db(), owner, "marketing", 500);
    await reserveSpend(db(), "marketing", { key: "a", cents: 400 }, now);
    const again = await reserveSpend(db(), "marketing", { key: "a", cents: 400 }, now);
    expect(again).toMatchObject({ replayed: true, heldCents: 400 });
    await settleSpend(db(), "marketing", { key: "a", cents: 400 }, now);
    expect(await settleSpend(db(), "marketing", { key: "a", cents: 999 }, now)).toMatchObject({ replayed: true, cents: 400, usedCents: 400 });
    expect(await db().select().from(hqSpend)).toHaveLength(1);
  });

  it("an expired hold counts as used; a released one never does", async () => {
    await setBudget(db(), owner, "developer", 1000);
    await reserveSpend(db(), "developer", { key: "old", cents: 600, ttlSeconds: 60 }, now);
    const later = new Date(now.getTime() + 120_000);
    expect((await spendThisMonth(db(), later)).developer).toEqual({ usedCents: 600, heldCents: 0 });
    await reserveSpend(db(), "developer", { key: "x", cents: 300 }, later);
    await releaseSpend(db(), "developer", { key: "x" }, later);
    expect((await spendThisMonth(db(), later)).developer).toEqual({ usedCents: 600, heldCents: 0 });
    await expect(reserveSpend(db(), "developer", { key: "y", cents: 500 }, later)).rejects.toBeInstanceOf(HqOverBudget);
  });

  it("settling past the budget counts (it happened) and pauses the head", async () => {
    await setBudget(db(), owner, "ailab", 1000);
    await reserveSpend(db(), "ailab", { key: "run-1", cents: 800 }, now);
    const s = await settleSpend(db(), "ailab", { key: "run-1", cents: 1500 }, now);
    expect(s).toMatchObject({ state: "settled", usedCents: 1500 });
    expect((await consequences())[0]).toMatchObject({ rule: "budget", step: "pause", detail: RULES.detail.budgetSettled });
    expect(await pauseFor(db(), "ailab")).not.toBeNull();
  });

  it("a hold that ran out can't be given back: it stays counted as used", async () => {
    await setBudget(db(), owner, "developer", 1000);
    await reserveSpend(db(), "developer", { key: "lapse", cents: 900, ttlSeconds: 60 }, now);
    const later = new Date(now.getTime() + 120_000);
    await expect(releaseSpend(db(), "developer", { key: "lapse" }, later)).rejects.toThrow(RULES.holdExpired);
    expect((await spendThisMonth(db(), later)).developer).toEqual({ usedCents: 900, heldCents: 0 });
    await expect(reserveSpend(db(), "developer", { key: "more", cents: 200 }, later)).rejects.toBeInstanceOf(HqOverBudget);
    // Settling it with what it really cost still works.
    expect(await settleSpend(db(), "developer", { key: "lapse", cents: 900 }, later)).toMatchObject({ state: "settled", usedCents: 900 });
  });

  it("settling or releasing a key that was never set aside is refused", async () => {
    await expect(settleSpend(db(), "marketing", { key: "never", cents: 10 }, now)).rejects.toThrow(RULES.noReserve);
    await expect(releaseSpend(db(), "marketing", { key: "never" }, now)).rejects.toThrow(RULES.noReserve);
  });

  it("over the API: the head comes from the key; over budget answers 402 and pauses; a shared key can't spend", async () => {
    await setBudget(db(), owner, "marketing", 500);
    const mk = await keyFor("marketing");
    expect((await post({ type: "spend", action: "reserve", key: "z", cents: 1 }, await keyFor(null, "Shared spend"))).status).toBe(403);
    const ok = await post({ type: "spend", action: "reserve", key: "post-1", cents: 400, note: "Higgsfield video" }, mk);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, state: "held", heldCents: 400, budgetCents: 500 });
    const over = await post({ type: "spend", action: "reserve", key: "post-2", cents: 400 }, mk);
    expect(over.status).toBe(402);
    expect(await over.json()).toMatchObject({ error: RULES.overBudget, overBudget: true, paused: true });
    // Now paused: nothing new can be set aside, but the step that already ran is settled at what it really cost.
    expect((await post({ type: "spend", action: "reserve", key: "post-3", cents: 1 }, mk)).status).toBe(423);
    const settled = await post({ type: "spend", action: "settle", key: "post-1", cents: 350 }, mk);
    expect(settled.status).toBe(200);
    expect(await settled.json()).toMatchObject({ state: "settled", cents: 350, usedCents: 350 });
    // A shared key held by marketing's pause can't spend either (423 now; 403 before anyone was held, above).
    expect((await post({ type: "spend", action: "reserve", key: "z", cents: 1 }, await keyFor(null))).status).toBe(423);
    expect((await post({ type: "spend", action: "reserve", key: "z", cents: -5 }, await keyFor("developer"))).status).toBe(400);
  });
});

describe("the consequence log", () => {
  it("is append only: the database refuses an update or a delete", async () => {
    const row = await recordBreach(db(), { role: "qa", rule: "voice", severity: "minor", detail: RULES.detail.voice, warnOnly: true });
    expect(row).not.toBeNull();
    await expect(db().update(hqConsequences).set({ step: "retire" }).where(eq(hqConsequences.id, row!.id))).rejects.toThrow();
    await expect(db().delete(hqConsequences).where(eq(hqConsequences.id, row!.id))).rejects.toThrow();
    expect((await consequences())[0]).toMatchObject({ id: row!.id, step: "warning" });
  });

  it("the ladder: warn-only rules always warn; minor warns then pauses; serious and critical pause; never revoke or retire", () => {
    const cases: [Parameters<typeof ladderStep>[0], number, string][] = [
      [{ severity: "minor", warnOnly: true }, 0, "warning"],
      [{ severity: "minor", warnOnly: true }, 9, "warning"],
      [{ severity: "minor" }, 0, "warning"],
      [{ severity: "minor" }, 1, "pause"],
      [{ severity: "serious" }, 0, "pause"],
      [{ severity: "critical" }, 0, "pause"],
    ];
    for (const [b, prior, step] of cases) expect(ladderStep(b, prior)).toBe(step);
  });

  it("a held voice-check message writes a warning", async () => {
    const r = await postAgentMessage(db(), { role: "marketing", keyName: "k" }, { text: REPORT });
    expect(r.held).toBe(true);
    expect(await consequences()).toMatchObject([{ role: "marketing", rule: "voice", step: "warning", detail: RULES.detail.voice }]);
    expect(await pauseFor(db(), "marketing")).toBeNull();
  });

  it("breaches at the same moment take turns: the second minor slip climbs to pause, and a once-rule writes once", async () => {
    const minor = { role: "qa" as const, rule: "voice", severity: "minor" as const, detail: RULES.detail.voice };
    const steps = await Promise.all([recordBreach(db(), minor), recordBreach(db(), minor)]);
    expect(steps.map((r) => r!.step).sort()).toEqual(["pause", "warning"]);
    const since = new Date(Date.now() - 60_000);
    const once = { role: "designer" as const, rule: "paused", severity: "minor" as const, detail: RULES.detail.paused, warnOnly: true, onceSince: since };
    await Promise.all(Array.from({ length: 5 }, () => recordBreach(db(), once)));
    expect((await consequences()).filter((r) => r.role === "designer")).toHaveLength(1);
  });

  it("slips this month, per head, newest first", async () => {
    const t = new Date();
    await recordBreach(db(), { role: "qa", rule: "voice", severity: "minor", detail: RULES.detail.voice, warnOnly: true }, new Date(t.getTime() - 1000));
    await recordBreach(db(), { role: "qa", rule: "paused", severity: "minor", detail: RULES.detail.paused, warnOnly: true }, t);
    const s = await slipsThisMonth(db(), t);
    expect(s.qa).toMatchObject({ count: 2, latest: { detail: RULES.detail.paused } });
    expect(s.marketing).toBeUndefined();
    expect((await listConsequences(db(), { role: "qa" })).map((c) => c.rule)).toEqual(["paused", "voice"]);
  });
});

describe("only a key tied to a head says anything (step 1 review fix)", () => {
  it("a shared key is refused even for a chat the owner mapped, and the refusal is a warning on the log", async () => {
    await saveChat(db(), admin, { id: MAPPED, role: "designer", title: "Design", isPrimary: true });
    const shared = await keyFor(null, "Shared");
    for (const body of [
      { type: "say", text: "Video's ready. Want me to post it?", sessionId: MAPPED },
      { type: "say", text: "Video's ready. Want me to post it?" },
    ]) {
      const r = await post(body, shared);
      expect(r.status).toBe(403);
      expect((await r.json()).error).toBe(ROOM.noSender);
    }
    expect(await db().select().from(hqRoomMessages)).toHaveLength(0);
    const rows = await db()
      .select()
      .from(hqConsequences)
      .where(and(eq(hqConsequences.rule, "no_head")));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ role: null, step: "warning", detail: RULES.detail.noHead("Shared") });
    // Holding and letting out a message needs a head too.
    expect((await post({ type: "room", action: "release", id: "4b0c4c4e-8a1d-4c55-9d1f-0d6f3c1e2a7b", sessionId: MAPPED }, shared)).status).toBe(403);
  });
});
