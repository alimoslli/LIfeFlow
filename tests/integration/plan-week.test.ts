import { afterAll, describe, expect, it } from "vitest";
import { localToInstant } from "@/lib/dates";
import { closeDb } from "@/server/db/client";
import { createEvent, listEventsInRange } from "@/server/services/calendar";
import { bookWeekPlan, plannerOnFor, planWeek } from "@/server/services/planner/week";
import { createAssignment, createCourse } from "@/server/services/school";
import { createEmployer, createShift } from "@/server/services/work";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

// Plan my week (owner's yes, 2026-12-03; ADR 0038): from the person's real records, read only until a yes.
const NOW = localToInstant("2026-12-07", "08:00", TZ); // a Monday morning

describe("plan my week", () => {
  it("lays out sessions around classes and shifts, before each deadline, and books only what's still free", async () => {
    const { run } = await makeUser("Week Planner");
    const ids = await run(async (s) => {
      const bio = await createCourse(s, { name: "Biology", code: "BIO 101" });
      const eng = await createCourse(s, { name: "English", code: "ENG 102" });
      await createEvent(s, TZ, { title: "BIO lecture", date: "2026-12-07", startTime: "10:00", endTime: "12:00", kind: "class", courseId: bio.id });
      const job = await createEmployer(s, { name: "Campus Coffee", position: "Barista", hourlyRateCents: 1500 });
      await createShift(s, TZ, { employerId: job.id, date: "2026-12-08", startTime: "17:00", endTime: "22:00" });
      const exam = await createAssignment(s, TZ, { courseId: bio.id, title: "Midterm", kind: "exam", dueDate: "2026-12-10", dueTime: "10:00" });
      const essay = await createAssignment(s, TZ, { courseId: eng.id, title: "Essay draft", kind: "assignment", dueDate: "2026-12-11", dueTime: "23:59" });
      return { exam: exam.assignment.id, essay: essay.assignment.id };
    });
    const plan = await run((s) => planWeek(s, TZ, NOW));
    expect(plan.short).toEqual([]);
    expect(plan.gives).toBeNull();
    const forExam = plan.blocks.filter((b) => b.workId === ids.exam);
    const forEssay = plan.blocks.filter((b) => b.workId === ids.essay);
    expect(forExam.reduce((m, b) => m + b.minutes, 0)).toBeGreaterThanOrEqual(180);
    expect(forEssay.reduce((m, b) => m + b.minutes, 0)).toBeGreaterThanOrEqual(240);
    expect(forExam.every((b) => b.date < "2026-12-10")).toBe(true);
    expect(forExam[0].title).toBe("Study for BIO 101 exam");
    expect(forEssay[0].title).toBe("Work on Essay draft");
    // never on top of the lecture or the shift
    for (const b of plan.blocks) {
      if (b.date === "2026-12-07") expect(b.end <= "10:00" || b.start >= "12:00").toBe(true);
      if (b.date === "2026-12-08") expect(b.end <= "17:00").toBe(true);
    }

    // a yes books them as study events; a session whose time was taken since is skipped and said
    const first = plan.blocks[0];
    await run((s) => createEvent(s, TZ, { title: "Dentist", date: first.date, startTime: first.start, endTime: first.end, kind: "appointment" }));
    const booked = await run((s) => bookWeekPlan(s, TZ, NOW, plan.blocks));
    expect(booked.created.length).toBe(plan.blocks.length - 1);
    expect(booked.skipped).toEqual([{ title: first.title, why: "that time isn't free any more" }]);
    const events = await run((s) => listEventsInRange(s, TZ, "2026-12-07", "2026-12-13"));
    expect(events.filter((e) => e.kind === "study").length).toBe(booked.created.length);

    // planned again, the booked study counts: nothing more is needed
    const again = await run((s) => planWeek(s, TZ, NOW));
    expect(again.blocks.filter((b) => b.workId === ids.essay)).toEqual([]);
    expect(again.covered).toContain("Work on Essay draft");
  });

  it("says which shift would have to move when the week can't hold the work", async () => {
    const { run } = await makeUser("Tight Week");
    await run(async (s) => {
      const c = await createCourse(s, { name: "History", code: "HIS 200" });
      // Monday is full; Tuesday has classes until 5 and a shift after it; the paper is due Wednesday noon
      await createEvent(s, TZ, { title: "Lab day", date: "2026-12-07", startTime: "08:00", endTime: "22:00", kind: "class", courseId: c.id });
      await createEvent(s, TZ, { title: "Seminar", date: "2026-12-08", startTime: "09:00", endTime: "17:00", kind: "class", courseId: c.id });
      const job = await createEmployer(s, { name: "Target", position: "Cashier", hourlyRateCents: 1600 });
      await createShift(s, TZ, { employerId: job.id, date: "2026-12-08", startTime: "17:00", endTime: "22:00" });
      await createAssignment(s, TZ, { courseId: c.id, title: "Research paper", kind: "assignment", dueDate: "2026-12-09", dueTime: "12:00" });
    });
    const plan = await run((s) => planWeek(s, TZ, NOW));
    expect(plan.short.map((x) => x.title)).toEqual(["Work on Research paper"]);
    expect(plan.gives).toEqual({ rule: "shift_moves", shift: expect.stringContaining("Target"), when: "Tuesday at 5 PM" });
  });

  it("refuses to book someone else's work", async () => {
    const a = await makeUser("Planner A");
    const b = await makeUser("Planner B");
    const theirs = await a.run(async (s) => {
      const c = await createCourse(s, { name: "Math", code: "MAT 1" });
      return (await createAssignment(s, TZ, { courseId: c.id, title: "Set 4", kind: "assignment", dueDate: "2026-12-10", dueTime: "23:59" })).assignment.id;
    });
    await expect(b.run((s) => bookWeekPlan(s, TZ, NOW, [{ workId: theirs, date: "2026-12-08", start: "09:00", end: "10:00" }]))).rejects.toThrow();
  });

  it("is on only for the owner's own accounts until it's switched on for everyone", async () => {
    const { user, run } = await makeUser("Planner Gate");
    const before = { admins: process.env.ADMIN_EMAILS, on: process.env.PLAN_MY_WEEK };
    try {
      delete process.env.PLAN_MY_WEEK;
      process.env.ADMIN_EMAILS = "someone-else@test.local";
      expect(await run((s) => plannerOnFor(s))).toBe(false);
      process.env.ADMIN_EMAILS = `someone-else@test.local, ${user.email.toUpperCase()}`;
      expect(await run((s) => plannerOnFor(s))).toBe(true);
      process.env.ADMIN_EMAILS = "";
      process.env.PLAN_MY_WEEK = "on";
      expect(await run((s) => plannerOnFor(s))).toBe(true);
    } finally {
      if (before.admins === undefined) delete process.env.ADMIN_EMAILS;
      else process.env.ADMIN_EMAILS = before.admins;
      if (before.on === undefined) delete process.env.PLAN_MY_WEEK;
      else process.env.PLAN_MY_WEEK = before.on;
    }
  });
});
