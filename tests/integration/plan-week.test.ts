import { afterAll, describe, expect, it } from "vitest";
import { localToInstant } from "@/lib/dates";
import { closeDb } from "@/server/db/client";
import { createEvent, listEventsInRange } from "@/server/services/calendar";
import { bookWeekPlan, planWeek, planWeekToday } from "@/server/services/planner/week";
import { bookedLine } from "@/server/jarvis/tools/plan-week";
import { runJarvisTurn, type JarvisEvent } from "@/server/jarvis/agent";
import { ScriptedProvider, type Responder } from "@/server/jarvis/providers/scripted";
import { decidePendingAction } from "@/server/jarvis/decide";
import { undoChatTools } from "@/server/jarvis/undo";
import type { SessionUser } from "@/server/auth/sessions";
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

  it("Book it books the plan through the confirm, says it in one line, and Undo takes exactly those sessions back", async () => {
    const u = await makeUser("Week Booker");
    const session: SessionUser = { id: u.user.id, email: u.user.email, name: u.user.name, timezone: TZ, accountKind: "standard" };
    const workId = await u.run(async (s) => {
      const eng = await createCourse(s, { name: "English", code: "ENG 102" });
      return (await createAssignment(s, TZ, { courseId: eng.id, title: "Essay draft", kind: "assignment", dueDate: "2026-12-11", dueTime: "23:59" })).assignment
        .id;
    });
    const plan = await u.run((s) => planWeek(s, TZ, NOW));
    const blocks = plan.blocks.map(({ workId, date, start, end }) => ({ workId, date, start, end }));
    expect(blocks.length).toBeGreaterThan(0);
    const events: JarvisEvent[] = [];
    const responder: Responder = ({ step }) => (step === 0 ? { toolCalls: [{ name: "book_week_plan", args: { blocks } }] } : { text: "Here's your week." });
    const prev = process.env.PLAN_MY_WEEK;
    process.env.PLAN_MY_WEEK = "on";
    try {
      const t = await runJarvisTurn({ user: session, text: "Plan my week", provider: new ScriptedProvider(responder), emit: (e) => events.push(e), now: NOW });
      const ask = events.find((e) => e.type === "confirmation") as { actionId: string; callId: string; toolName: string } | undefined;
      expect(ask?.toolName).toBe("book_week_plan");
      // nothing is booked before the tap
      expect(await u.run((s) => listEventsInRange(s, TZ, "2026-12-07", "2026-12-13"))).toHaveLength(0);
      const done = await decidePendingAction(session, ask!.actionId, "confirm", false);
      expect(done.message).toMatch(new RegExp(`^Booked ${blocks.length} study sessions? this week\\. \\w+ \\d{1,2}(:\\d\\d)? (AM|PM) is first\\.$`));
      const booked = await u.run((s) => listEventsInRange(s, TZ, "2026-12-07", "2026-12-13"));
      expect(booked).toHaveLength(blocks.length);
      expect(booked.every((e) => e.title === "Work on Essay draft")).toBe(true);
      // Undo after a confirm: the saved result sits one level down, and it still finds exactly those sessions
      const r = await u.run((s) => undoChatTools(s, t.conversationId, [ask!.callId], new Date()));
      expect(r.eventsRemoved).toBe(blocks.length);
      expect(await u.run((s) => listEventsInRange(s, TZ, "2026-12-07", "2026-12-13"))).toHaveLength(0);
      expect(workId).toBeTruthy();
    } finally {
      if (prev === undefined) delete process.env.PLAN_MY_WEEK;
      else process.env.PLAN_MY_WEEK = prev;
    }
  });

  it("is offered on Today on Sundays only, in their own time zone, and only while it's on", () => {
    const prev = process.env.PLAN_MY_WEEK;
    try {
      process.env.PLAN_MY_WEEK = "on";
      expect(planWeekToday(TZ, localToInstant("2026-12-06", "09:00", TZ))).toBe(true); // a Sunday
      expect(planWeekToday(TZ, localToInstant("2026-12-07", "09:00", TZ))).toBe(false); // Monday
      expect(planWeekToday("Asia/Tokyo", localToInstant("2026-12-05", "23:30", TZ))).toBe(true); // Saturday night here is Sunday in Tokyo
      delete process.env.PLAN_MY_WEEK;
      expect(planWeekToday(TZ, localToInstant("2026-12-06", "09:00", TZ))).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.PLAN_MY_WEEK;
      else process.env.PLAN_MY_WEEK = prev;
    }
  });

  it("says what Book it did from what was really saved", () => {
    expect(bookedLine({ created: [{ start: "2026-12-09 16:00" }, { start: "2026-12-07 13:30" }], skipped: [] })).toBe(
      "Booked 2 study sessions this week. Monday 1:30 PM is first.",
    );
    expect(bookedLine({ created: [{ start: "2026-12-08 09:00" }], skipped: [{}] })).toBe(
      "Booked 1 study session this week. Tuesday 9 AM is first. 1 didn't fit any more.",
    );
    expect(bookedLine({ created: [], skipped: [{}] })).toBe("Nothing booked: those times aren't free any more.");
  });
});
