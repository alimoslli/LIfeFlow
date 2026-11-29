import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "@/server/db/client";
import { hqActivity, hqApprovals, hqMissions } from "@/server/db/schema";
import { hqWork } from "@/server/services/hq-work";

afterAll(closeDb);
const db = () => getDb();

beforeEach(async () => {
  await db().delete(hqActivity);
  await db().delete(hqApprovals);
  await db().delete(hqMissions);
});

async function mission(title: string, o: { role?: string; status?: string; progress?: string; blocked?: string; result?: string; doneAt?: Date } = {}) {
  const r = await db().execute(sql`
    insert into hq_missions (role, title, status, progress, blocked_reason, result, source, done_at)
    values (${o.role ?? "developer"}, ${title}, ${o.status ?? "todo"}, ${o.progress ?? null}, ${o.blocked ?? null}, ${o.result ?? null}, 'agent',
      ${o.doneAt ? o.doneAt.toISOString() : null}::timestamptz)
    returning id`);
  return (r.rows[0] as { id: string }).id;
}

describe("HQ Work", () => {
  it("is empty and calm with no records", async () => {
    const w = await hqWork(db());
    expect(w.moving).toEqual([]);
    expect(w.waiting).toEqual([]);
    expect(w.doneToday).toEqual([]);
    expect(typeof w.tz).toBe("string");
  });

  it("lists what's moving, what waits on him and what got done today, from the real missions and cards", async () => {
    const now = new Date();
    await mission("Fix the sync", { status: "doing", progress: "Testing the fix" });
    await mission("Not started", { status: "todo" });
    await mission("Trial video", { role: "marketing", status: "blocked", blocked: "Needs the video credits" });
    await mission("New Home look", { role: "designer", status: "waiting" });
    await mission("Error page", { status: "done", result: "It's live", doneAt: new Date(now.getTime() - 5 * 60_000) });
    await mission("Old one", { status: "done", doneAt: new Date(now.getTime() - 3 * 24 * 3_600_000) });
    await mission("Dropped", { status: "dropped" });
    await db().execute(sql`
      insert into hq_approvals (role, kind, title, summary, source, why, changes, on_yes, on_no, effort, risk, recommendation, previews)
      values ('marketing', 'publish', 'Can I post it Monday 7:30 PM?', 'x', 'agent', 'People asked.', '["Post it"]'::jsonb, 'It goes out.', 'It waits.', 'small', 'Low.', 'Yes.', '[]'::jsonb),
             ('marketing', 'publish', 'Old request with no card', 'x', 'agent', null, null, null, null, null, null, null, null)`);

    const w = await hqWork(db(), now);
    expect(w.moving.map((i) => [i.title, i.from, i.line])).toEqual([["Fix the sync", "developer", "Testing the fix"]]);
    expect(w.waiting.map((i) => [i.kind, i.title, i.line])).toEqual([
      ["card", "Can I post it Monday 7:30 PM?", null],
      ["mission", "Trial video", "Needs the video credits"],
      ["mission", "New Home look", "Ready for your look"],
    ]);
    expect(w.doneToday.map((i) => [i.title, i.line])).toEqual([["Error page", "It's live"]]);
  });

  it("scrubs what the team wrote (links, emails and keys never show)", async () => {
    await mission("Mail owner@example.com about https://example.com/x", { status: "doing", progress: "key lfq_abcdefghijklmnopqrstuvwxyz012345" });
    const [m] = (await hqWork(db())).moving;
    expect(m!.title).not.toMatch(/@example\.com|https:/);
    expect(m!.line ?? "").not.toMatch(/lfq_[A-Za-z0-9]{20}/);
  });
});
