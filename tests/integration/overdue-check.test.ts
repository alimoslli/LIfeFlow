import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb } from "@/server/db/client";
import { assignments, jarvisMessages, tasks, trash, type UserPreferences } from "@/server/db/schema";
import { localToInstant } from "@/lib/dates";
import { isNotSure } from "@/lib/overdue-check";
import { dayClockData } from "@/server/services/day-clock";
import { runProactive, pushImportant } from "@/server/services/proactive/engine";
import { respondToMessage } from "@/server/services/proactive/respond";
import { toCard } from "@/server/services/proactive/present";
import { askAboutSubmission, parseSubmission } from "@/server/services/inbox/submission";
import { createAssignment, createCourse } from "@/server/services/school";
import { createTask } from "@/server/services/tasks";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);
const at = (date: string, time = "10:00") => localToInstant(date, time, TZ);
const user = (id: string, preferences: UserPreferences = {}) => ({ id, timezone: TZ, preferences });
// Due Mon 2026-11-30 23:59; "now" is 2 days later or more.
const NOW = at("2026-12-03", "10:00");

async function seed(opts: { many?: boolean } = {}) {
  const u = await makeUser();
  const bio = await u.run((s) => createCourse(s, { name: "Intro to Biology", code: "BIO 110" }));
  const a = await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "Lab report 3", dueDate: "2026-11-30", dueTime: "23:59" }));
  const extra = opts.many
    ? [
        await u.run((s) => createTask(s, TZ, { title: "Email Dr. Lee", dueDate: "2026-11-29", dueTime: "09:00" })),
        await u.run((s) => createTask(s, TZ, { title: "Return library book", dueDate: "2026-11-30", dueTime: "12:00" })),
      ]
    : [];
  return { u, bio, a: (a as { assignment: { id: string } }).assignment ?? (a as unknown as { id: string }), extra };
}
const idOf = (a: { id?: string; assignment?: { id: string } }) => (a.assignment ? a.assignment.id : a.id!);
const ask = (u: Awaited<ReturnType<typeof makeUser>>, now = NOW, prefs?: UserPreferences) =>
  u.run((s) => runProactive({ scope: s, tz: TZ, prefs: prefs ?? u.user.preferences, trigger: "promise", now }));
const answer = (u: Awaited<ReturnType<typeof makeUser>>, id: string, choice: string, prefs?: UserPreferences) =>
  u.run((s) => respondToMessage(s, user(u.user.id, prefs), id, "answer", "2026-12-03", choice));
const row = (u: Awaited<ReturnType<typeof makeUser>>, id: string) =>
  u.run(async (s) => (await s.tx.select().from(assignments).where(eq(assignments.id, id)))[0]);

