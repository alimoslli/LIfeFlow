import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { localToInstant } from "@/lib/dates";
import { closeDb } from "@/server/db/client";
import { calendarEvents, skyRewards } from "@/server/db/schema";
import { listDue, openDueCount, withoutRepeats, inDueView, type DueItem } from "@/server/services/due";
import { toggleHandIn } from "@/server/services/calendar";
import { createAssignment, createCourse, updateAssignment } from "@/server/services/school";
import { createTask, updateTask } from "@/server/services/tasks";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

// "Now" is Wednesday 2026-12-02, 10:00 in New York; the dates below are around it.
const NOW = localToInstant("2026-12-02", "10:00", TZ);

async function seed() {
  const u = await makeUser();
  const bio = await u.run((s) => createCourse(s, { name: "Intro to Biology", code: "BIO 110", color: "#059669" }));
  const art = await u.run((s) => createCourse(s, { name: "Art History", code: "ART 200" }));
  return { u, bio, art };
}

describe("one list of what's due", () => {
  it("holds every source with its class, due time and done state", async () => {
    const { u, bio } = await seed();
    const a = await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "Lab report 3", dueDate: "2026-12-04", dueTime: "23:59" }));
    const t = await u.run((s) => createTask(s, TZ, { title: "Study for the Bio quiz", courseId: bio.id, dueDate: "2026-12-03", dueTime: "18:00" }));
    const free = await u.run((s) => createTask(s, TZ, { title: "Buy a calculator", dueDate: "2026-12-03" }));
    const delivery = await u.run((s) =>
      s.tx
        .insert(calendarEvents)
        .values({
          userId: s.userId,
          title: "Deliver the Rivera gallery",
          startsAt: localToInstant("2026-12-05", "00:00", TZ),
          endsAt: localToInstant("2026-12-05", "23:59", TZ),
          allDay: true,
          kind: "personal",
        })
        .returning(),
    );

    const list = await u.run((s) => listDue(s, TZ, { view: "open", now: NOW }));
    const by = Object.fromEntries(list.map((i) => [i.key, i]));
    expect(list.map((i) => i.key)).toEqual([`task:${t.id}`, `task:${free.id}`, `assignment:${a.assignment.id}`, `event:${delivery[0].id}`]);
    expect(by[`assignment:${a.assignment.id}`]).toMatchObject({
      source: "assignment",
      title: "Lab report 3",
      done: false,
      course: { id: bio.id, code: "BIO 110" },
    });
    expect(by[`task:${t.id}`]).toMatchObject({ source: "task", course: { id: bio.id }, dueAllDay: false });
    expect(by[`task:${free.id}`]).toMatchObject({ source: "task", course: null, dueAllDay: true });
    // an all-day delivery is due by the end of its day, like an assignment with no time
    expect(by[`event:${delivery[0].id}`].dueAt).toEqual(localToInstant("2026-12-05", "23:59", TZ));
    expect(by[`event:${delivery[0].id}`].course).toBeNull();
  });

  it("a class's page gets its to-dos and its assignments, School's Due only what belongs to a class", async () => {
    const { u, bio, art } = await seed();
    await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "Lab report 3", dueDate: "2026-12-04" }));
    await u.run((s) => createTask(s, TZ, { title: "Study for the Bio quiz", courseId: bio.id, dueDate: "2026-12-03" }));
    await u.run((s) => createAssignment(s, TZ, { courseId: art.id, title: "Essay", dueDate: "2026-12-06" }));
    await u.run((s) => createTask(s, TZ, { title: "Call the dentist", dueDate: "2026-12-03" }));

    const inBio = await u.run((s) => listDue(s, TZ, { view: "upcoming", courseId: bio.id, now: NOW }));
    expect(inBio.map((i) => i.title)).toEqual(["Study for the Bio quiz", "Lab report 3"]);
    const school = await u.run((s) => listDue(s, TZ, { view: "next7", onlyWithClass: true, now: NOW }));
    expect(school.map((i) => i.title)).toEqual(["Study for the Bio quiz", "Lab report 3", "Essay"]);
    expect(school.every((i) => i.course)).toBe(true);
  });

  it("shows one thing once, even when a to-do says what an assignment says", async () => {
    const { u, bio, art } = await seed();
    const a = await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "Lab Report 3", dueDate: "2026-12-04", dueTime: "23:59" }));
    // the same words and day with no class, and again in the same class: both are the assignment
    await u.run((s) => createTask(s, TZ, { title: "lab report 3", dueDate: "2026-12-04" }));
    await u.run((s) => createTask(s, TZ, { title: "Lab report 3", courseId: bio.id, dueDate: "2026-12-04" }));
    // another class, another day, or no due date is another thing
    await u.run((s) => createTask(s, TZ, { title: "Lab report 3", courseId: art.id, dueDate: "2026-12-04" }));
    await u.run((s) => createTask(s, TZ, { title: "Lab report 3", dueDate: "2026-12-05" }));
    await u.run((s) => createTask(s, TZ, { title: "Lab report 3" }));

    const list = await u.run((s) => listDue(s, TZ, { view: "open", now: NOW }));
    expect(list.filter((i) => i.source === "assignment")).toHaveLength(1);
    expect(list.filter((i) => i.source === "task").map((i) => [i.course?.id ?? null, i.dueAt ? "dated" : "none"])).toEqual([
      [art.id, "dated"],
      [null, "dated"],
      [null, "none"],
    ]);
    expect(list.some((i) => i.key === `assignment:${a.assignment.id}`)).toBe(true);
    expect(await u.run((s) => openDueCount(s, TZ, NOW))).toBe(4);
  });

  it("a done copy and an open one are two things, and a delivery that repeats an assignment is not shown twice", async () => {
    const { u, bio } = await seed();
    const a = await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "Poster", dueDate: "2026-12-04" }));
    await u.run((s) => updateAssignment(s, TZ, a.assignment.id, { status: "done" }));
    const open = await u.run((s) => createTask(s, TZ, { title: "Poster", courseId: bio.id, dueDate: "2026-12-04" }));
    await u.run((s) =>
      s.tx.insert(calendarEvents).values({
        userId: s.userId,
        title: "Poster due",
        startsAt: localToInstant("2026-12-04", "00:00", TZ),
        endsAt: localToInstant("2026-12-04", "23:59", TZ),
        allDay: true,
        courseId: bio.id,
      }),
    );
    const list = await u.run((s) => listDue(s, TZ, { view: "all", now: NOW }));
    expect(list.map((i) => [i.source, i.done])).toEqual(
      expect.arrayContaining([
        ["assignment", true],
        ["task", false],
        ["event", false],
      ]),
    );
    expect(list.filter((i) => i.key === `task:${open.id}`)).toHaveLength(1);
  });

  it("only a delivery that reads as a hand-in counts: not a class, a repeating event, a Canvas event, a birthday or an old one", async () => {
    const { u, bio } = await seed();
    const ev = (title: string, day: string, extra: Partial<typeof calendarEvents.$inferInsert> = {}) =>
      u.run((s) =>
        s.tx
          .insert(calendarEvents)
          .values({ userId: s.userId, title, startsAt: localToInstant(day, "00:00", TZ), endsAt: localToInstant(day, "23:59", TZ), allDay: true, ...extra })
          .returning(),
      );
    const good = await ev("Logo due", "2026-12-03");
    await ev("Mia's birthday", "2026-12-03");
    await ev("Lecture: submit your questions", "2026-12-03", { kind: "class", courseId: bio.id });
    await ev("Weekly report due", "2026-12-03", { recurrence: { freq: "weekly" } });
    await ev("Quiz due", "2026-12-03", { source: "canvas", providerEventId: "x1" });
    await ev("Old delivery", "2026-11-01");
    const list = await u.run((s) => listDue(s, TZ, { view: "open", now: NOW }));
    expect(list.map((i) => i.key)).toEqual([`event:${good[0].id}`]);
  });

  it("a done item is never open, next or due, and shows in Done newest first", async () => {
    const { u, bio } = await seed();
    const a = await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "Reading 4", dueDate: "2026-12-03" }));
    const t = await u.run((s) => createTask(s, TZ, { title: "Flashcards", courseId: bio.id, dueDate: "2026-12-03" }));
    const d = await u.run((s) =>
      s.tx
        .insert(calendarEvents)
        .values({
          userId: s.userId,
          title: "Deliver proofs",
          startsAt: localToInstant("2026-12-03", "00:00", TZ),
          endsAt: localToInstant("2026-12-03", "23:59", TZ),
          allDay: true,
        })
        .returning(),
    );
    await u.run((s) => updateAssignment(s, TZ, a.assignment.id, { status: "done" }));
    await u.run((s) => updateTask(s, TZ, t.id, { status: "done" }));
    await u.run((s) => toggleHandIn(s, d[0].id));

    for (const view of ["open", "today", "next7", "week", "upcoming", "overdue"] as const) {
      expect(await u.run((s) => listDue(s, TZ, { view, now: NOW }))).toEqual([]);
    }
    const done = await u.run((s) => listDue(s, TZ, { view: "completed", now: NOW }));
    expect(done.map((i) => i.source).sort()).toEqual(["assignment", "event", "task"]);
    expect(done.every((i) => i.done)).toBe(true);
    expect(await u.run((s) => openDueCount(s, TZ, NOW))).toBe(0);
  });

  it("ticking from the list's records takes the same stars as before, and takes them back", async () => {
    const { u, bio } = await seed();
    const a = await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "Reading 4", dueDate: "2026-12-03" }));
    const t = await u.run((s) => createTask(s, TZ, { title: "Flashcards", courseId: bio.id, dueDate: "2026-12-03" }));
    expect(await u.run((s) => openDueCount(s, TZ, NOW))).toBe(2);
    const keys = () => u.run((s) => s.tx.select({ key: skyRewards.key }).from(skyRewards).where(eq(skyRewards.userId, s.userId)));
    await u.run((s) => updateAssignment(s, TZ, a.assignment.id, { status: "done" }));
    await u.run((s) => updateTask(s, TZ, t.id, { status: "done" }));
    expect((await keys()).map((k) => k.key).sort()).toEqual([`assignment:${a.assignment.id}`, `task:${t.id}`].sort());
    expect(await u.run((s) => openDueCount(s, TZ, NOW))).toBe(0);
    await u.run((s) => updateTask(s, TZ, t.id, { status: "todo" }));
    expect((await keys()).map((k) => k.key)).toEqual([`assignment:${a.assignment.id}`]);
    expect(await u.run((s) => openDueCount(s, TZ, NOW))).toBe(1);
  });

  it("an open assignment long past due is left out of Overdue, To-dos and the count, but stays on its class's page", async () => {
    const { u, bio } = await seed();
    const old = await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "Last term essay", dueDate: "2026-10-01" }));
    await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "Last week quiz", dueDate: "2026-11-28" }));
    await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "No date yet" }));
    for (const view of ["open", "overdue"] as const) {
      const titles = (await u.run((s) => listDue(s, TZ, { view, now: NOW }))).map((i) => i.title);
      expect(titles).not.toContain("Last term essay");
      expect(titles).toContain("Last week quiz");
    }
    expect((await u.run((s) => listDue(s, TZ, { view: "open", now: NOW }))).map((i) => i.title)).toContain("No date yet");
    expect(await u.run((s) => openDueCount(s, TZ, NOW))).toBe(2);
    const inClass = await u.run((s) => listDue(s, TZ, { view: "overdue", courseId: bio.id, now: NOW }));
    expect(inClass.map((i) => i.title)).toContain("Last term essay");
    // and it can still be ticked there
    await u.run((s) => updateAssignment(s, TZ, old.assignment.id, { status: "done" }));
    expect((await u.run((s) => listDue(s, TZ, { view: "completed", now: NOW }))).map((i) => i.title)).toContain("Last term essay");
  });

  it("sees only the signed-in person's things", async () => {
    const mine = await seed();
    const theirs = await seed();
    await mine.u.run((s) => createTask(s, TZ, { title: "Mine", dueDate: "2026-12-03" }));
    await theirs.u.run((s) => createTask(s, TZ, { title: "Theirs", dueDate: "2026-12-03" }));
    await theirs.u.run((s) => createAssignment(s, TZ, { courseId: theirs.bio.id, title: "Theirs too", dueDate: "2026-12-03" }));
    expect((await mine.u.run((s) => listDue(s, TZ, { view: "all", now: NOW }))).map((i) => i.title)).toEqual(["Mine"]);
    // asking for another person's class returns nothing, not their work
    expect(await mine.u.run((s) => listDue(s, TZ, { view: "all", courseId: theirs.bio.id, now: NOW }))).toEqual([]);
    expect(await mine.u.run((s) => openDueCount(s, TZ, NOW))).toBe(1);
  });

  it("uses the person's day: 11:30 PM in New York is still today, though it is already tomorrow in UTC", async () => {
    const { u, bio } = await seed();
    await u.run((s) => createAssignment(s, TZ, { courseId: bio.id, title: "Late night", dueDate: "2026-12-02", dueTime: "23:30" }));
    await u.run((s) => createTask(s, TZ, { title: "After midnight", courseId: bio.id, dueDate: "2026-12-03", dueTime: "00:15" }));
    const today = await u.run((s) => listDue(s, TZ, { view: "today", now: NOW }));
    expect(today.map((i) => i.title)).toEqual(["Late night"]);
    const tomorrowMorning = localToInstant("2026-12-03", "00:30", TZ);
    expect((await u.run((s) => listDue(s, TZ, { view: "overdue", now: tomorrowMorning }))).map((i) => i.title)).toEqual(["Late night", "After midnight"]);
    expect((await u.run((s) => listDue(s, TZ, { view: "today", now: tomorrowMorning }))).map((i) => i.title)).toEqual(["After midnight"]);
  });
});

