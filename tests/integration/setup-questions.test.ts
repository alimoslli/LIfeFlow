import { afterAll, describe, expect, it } from "vitest";
import { closeDb } from "@/server/db/client";
import { listActiveMemories } from "@/server/services/memory";
import { answerSetupAsk, setupAsks } from "@/server/services/setup-questions";
import { makeUser } from "../helpers";

afterAll(closeDb);

const PILE = "Thursdays pile up";

describe("the curious questions of the first minute", () => {
  it("asks three, in order, for a student; a worker gets 'working toward' instead of the semester", async () => {
    const { run } = await makeUser("Ask Student");
    const student = await run((s) => setupAsks(s, { lifeStage: "student" }, PILE));
    expect(student.map((a) => a.key)).toEqual(["story", "goes_wrong", "semester_win"]);
    expect(student[0].choices).toBeNull();
    expect(student[1].choices).toEqual([PILE, "Late nights", "Forgetting due dates", "Too little free time"]);
    const worker = await run((s) => setupAsks(s, { lifeStage: "working" }, PILE));
    expect(worker.map((a) => a.key)).toEqual(["story", "goes_wrong", "working_toward"]);
  });

  it("saves an answer as the person's own memory, and never asks it again", async () => {
    const { run } = await makeUser("Ask Save");
    await run((s) => answerSetupAsk(s, { key: "goes_wrong", answer: "Thursdays pile up" }));
    const mems = await run((s) => listActiveMemories(s));
    expect(mems.map((m) => m.content)).toEqual(["What usually goes wrong in my week: thursdays pile up."]);
    expect(mems[0].source).toBe("user");
    expect(mems[0].status).toBe("active");
    const left = await run((s) => setupAsks(s, { lifeStage: "student" }, PILE));
    expect(left.map((a) => a.key)).toEqual(["story", "semester_win"]);
  });

  it("counts a semester or after-school answer from an Updates card as already answered", async () => {
    const { run } = await makeUser("Ask Known");
    await run((s) => answerSetupAsk(s, { key: "semester_win", answer: "Less stress" }));
    expect((await run((s) => setupAsks(s, { lifeStage: "student" }, PILE))).map((a) => a.key)).toEqual(["story", "goes_wrong"]);
  });

  it("keeps their own words to one line and refuses secrets and unknown questions", async () => {
    const { run } = await makeUser("Ask Words");
    await run((s) => answerSetupAsk(s, { key: "story", answer: "  Second year,\n bio major.  " }));
    expect((await run((s) => listActiveMemories(s)))[0].content).toBe("My story: Second year, bio major.");
    await expect(run((s) => answerSetupAsk(s, { key: "story", answer: "my password is hunter2hunter2" }))).rejects.toThrow(/Not saved/);
    await expect(run((s) => answerSetupAsk(s, { key: "bedtime", answer: "Before 11 PM" }))).rejects.toThrow(/isn't one I ask/);
    await expect(run((s) => answerSetupAsk(s, { key: "story", answer: "x".repeat(201) }))).rejects.toThrow();
  });

  it("each user's answers stay their own", async () => {
    const a = await makeUser("Ask A");
    const b = await makeUser("Ask B");
    await a.run((s) => answerSetupAsk(s, { key: "story", answer: "Only mine" }));
    expect(await b.run((s) => listActiveMemories(s))).toEqual([]);
    expect((await b.run((s) => setupAsks(s, undefined, PILE))).map((x) => x.key)).toContain("story");
  });
});
