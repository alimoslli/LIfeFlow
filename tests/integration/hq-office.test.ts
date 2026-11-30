import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db/client";
import { HQ_ROLES, hqActivity, hqApprovals, hqBriefs, hqChats, hqMissions } from "@/server/db/schema";
import { hqOffice, nextRunLine, OFF } from "@/server/services/hq-office";

/*
 * Track 1 step 4 (ONE-SCREEN.md): the office. Who is at work comes only from HQ's own records (a live chat, a check-in on
 * a mission); with none, everyone is off. The line is their state's own words, scrubbed; their last steps come from the
 * activity log; the lit team dots are their chats busy right now.
 */

afterAll(closeDb);
const db = () => getDb();

beforeEach(async () => {
  await db().delete(hqActivity);
  await db().delete(hqApprovals);
  await db().delete(hqMissions);
  await db().delete(hqChats);
  await db().delete(hqBriefs);
});

describe("the office", () => {
  it("has everyone off with no records, and never makes up what they're doing", async () => {
    const now = new Date();
    const o = await hqOffice(db(), now);
    for (const role of HQ_ROLES) {
      expect(o.desks[role].working, role).toBe(false);
      expect(o.desks[role].line, role).toBe(OFF.clear);
      expect(o.desks[role].next, role).toBe(nextRunLine(role, now, o.tz));
      expect(o.desks[role].steps).toEqual([]);
      expect(o.desks[role].busyChats).toBe(0);
    }
  });

  it("shows a head working from its live chat, with its last 3 steps and its busy chats, and scrubs what they wrote", async () => {
    await db().execute(sql`
      insert into hq_chats (id, role, title, is_primary, status, live_state, live_line, live_at, last_checkin_at) values
        ('session_01OfficeCtoChat0000000000', 'developer', 'LF Main', true, 'working', 'busy', 'Fixing the sync, see https://x.example/a', now(), now()),
        ('session_01OfficeCtoTwo00000000000', 'developer', 'LF Two', false, 'working', 'busy', 'Running the tests', now(), now()),
        ('session_01OfficeOldChat0000000000', 'marketing', 'LF Video', true, 'idle', 'busy', 'Cutting the video', now() - interval '2 hours', now() - interval '2 hours')`);
    for (const [i, text] of ["Opened the sync bug", "Found the cause", "Wrote the fix", "Ran the tests"].entries())
      await db().execute(
        sql`insert into hq_activity (actor, role, kind, text, created_at) values ('agent', 'developer', 'note', ${text}, now() - make_interval(mins => ${10 - i}))`,
      );
    const o = await hqOffice(db());
    const cto = o.desks.developer;
    expect(cto.working).toBe(true);
    expect(cto.line).toContain("Fixing the sync");
    expect(cto.line).not.toContain("https://");
    expect(cto.steps.map((s) => s.text)).toEqual(["Ran the tests", "Wrote the fix", "Found the cause"]);
    expect(cto.busyChats).toBe(2);
    // A live line two hours old is not live: off, and no lit dots.
    expect(o.desks.marketing.working).toBe(false);
    expect(o.desks.marketing.busyChats).toBe(0);
  });

  it("an off desk says what they're on, else their last step, and when they next run (owner, 2026-11-29)", async () => {
    await db().execute(sql`
      insert into hq_missions (role, title, status, priority, source) values
        ('qa', 'Check the waitlist emails', 'todo', 'normal', 'agent'),
        ('qa', 'Audit the sign-in fix', 'todo', 'high', 'agent'),
        ('marketing', 'Post the Monday video', 'done', 'normal', 'agent')`);
    await db().execute(sql`insert into hq_activity (actor, role, kind, text) values ('agent', 'marketing', 'note', 'Posted the Sunday clip')`);
    const now = new Date("2026-11-29T22:00:00Z");
    const o = await hqOffice(db(), now);
    // An open mission wins, the high-priority one first; a done one never counts.
    expect(o.desks.qa.line).toBe("Audit the sign-in fix");
    expect(o.desks.marketing.line).toBe("Last: Posted the Sunday clip");
    expect(o.desks.researcher.line).toBe(OFF.clear);
    // A head with a round says its next one; Design (no round) runs when he messages it.
    expect(o.desks.qa.next).toMatch(/^Next run (Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d{1,2}:\d{2} (AM|PM)$/);
    expect(o.desks.designer.next).toBe(OFF.onCall);
  });
});
