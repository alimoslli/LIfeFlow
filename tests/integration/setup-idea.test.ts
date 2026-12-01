import { afterAll, describe, expect, it } from "vitest";
import { localToInstant } from "@/lib/dates";
import { closeDb } from "@/server/db/client";
import { doCloud } from "@/server/services/idea-clouds";
import { respondToMessage } from "@/server/services/proactive/respond";
import { createAssignment, createCourse } from "@/server/services/school";
import { firstIdea } from "@/server/services/setup-idea";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

// First run, B5 (owner's yes, 2026-12-01): one real thing done before setup ends, only from the sky's own ideas with a fix.

/** Monday Nov 16, 2026, 10 AM in New York. */
const NOW = localToInstant("2026-11-16", "10:00", TZ);

describe("one real thing done before setup ends", () => {
  it("offers nothing when the sky has no idea with a fix", async () => {
    const { user, run } = await makeUser("Idea Nothing");
    expect(await run((s) => firstIdea(s, TZ, user.preferences, NOW))).toBeNull();
    // a class and no due date: still nothing to offer
    await run((s) => createCourse(s, { name: "Biology", code: "BIO 101" }));
    expect(await run((s) => firstIdea(s, TZ, user.preferences, NOW))).toBeNull();
  });

  it("offers booking time for what is due soon, one tap does it, and Undo takes it back", async () => {
    const { user, run } = await makeUser("Idea Block");
    await run(async (s) => {
      const c = await createCourse(s, { name: "Biology", code: "BIO 101" });
      await createAssignment(s, TZ, { courseId: c.id, title: "Lab report", kind: "assignment", dueDate: "2026-11-17", dueTime: "23:59" });
    });
    const idea = await run((s) => firstIdea(s, TZ, user.preferences, NOW));
    expect(idea).not.toBeNull();
    expect(idea!.label).toBe("Block an hour");
    expect(idea!.headline).toContain("Lab report");
    expect(`${idea!.headline} ${idea!.why}`).not.toMatch(/—|\$\d/);

    const done = await run((s) => doCloud(s, { id: user.id, timezone: TZ, preferences: user.preferences }, idea!.ref, NOW));
    expect(done.text).toMatch(/Blocked|blocked|Added/);
    // it is on the calendar now, and Undo (the usual one) takes it back
    const undone = await run((s) => respondToMessage(s, user, done.id, "undo", "2026-11-16"));
    expect(undone.text).toMatch(/^Undone/);
  });

  it("never offers money", async () => {
    const { user, run } = await makeUser("Idea Money");
    expect(await run((s) => firstIdea(s, TZ, { ...user.preferences, moneyLock: { enabled: true } } as never, NOW))).toBeNull();
  });
});
