import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb } from "@/server/db/client";
import { assignments, calendarEvents, courses, lifeMilestones, personalGoals, recurringItems, tasks, trash } from "@/server/db/schema";
import { createEvent } from "@/server/services/calendar";
import { createRecurring } from "@/server/services/finance/planning";
import { createMilestone } from "@/server/services/milestones";
import { createPersonalGoal } from "@/server/services/personal-goals";
import { createAssignment, createCourse } from "@/server/services/school";
import { createTask } from "@/server/services/tasks";
import { restoreFromTrash } from "@/server/services/trash";
import { undoAdded } from "@/server/services/undo-add";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

describe("undo of something just added from the add sheet", () => {
  it("takes a to-do off the list into the trash, where it can still be restored", async () => {
    const { run } = await makeUser();
    const t = await run((s) => createTask(s, TZ, { title: "Lab report" }));
    await run((s) => undoAdded(s, "task", t.id));
    expect(await run((s) => s.tx.select().from(tasks).where(eq(tasks.id, t.id)))).toHaveLength(0);
    const [tr] = await run((s) => s.tx.select().from(trash));
    await run((s) => restoreFromTrash(s, tr.id));
    expect(await run((s) => s.tx.select().from(tasks).where(eq(tasks.id, t.id)))).toHaveLength(1);
  });

  it("refuses a row that is not new: a backdated to-do, goal and bill can't be undone", async () => {
    const { run } = await makeUser();
    const t = await run((s) => createTask(s, TZ, { title: "Old" }));
    const g = await run((s) => createPersonalGoal(s, { title: "Old goal" }));
    const b = await run((s) => createRecurring(s, { name: "Old bill", amountCents: -500, frequency: "monthly", kind: "bill" }));
    const old = new Date(Date.now() - 10 * 60_000);
    await run((s) => s.tx.update(tasks).set({ createdAt: old }));
    await run((s) => s.tx.update(personalGoals).set({ createdAt: old }));
    await run((s) => s.tx.update(recurringItems).set({ createdAt: old }));
    for (const [kind, id] of [
      ["task", t.id],
      ["personal_goal", g.id],
      ["bill", b.id],
    ] as const)
      await expect(run((s) => undoAdded(s, kind, id))).rejects.toThrow(/already settled/);
    expect(await run((s) => s.tx.select().from(tasks))).toHaveLength(1);
    expect(await run((s) => s.tx.select().from(personalGoals))).toHaveLength(1);
    expect((await run((s) => s.tx.select().from(recurringItems)))[0].status).toBe("active");
  });

  it("a new class with its assignment goes to the trash together and is restorable", async () => {
    const { run } = await makeUser();
    const c = await run((s) => createCourse(s, { name: "BIO 110" }));
    await run((s) => createAssignment(s, TZ, { courseId: c.id, title: "Lab 1", kind: "assignment", dueDate: "2026-12-20" }));
    await run((s) => undoAdded(s, "course", c.id));
    expect(await run((s) => s.tx.select().from(courses))).toHaveLength(0);
    expect(await run((s) => s.tx.select().from(assignments))).toHaveLength(0);
    const [tr] = await run((s) => s.tx.select().from(trash));
    await run((s) => restoreFromTrash(s, tr.id));
    expect(await run((s) => s.tx.select().from(courses))).toHaveLength(1);
    expect(await run((s) => s.tx.select().from(assignments))).toHaveLength(1);
  });

  it("removes an event, a goal, a milestone and a bill the same way", async () => {
    const { run } = await makeUser();
    const e = await run((s) => createEvent(s, TZ, { title: "Study", date: "2026-12-08", startTime: "09:00", endTime: "10:00", kind: "personal" }));
    const g = await run((s) => createPersonalGoal(s, { title: "Read 12 books" }));
    const m = await run((s) => createMilestone(s, { title: "First job", category: "personal" }));
    const b = await run((s) => createRecurring(s, { name: "Spotify", amountCents: -1199, frequency: "monthly", kind: "bill" }));
    await run((s) => undoAdded(s, "event", e.id));
    await run((s) => undoAdded(s, "personal_goal", g.id));
    await run((s) => undoAdded(s, "milestone", m.id));
    await run((s) => undoAdded(s, "bill", b.id));
    expect(await run((s) => s.tx.select().from(calendarEvents))).toHaveLength(0);
    expect(await run((s) => s.tx.select().from(personalGoals))).toHaveLength(0);
    expect(await run((s) => s.tx.select().from(lifeMilestones))).toHaveLength(0);
    expect((await run((s) => s.tx.select().from(recurringItems)))[0].status).toBe("cancelled");
  });

  it("never touches another person's record and says so when it is already gone", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const t = await a.run((s) => createTask(s, TZ, { title: "Mine" }));
    await expect(b.run((s) => undoAdded(s, "task", t.id))).rejects.toThrow();
    expect(await a.run((s) => s.tx.select().from(tasks))).toHaveLength(1);
    await a.run((s) => undoAdded(s, "task", t.id));
    await expect(a.run((s) => undoAdded(s, "task", t.id))).rejects.toThrow(/already/i);
  });
});