describe("the windows and repeats, without a database", () => {
  const at = (day: string, time = "12:00") => localToInstant(day, time, TZ);
  it("matches School's windows", () => {
    expect(inDueView("next7", false, at("2026-12-09"), TZ, NOW)).toBe(true);
    expect(inDueView("next7", false, at("2026-12-10"), TZ, NOW)).toBe(false);
    expect(inDueView("upcoming", false, at("2026-12-02", "09:00"), TZ, NOW)).toBe(false);
    expect(inDueView("overdue", false, null, TZ, NOW)).toBe(false);
    expect(inDueView("open", false, null, TZ, NOW)).toBe(true);
    expect(inDueView("open", true, at("2026-12-03"), TZ, NOW)).toBe(false);
    expect(inDueView("completed", true, null, TZ, NOW)).toBe(true);
  });
  it("keeps the first of the same thing, by the order assignment, to-do, delivery", () => {
    const item = (source: DueItem["source"], course: string | null): DueItem => ({
      key: `${source}:1`,
      source,
      id: "1",
      title: "Essay",
      dueAt: at("2026-12-04"),
      dueAllDay: false,
      done: false,
      completedAt: null,
      course: course ? { id: course, name: "x", code: null, color: null } : null,
    });
    expect(withoutRepeats([item("event", null), item("task", "c1"), item("assignment", "c1")], TZ).map((i) => i.source)).toEqual(["assignment"]);
  });
});
