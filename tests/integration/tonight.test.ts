import { afterAll, describe, expect, it } from "vitest";
import { closeDb } from "@/server/db/client";
import { createManualAccount } from "@/server/services/finance/accounts";
import { createEvent } from "@/server/services/calendar";
import { createAssignment, createCourse, updateAssignment } from "@/server/services/school";
import { createTask } from "@/server/services/tasks";
import { tonight } from "@/server/services/tonight";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

describe("tonight: the next 24 hours from the person's own records", () => {
  it("lists what is due, takes the free hours down by what's booked, and shows what a plan costs", async () => {
    const { run } = await makeUser();
    // Thursday 6 PM in New York.
    const now = new Date("2026-11-12T23:00:00Z");
    await run(async (s) => {
      await createManualAccount(s, { name: "Checking", type: "depository", subtype: "checking", currentBalanceCents: 4100 });
      await createTask(s, TZ, { title: "Email Prof. Lee", dueDate: "2026-11-12", dueTime: "21:00" });
    });
    const r = await run((s) => tonight(s, TZ, now, { includeMoney: true, plan: { label: "dinner out", spendCents: 2500, hours: 3 } }));
    expect(r.due.map((d) => d.what)).toEqual(["Email Prof. Lee"]);
    expect(r.freeMinutes).toBe(5 * 60); // 6 PM to 11 PM, nothing booked
    expect(r.cash).toMatchObject({ cashCents: 4100 });
    expect(r.tradeoff).toMatchObject({
      label: "dinner out",
      freeMinutesAfter: 2 * 60,
      overFreeTime: false,
      leftAfterBillsAfterCents: 1600,
      wouldDipBelowZero: false,
      itemsStillDue: 1,
    });
    // The same plan that doesn't fit says so.
    const big = await run((s) => tonight(s, TZ, now, { includeMoney: true, plan: { spendCents: 9000, hours: 6 } }));
    expect(big.tradeoff).toMatchObject({ overFreeTime: true, wouldDipBelowZero: true });
  });

  it("leaves money out when it is locked, and states what it assumes", async () => {
    const { run } = await makeUser();
    const r = await run((s) => tonight(s, TZ, new Date("2026-11-12T23:00:00Z"), { includeMoney: false, plan: { spendCents: 2500 } }));
    expect(r.cash).toBeNull();
    expect(r.tradeoff?.leftAfterBillsAfterCents).toBeNull();
    expect(r.assumes).toMatch(/Money is locked/);
    expect(r.assumes).toMatch(/23:00/);
  });
});

describe("tonight at 9:38 PM: exact phrases, plans are plans, and the best move is real work", () => {
  // Thursday 9:38 PM in New York.
  const now = new Date("2026-11-13T02:38:00Z");
  type Run = Awaited<ReturnType<typeof makeUser>>["run"];
  const seed = async (run: Run, extra: (s: Parameters<Parameters<Run>[0]>[0], courseId: string) => Promise<unknown>) =>
    run(async (s) => {
      const c = await createCourse(s, { name: "Business Law", code: "BLAW 301" });
      await createEvent(s, TZ, { title: "Anthropology study", date: "2026-11-12", startTime: "21:30", endTime: "22:00", kind: "study" });
      await extra(s, c.id);
    });

  it("says 1 hour 22 minutes until 11 PM, the study block as a plan, and a real assignment as the best move", async () => {
    const { run } = await makeUser();
    await seed(run, (s, courseId) => createAssignment(s, TZ, { courseId, title: "Case brief 4", dueDate: "2026-11-12", dueTime: "23:59" }));
    const r = await run((s) => tonight(s, TZ, now, { includeMoney: false }));
    expect(r.say.window).toBe("1 hour 22 minutes until 11 PM, nothing fixed in the way; Anthropology study 9:30 to 10:00 PM is only a plan on the calendar.");
    expect(r.blocks[0].say).toBe("planned: Anthropology study 9:30 to 10:00 PM (on your calendar, not proof you're doing it)");
    expect(r.due[0].say).toBe("Case brief 4 due today 11:59 PM, 2 hours 21 minutes from now");
    expect(r.say.bestMove).toBe("Best move: Case brief 4 due today 11:59 PM, 2 hours 21 minutes from now.");
    expect(r.freeMinutesFixedOnly).toBe(82);
    expect(JSON.stringify(r.say)).not.toMatch(/-\d/);
  });

  it("a presentation entry is asked about, never pushed as the thing to do", async () => {
    const { run } = await makeUser();
    await seed(run, (s, courseId) => createAssignment(s, TZ, { courseId, title: "Final Case Presentations", dueDate: "2026-11-12", dueTime: "23:59" }));
    const r = await run((s) => tonight(s, TZ, now, { includeMoney: false }));
    expect(r.due[0].needsCheck).toBe(true);
    expect(r.due[0].say).toMatch(/ask if anything is left/);
    expect(r.say.bestMove).toMatch(/Ask in one short line whether anything is left for Final Case Presentations; don't tell them to do it/);
  });

  it("a done item is never listed or suggested; with nothing open the move is rest", async () => {
    const { run } = await makeUser();
    await seed(run, async (s, courseId) => {
      const a = await createAssignment(s, TZ, { courseId, title: "Case brief 3", dueDate: "2026-11-12", dueTime: "23:59" });
      await updateAssignment(s, TZ, a.assignment.id, { status: "done" });
    });
    const r = await run((s) => tonight(s, TZ, now, { includeMoney: false }));
    expect(r.due).toEqual([]);
    expect(r.say.bestMove).toMatch(/Rest/);
  });

  it("puts the soonest real deadline first, and a class is fixed, not a plan", async () => {
    const { run } = await makeUser();
    await seed(run, async (s, courseId) => {
      await createAssignment(s, TZ, { courseId, title: "Reading quiz", dueDate: "2026-11-12", dueTime: "23:30" });
      await createTask(s, TZ, { title: "Email Prof. Lee", dueDate: "2026-11-12", dueTime: "22:15" });
      await createEvent(s, TZ, { title: "Evening lab", date: "2026-11-12", startTime: "22:00", endTime: "22:30", kind: "class" });
    });
    const r = await run((s) => tonight(s, TZ, now, { includeMoney: false }));
    expect(r.due.map((d) => d.what)).toEqual(["Email Prof. Lee", "Reading quiz"]);
    expect(r.blocks.find((b) => b.title === "Evening lab")?.say).toBe("fixed: Evening lab 10:00 to 10:30 PM");
    expect(r.say.window).toMatch(/^1 hour 22 minutes until 11 PM, 52 minutes of it not taken by fixed things/);
  });
});