describe("did you do it?", () => {
  it("asks once, two days after due, with the class in the words; never before", async () => {
    const { u, a } = await seed();
    expect(await ask(u, at("2026-12-01", "20:00"))).toEqual([]); // 1 day late
    const [m] = await ask(u);
    expect(m.kind).toBe("overdue_check");
    expect(m.title).toBe("Did you hand in Lab report 3 for BIO 110?");
    expect(m.facts.items).toMatchObject([{ origin: "assignment", id: idOf(a), due: "2026-11-30" }]);
    expect(toCard(m, TZ).action?.choices).toContain("Yes, done");
    expect(await ask(u, new Date(NOW.getTime() + 3600_000))).toEqual([]); // once
  });

  it("a to-do is asked in its own words", async () => {
    const { u } = await seed({ many: false });
    await u.run((s) => createTask(s, TZ, { title: "Email Dr. Lee", dueDate: "2026-11-29", dueTime: "09:00" }));
    const msgs = await ask(u);
    const titles = msgs.map((m) => m.title);
    expect(titles.length).toBe(1);
    expect(titles[0]).toMatch(/things from a few days ago/); // the assignment and the to-do come as one card
  });

  it("several at once are one card, never a pile; one push, with no title on the lock screen", async () => {
    const { u } = await seed({ many: true });
    const msgs = await ask(u);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].title).toBe("3 things from a few days ago: did they happen?");
    expect(msgs[0].action).toMatchObject({ type: "overdue_check" });
    const sent: { title: string; body: string }[] = [];
    await u.run((s) => pushImportant(s, TZ, { jarvis: { pushLimit: 5 } } as UserPreferences, async (_k, p) => (sent.push(p), true), at("2026-12-03", "12:00")));
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0])).not.toMatch(/Lab report|Dr\. Lee|library|BIO/);
  });

  it("no push in quiet hours", async () => {
    const { u } = await seed();
    await ask(u);
    const sent: unknown[] = [];
    await u.run((s) => pushImportant(s, TZ, undefined, async (_k, p) => (sent.push(p), true), at("2026-12-03", "23:30")));
    expect(sent).toHaveLength(0);
  });

  it("leaves the wheel and the line after 2 days, and comes back on 'Still on it'", async () => {
    const { u, a } = await seed();
    const id = idOf(a);
    const onSky = (now: Date) => u.run(async (s) => (await dayClockData(s, TZ, now)).items.some((i) => i.id === `assignment:${id}`));
    expect(await onSky(at("2026-12-01", "20:00"))).toBe(true);
    expect(await onSky(NOW)).toBe(false);
    const [m] = await ask(u);
    const r = await answer(u, m.id, "Still on it: in 3 days");
    expect(r.text).toMatch(/in 3 days/);
    const moved = await row(u, id);
    expect(moved.dueAt!.getTime()).toBeGreaterThan(NOW.getTime());
    expect(moved.status).toBe("todo");
  });

  it("'Yes, done' ticks it (with its star) and Undo unticks it", async () => {
    const { u, a } = await seed();
    const id = idOf(a);
    const [m] = await ask(u);
    await answer(u, m.id, "Yes, done");
    expect((await row(u, id)).status).toBe("done");
    const stars = await u.run((s) => s.tx.execute(`select count(*)::int as n from sky_rewards where key = 'assignment:${id}'` as never));
    expect(JSON.stringify(stars)).toMatch(/"n":1/);
    const msg = await u.run((s) => s.tx.select().from(jarvisMessages).where(eq(jarvisMessages.id, m.id)));
    expect(toCard(msg[0], TZ).undoable).toBe(true);
    await u.run((s) => respondToMessage(s, user(u.user.id), m.id, "undo", "2026-12-03"));
    expect((await row(u, id)).status).toBe("todo");
  });

  it("'Still on it' Undo puts the old day back", async () => {
    const { u, a } = await seed();
    const id = idOf(a);
    const before = (await row(u, id)).dueAt!.getTime();
    const [m] = await ask(u);
    await answer(u, m.id, "Still on it: tomorrow");
    expect((await row(u, id)).dueAt!.getTime()).not.toBe(before);
    await u.run((s) => respondToMessage(s, user(u.user.id), m.id, "undo", "2026-12-03"));
    expect((await row(u, id)).dueAt!.getTime()).toBe(before);
  });

  it("'Drop it' goes to the 30-day trash, never deleted, and Undo restores it", async () => {
    const { u, a } = await seed();
    const id = idOf(a);
    const [m] = await ask(u);
    await answer(u, m.id, "Drop it");
    expect(await row(u, id)).toBeUndefined();
    const inTrash = await u.run((s) => s.tx.select().from(trash));
    expect(inTrash.filter((t) => t.kind === "assignment")).toHaveLength(1);
    await u.run((s) => respondToMessage(s, user(u.user.id), m.id, "undo", "2026-12-03"));
    expect(await row(u, id)).toBeDefined();
  });

  it("a batch answer applies to every thing in it, and Undo takes them all back", async () => {
    const { u, extra } = await seed({ many: true });
    const [m] = await ask(u);
    await answer(u, m.id, "Yes, all done");
    const open = await u.run((s) => s.tx.select().from(tasks).where(eq(tasks.status, "todo")));
    expect(open).toHaveLength(0);
    await u.run((s) => respondToMessage(s, user(u.user.id), m.id, "undo", "2026-12-03"));
    expect(await u.run((s) => s.tx.select().from(tasks).where(eq(tasks.status, "todo")))).toHaveLength(extra.length);
  });

  it("silence never ticks it; after 7 days it stays as 'Not sure' and stops asking", async () => {
    const { u, a } = await seed();
    const id = idOf(a);
    const [m] = await ask(u);
    const later = at("2026-12-11", "10:00"); // 11 days late
    await u.run((s) =>
      s.tx
        .update(jarvisMessages)
        .set({ createdAt: new Date(later.getTime() - 8 * 86_400_000) })
        .where(eq(jarvisMessages.id, m.id)),
    );
    expect(isNotSure((await row(u, id)).dueAt, later)).toBe(true);
    expect(await ask(u, later)).toEqual([]);
    const after = await u.run((s) => s.tx.select().from(jarvisMessages).where(eq(jarvisMessages.id, m.id)));
    expect(after[0].status).toBe("dismissed");
    const still = await row(u, id);
    expect(still.status).toBe("todo");
    expect(still.completedAt).toBeNull();
  });

  it("the Money lock changes nothing: the answers work and the card is not a money card", async () => {
    const prefs: UserPreferences = { moneyLock: { enabled: true, idleMinutes: 5 } } as UserPreferences;
    const { u, a } = await seed();
    const [m] = await ask(u, NOW, prefs);
    expect(toCard(m, TZ, { moneyLocked: true }).money).toBe(false);
    await answer(u, m.id, "Yes, done", prefs);
    expect((await row(u, idOf(a))).status).toBe("done");
  });
});

