import { afterAll, describe, expect, it } from "vitest";
import { closeDb } from "@/server/db/client";
import { getAgenda } from "@/server/services/calendar";
import { pinToSky, undoPin } from "@/server/services/screen-pin";
import { createCourse, listAssignments, listCourses } from "@/server/services/school";
import { listTasks } from "@/server/services/tasks";
import { createEmployer, listEmployers, listShifts } from "@/server/services/work";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

// Wednesday 8 AM in New York.
const NOW = new Date("2026-12-02T13:00:00Z");
const CARD = {
  classes: [],
  jobs: [
    {
      name: "Campus Coffee",
      // a pay rate sneaking in with the rows is never saved (the reader never reads pay, and this card never sets it)
      hourlyRateCents: 1800,
      weekly: [],
      shifts: [
        { date: "2026-12-03", startTime: "16:00", endTime: "21:00" },
        { date: "2026-12-05", startTime: "09:00", endTime: "15:00" },
      ],
    },
  ],
  deadlines: [
    { title: "Lab report", courseName: "BIO 110", kind: "lab" as const, dueDate: "2026-12-04", dueTime: "23:59" },
    { title: "Reflection", courseName: null, kind: "assignment" as const, dueDate: "2026-12-06", dueTime: null },
    { title: "Quiz 4", courseName: "CHEM 201", kind: "quiz" as const, dueDate: "2026-12-07", dueTime: "09:00" },
  ],
};

describe("Put them on my sky", () => {
  it("saves shifts, an assignment when its course is one they have, and a to-do otherwise; never a pay rate", async () => {
    const { run } = await makeUser();
    await run((s) => createCourse(s, { name: "BIO 110" }));
    const r = await run((s) => pinToSky(s, TZ, CARD, { now: NOW }));
    expect(r).toMatchObject({ shifts: 2, assignments: 1, todos: 2, jobs: 1, message: "Added 2 shifts and 1 assignment and 2 to-dos." });

    const shifts = await run((s) => listShifts(s, TZ, "2026-12-01", "2026-12-31"));
    expect(shifts).toHaveLength(2);
    const [job] = await run((s) => listEmployers(s));
    expect(job.hourlyRateCents ?? null).toBeNull();

    const assignments = await run((s) => listAssignments(s, TZ, { view: "all" }));
    expect(assignments.map((a) => a.title)).toEqual(["Lab report"]);
    const todos = await run((s) => listTasks(s));
    // an unknown course is never guessed: it becomes a to-do with the course in its title
    expect(todos.map((t) => t.title).sort()).toEqual(["CHEM 201: Quiz 4", "Reflection"]);
    // and the course the picture named but they don't have was not invented
    expect((await run((s) => listCourses(s))).map((c) => c.name)).toEqual(["BIO 110"]);
  });

  it("is safe to send twice: the second time says they are already there", async () => {
    const { run } = await makeUser();
    await run((s) => pinToSky(s, TZ, { jobs: CARD.jobs }, { now: NOW }));
    await expect(run((s) => pinToSky(s, TZ, { jobs: CARD.jobs }, { now: NOW }))).rejects.toThrow(/already on your sky/);
  });

  it("refuses an empty card", async () => {
    const { run } = await makeUser();
    await expect(run((s) => pinToSky(s, TZ, {}, { now: NOW }))).rejects.toThrow(/at least one/);
  });

  it("Undo removes exactly what the save added and nothing they already had", async () => {
    const { run } = await makeUser();
    const mine = await run((s) => createEmployer(s, { name: "Library", payType: "hourly" }));
    await run((s) => createCourse(s, { name: "BIO 110" }));
    const before = await run((s) => getAgenda(s, TZ, "2026-12-01", "2026-12-31", { now: NOW }));
    const r = await run((s) => pinToSky(s, TZ, CARD, { now: NOW }));
    expect(r.undo.shifts).toHaveLength(2);
    expect(r.undo.employers).toHaveLength(1); // Campus Coffee was new; Library was theirs and is not in the list
    expect(r.undo.employers).not.toContain(mine.id);

    const undone = await run((s) => undoPin(s, r.undo));
    expect(undone.removed).toMatchObject({ shifts: 2, assignments: 1, tasks: 2 });
    expect(await run((s) => listShifts(s, TZ, "2026-12-01", "2026-12-31"))).toHaveLength(0);
    expect(await run((s) => listAssignments(s, TZ, { view: "all" }))).toHaveLength(0);
    expect(await run((s) => listTasks(s))).toHaveLength(0);
    expect((await run((s) => listEmployers(s))).map((e) => e.name)).toEqual(["Library"]);
    expect((await run((s) => listCourses(s))).map((c) => c.name)).toEqual(["BIO 110"]);
    const after = await run((s) => getAgenda(s, TZ, "2026-12-01", "2026-12-31", { now: NOW }));
    expect(after.length).toBe(before.length);
    // a second Undo has nothing left to take back
    await expect(run((s) => undoPin(s, r.undo))).rejects.toThrow(/nothing to take back/);
  });

  it("keeps a to-do they have already ticked when Undo runs", async () => {
    const { run } = await makeUser();
    const r = await run((s) => pinToSky(s, TZ, { deadlines: [CARD.deadlines[1]] }, { now: NOW }));
    const [todo] = await run((s) => listTasks(s));
    await run((s) => s.tx.execute(`update tasks set status = 'done', updated_at = now() + interval '5 seconds' where id = '${todo.id}'` as never));
    await expect(run((s) => undoPin(s, r.undo))).rejects.toThrow(/nothing to take back/);
    expect(await run((s) => listTasks(s, { status: "done" } as never))).toHaveLength(1);
  });

  it("another person's undo can't touch these rows (row-level security)", async () => {
    const a = await makeUser("A");
    const b = await makeUser("B");
    const r = await a.run((s) => pinToSky(s, TZ, { jobs: CARD.jobs, deadlines: [CARD.deadlines[1]] }, { now: NOW }));
    await expect(b.run((s) => undoPin(s, r.undo))).rejects.toThrow(/nothing to take back/);
    expect(await a.run((s) => listShifts(s, TZ, "2026-12-01", "2026-12-31"))).toHaveLength(2);
    expect(await a.run((s) => listTasks(s))).toHaveLength(1);
  });
});
