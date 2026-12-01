import { afterAll, describe, expect, it } from "vitest";
import { localToInstant } from "@/lib/dates";
import { closeDb } from "@/server/db/client";
import type { UserScope } from "@/server/db/with-user";
import { createEvent } from "@/server/services/calendar";
import { answerSetupAsk } from "@/server/services/setup-questions";
import { createAssignment, createCourse } from "@/server/services/school";
import { createTask } from "@/server/services/tasks";
import { runProactive } from "@/server/services/proactive/engine";
import { respondToMessage } from "@/server/services/proactive/respond";
import { makeUser, TZ } from "../helpers";

// First run, frame 7 (owner's yes, 2026-12-01): an answer said in the first minute ("Thursdays pile up") is used later, when
// tomorrow really is that day and really is full, with one fix and Undo. Never from a guess.

afterAll(closeDb);

/** Wednesday Nov 18, 2026, 7 PM in New York: tomorrow is Thursday the 19th. */
const NOW = localToInstant("2026-11-18", "19:00", TZ);

async function fullThursday(s: UserScope, opts: { todo?: boolean } = {}) {
  const c = await createCourse(s, { name: "Biology", code: "BIO 101" });
  await createEvent(s, TZ, { title: "Bio lab", date: "2026-11-19", startTime: "13:00", endTime: "16:00", kind: "class" });
  await createEvent(s, TZ, { title: "Target shift", date: "2026-11-19", startTime: "16:30", endTime: "20:00", kind: "work" });
  await createAssignment(s, TZ, { courseId: c.id, title: "Quiz 4", kind: "quiz", dueDate: "2026-11-19", dueTime: "21:00" });
  if (opts.todo) await createTask(s, TZ, { title: "Read chapter 6", dueDate: "2026-11-19", dueTime: "09:00" });
}

const evening = (user: Awaited<ReturnType<typeof makeUser>>["user"], run: Awaited<ReturnType<typeof makeUser>>["run"]) =>
  run((s) => runProactive({ scope: s, tz: TZ, prefs: user.preferences, trigger: "evening", now: NOW }));

describe("a day they said piles up, used the evening before", () => {
  it("says so with one fix, moving the to-do due that day to today, and Undo puts it back", async () => {
    const { user, run } = await makeUser("Pile Move");
    await run(async (s) => {
      await answerSetupAsk(s, { key: "goes_wrong", answer: "Thursdays pile up" });
      await fullThursday(s, { todo: true });
    });
    const out = (await evening(user, run)).filter((m) => m.kind === "pile_up");
    expect(out).toHaveLength(1);
    const [m] = out;
    expect(m.title).toBe("Thursday is a full one");
    expect(m.body).toContain("You said Thursdays pile up. Tomorrow has ");
    expect(m.body).toContain("Want me to move Read chapter 6 to today?");
    expect(m.action).toMatchObject({ type: "move_tasks", to: "2026-11-18" });
    expect(`${m.title} ${m.body}`).not.toMatch(/—|slipping|missed|you always/i);

    const r = await run((s) => respondToMessage(s, user, m.id, "do", "2026-11-18"));
    expect(r.text).toContain("Moved 1 to-do");
    const undone = await run((s) => respondToMessage(s, user, m.id, "undo", "2026-11-18"));
    expect(undone.text).toMatch(/^Undone/);
  });

  it("with no to-do to move, offers an hour tonight to get ahead (block time)", async () => {
    const { user, run } = await makeUser("Pile Block");
    await run(async (s) => {
      await answerSetupAsk(s, { key: "goes_wrong", answer: "Thursdays pile up" });
      await fullThursday(s);
    });
    const [m] = (await evening(user, run)).filter((x) => x.kind === "pile_up");
    expect(m.action).toMatchObject({ type: "block_time", date: "2026-11-18", title: "Get ahead for Thursday" });
    expect(m.body).toMatch(/Want me to block an hour tonight at \d{1,2}(:\d\d)? PM to get ahead\?/);
  });

  it("is offered once for that day", async () => {
    const { user, run } = await makeUser("Pile Once");
    await run(async (s) => {
      await answerSetupAsk(s, { key: "goes_wrong", answer: "Thursdays pile up" });
      await fullThursday(s, { todo: true });
    });
    expect((await evening(user, run)).filter((x) => x.kind === "pile_up")).toHaveLength(1);
    expect((await evening(user, run)).filter((x) => x.kind === "pile_up")).toHaveLength(0);
  });

  it("stays quiet without their words, on another day's eve, or when the day is not really full", async () => {
    // never said it
    const a = await makeUser("Pile Silent");
    await a.run((s) => fullThursday(s, { todo: true }));
    expect((await evening(a.user, a.run)).filter((x) => x.kind === "pile_up")).toEqual([]);
    // said Fridays; tomorrow is a Thursday
    const b = await makeUser("Pile Friday");
    await b.run(async (s) => {
      await answerSetupAsk(s, { key: "goes_wrong", answer: "Fridays pile up" });
      await fullThursday(s, { todo: true });
    });
    expect((await evening(b.user, b.run)).filter((x) => x.kind === "pile_up")).toEqual([]);
    // said Thursdays, but Thursday holds two things
    const c = await makeUser("Pile Light");
    await c.run(async (s) => {
      await answerSetupAsk(s, { key: "goes_wrong", answer: "Thursdays pile up" });
      await createEvent(s, TZ, { title: "Bio lab", date: "2026-11-19", startTime: "13:00", endTime: "16:00", kind: "class" });
      await createTask(s, TZ, { title: "Read chapter 6", dueDate: "2026-11-19", dueTime: "09:00" });
    });
    expect((await evening(c.user, c.run)).filter((x) => x.kind === "pile_up")).toEqual([]);
    // a different answer ("late nights") names no day
    const d = await makeUser("Pile Nights");
    await d.run(async (s) => {
      await answerSetupAsk(s, { key: "goes_wrong", answer: "Late nights" });
      await fullThursday(s, { todo: true });
    });
    expect((await evening(d.user, d.run)).filter((x) => x.kind === "pile_up")).toEqual([]);
  });
});