describe("a card that has gone stale", () => {
  it("leaves the item alone when its due day changed since the card, or the card was dismissed", async () => {
    const { u, a } = await seed();
    const id = idOf(a);
    const [m] = await ask(u);
    await u.run((s) =>
      s.tx
        .update(assignments)
        .set({ dueAt: at("2026-12-20") })
        .where(eq(assignments.id, id)),
    );
    const r = await answer(u, m.id, "Yes, done");
    expect(r.text).toMatch(/changed since/);
    expect((await row(u, id)).status).toBe("todo");
    await u.run((s) => s.tx.update(jarvisMessages).set({ status: "dismissed" }).where(eq(jarvisMessages.id, m.id)));
    expect((await answer(u, m.id, "Yes, done")).text).toMatch(/changed since/);
    expect((await row(u, id)).status).toBe("todo");
  });

  it("Undo of 'Yes, done' restores the earlier status; Undo of 'Drop it' says so when the trash entry is gone", async () => {
    const { u, a } = await seed();
    const id = idOf(a);
    await u.run((s) => s.tx.update(assignments).set({ status: "in_progress" }).where(eq(assignments.id, id)));
    const [m] = await ask(u);
    await answer(u, m.id, "Yes, done");
    await u.run((s) => respondToMessage(s, user(u.user.id), m.id, "undo", "2026-12-03"));
    expect((await row(u, id)).status).toBe("in_progress");
    const b = await seed();
    const [m2] = await ask(b.u);
    await answer(b.u, m2.id, "Drop it");
    await b.u.run((s) => s.tx.delete(trash));
    await expect(b.u.run((s) => respondToMessage(s, user(b.u.user.id), m2.id, "undo", "2026-12-03"))).rejects.toThrow(/no longer in the trash/);
  });
});

describe("a handed-in email", () => {
  const canvas = "notifications@instructure.com";
  const mails = (u: Awaited<ReturnType<typeof makeUser>>) => u.run((s) => s.tx.select().from(jarvisMessages).where(eq(jarvisMessages.kind, "submission_seen")));

  it("exactly one match asks 'Tick it?' and never ticks by itself; one tap ticks", async () => {
    const { u, a } = await seed();
    expect(await u.run((s) => askAboutSubmission(s, TZ, canvas, "Submission Received: Lab report 3, BIO 110: Intro to Biology"))).toBe(true);
    const [m] = await mails(u);
    expect(m.title).toBe("Looks like you handed in Lab report 3");
    expect((await row(u, idOf(a))).status).toBe("todo");
    await answer(u, m.id, "Yes, tick it");
    expect((await row(u, idOf(a))).status).toBe("done");
  });

  it("'Not yet' changes nothing", async () => {
    const { u, a } = await seed();
    await u.run((s) => askAboutSubmission(s, TZ, "no-reply@gradescope.com", "Successfully submitted Lab report 3 for BIO 110"));
    const [m] = await mails(u);
    await answer(u, m.id, "Not yet");
    expect((await row(u, idOf(a))).status).toBe("todo");
  });

  it("no match, two matches, a wrong class or a sender that isn't the school tool: no question", async () => {
    const { u, bio } = await seed();
    const ask1 = (from: string, subject: string) => u.run((s) => askAboutSubmission(s, TZ, from, subject));
    expect(await ask1(canvas, "Submission Received: Poster, BIO 110")).toBe(false); // zero
    expect(await ask1(canvas, "Submission Received: Lab report 3, ART 200")).toBe(false); // wrong class
    expect(await ask1(canvas, "Submission Received: Lab report 3")).toBe(false); // no class named
    expect(await ask1("notifications@instructure.com.evil.io", "Submission Received: Lab report 3, BIO 110")).toBe(false);
    expect(await ask1("someone@gmail.com", "Submission Received: Lab report 3, BIO 110")).toBe(false);
    await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "Lab Report 3", dueDate: "2026-12-10" }));
    expect(await ask1(canvas, "Submission Received: Lab report 3, BIO 110")).toBe(false); // two
    expect(await mails(u)).toHaveLength(0);
  });

  it("only the school tool's own domains are read", () => {
    expect(parseSubmission("x@evilinstructure.com", "Submission Received: A, B")).toBeNull();
    expect(parseSubmission("x@school.instructure.com", "Submission Received: A, B")).toBeNull();
    expect(parseSubmission("x@notifications.instructure.com", "Submission Received: A, B")).not.toBeNull();
  });
});
