import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb } from "@/server/db/client";
import { calendarEvents, lifeMilestones, personalGoals, recurringItems, tasks, trash } from "@/server/db/schema";
import { createEvent } from "@/server/services/calendar";
import { createRecurring } from "@/server/services/finance/planning";
import { createMilestone } from "@/server/services/milestones";
import { createPersonalGoal } from "@/server/services/personal-goals";
import { createTask } from "@/server/services/tasks";
import { undoAdded } from "@/server/services/undo-add";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

describe("undo of something just added from the add sheet", () => {
  it("removes a to-do for real: gone from the list and not left in the trash", async () => {
    const { run } = await makeUser();
    const t = await run((s) => createTask(s, TZ, { title: "Lab report" }));
    await run((s) => undoAdded(s, "task", t.id));
    expect(await run((s) => s.tx.select().from(tasks).where(eq(tasks.id, t.id)))).toHaveLength(0);
    expect(await run((s) => s.tx.select().from(trash))).toHaveLength(0);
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
    expect(await run((s) => s.tx.select().from(recurringItems))).toHaveLength(0);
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
