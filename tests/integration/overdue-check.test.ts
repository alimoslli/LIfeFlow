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
import { connectCanvas, syncCanvas } from "@/server/integrations/canvas";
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

  it("a batch answers one thing per tap: nothing else changes, the rest stay on the card, Undo brings the thing back", async () => {
    const { u, a } = await seed({ many: true });
    const [m] = await ask(u);
    const choices = (m.action as { choices: string[] }).choices;
    expect(choices).toHaveLength(9);
    const open = () => u.run((s) => s.tx.select().from(tasks).where(eq(tasks.status, "todo")));
    await answer(u, m.id, "Done: Email Dr. Lee");
    expect(await open()).toHaveLength(1); // only that one was ticked
    expect((await row(u, idOf(a))).status).toBe("todo");
    const mid = (await u.run((s) => s.tx.select().from(jarvisMessages).where(eq(jarvisMessages.id, m.id))))[0];
    expect(mid.status).toBe("new");
    expect((mid.action as { choices: string[] }).choices).toHaveLength(6);
    expect(toCard(mid, TZ).undoable).toBe(true);
    await answer(u, m.id, "Drop: Return library book");
    expect(await open()).toHaveLength(0);
    await answer(u, m.id, "Tomorrow: Lab report 3");
    const done = (await u.run((s) => s.tx.select().from(jarvisMessages).where(eq(jarvisMessages.id, m.id))))[0];
    expect(done.status).toBe("done");
    await u.run((s) => respondToMessage(s, user(u.user.id), m.id, "undo", "2026-12-03"));
    const back = (await u.run((s) => s.tx.select().from(jarvisMessages).where(eq(jarvisMessages.id, m.id))))[0];
    expect(back.status).toBe("new");
    expect((back.action as { items: unknown[] }).items).toHaveLength(1);
  });

  it("Undo of a repeating to-do's tick also removes the next copy", async () => {
    const { u } = await seed();
    const t = await u.run((s) => createTask(s, TZ, { title: "Water plants", dueDate: "2026-11-29", dueTime: "09:00", repeat: "weekly" }));
    const [m] = await ask(u);
    const choices = (m.action as { choices: string[] }).choices;
    const label = choices.find((c) => c.startsWith("Done: Water"))!;
    await answer(u, m.id, label);
    const count = () => u.run((s) => s.tx.select().from(tasks).where(eq(tasks.title, "Water plants")));
    expect(await count()).toHaveLength(2);
    await u.run((s) => respondToMessage(s, user(u.user.id), m.id, "undo", "2026-12-03"));
    const left = await count();
    expect(left).toHaveLength(1);
    expect(left[0].id).toBe((t as { id: string }).id);
    expect(left[0].status).toBe("todo");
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

describe("a Canvas sync never undoes the person's answer", () => {
  const BASE = "https://canvas.state.edu";
  const TOKEN = "1234~abcdefghijklmnopqrstuvwxyz";
  const canvasFetch = (due: string) =>
    (async (url: string) => {
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url.endsWith("/api/v1/users/self")) return json({ name: "Sam" });
      if (url.includes("/api/v1/courses?")) return json([{ id: 101, name: "Biology II", course_code: "BIO 202" }]);
      if (url.includes("/courses/101/assignments"))
        return json([
          { id: 1, name: "Midterm Exam", due_at: due, published: true },
          { id: 3, name: "Lab 4", due_at: due, published: true },
        ]);
      return new Response("[]", { status: 404 });
    }) as unknown as typeof fetch;

  it("'Drop it' stays dropped and 'Still on it' keeps their day, across syncs; Undo of the move forgets it", async () => {
    const u = await makeUser();
    const f = canvasFetch("2026-11-30T23:59:00Z");
    await u.run((s) => connectCanvas(s, "canvas.state.edu", TOKEN, f));
    await u.run((s) => syncCanvas(s, f));
    const [m] = await ask(u);
    await answer(u, m.id, "Drop: Midterm Exam");
    await answer(u, m.id, "Tomorrow: Lab 4");
    const all = () => u.run((s) => s.tx.select().from(assignments));
    const lab = (await all()).find((x) => x.title === "Lab 4")!;
    await u.run((s) => syncCanvas(s, f)); // Canvas still says: both due on the 30th
    const after = await all();
    expect(after.map((x) => x.title)).toEqual(["Lab 4"]); // not made again, no second copy
    expect(after[0].dueAt!.getTime()).toBe(lab.dueAt!.getTime()); // their day kept
    expect(after[0].dueAt!.getTime()).toBeGreaterThan(NOW.getTime());
    // Undo of the move forgets that too: Canvas's day is back on the next sync, and the dropped one is still gone
    await u.run((s) => respondToMessage(s, user(u.user.id), m.id, "undo", "2026-12-03"));
    await u.run((s) => syncCanvas(s, f));
    const end = await all();
    expect(end.map((x) => x.title)).toEqual(["Lab 4"]);
    expect(end[0].dueAt!.toISOString()).toBe("2026-11-30T23:59:00.000Z");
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
