import { afterAll, describe, expect, it } from "vitest";
import { closeDb } from "@/server/db/client";
import { makeToolContext } from "@/server/jarvis/agent";
import { executeToolCall } from "@/server/jarvis/executor";
import { relayVoiceTool, startVoiceSession } from "@/server/jarvis/voice";
import { markOnSky } from "@/server/services/on-sky";
import { pinToSky } from "@/server/services/screen-pin";
import { createAssignment, createCourse, listAssignments } from "@/server/services/school";
import { listTasks } from "@/server/services/tasks";
import { getAgenda } from "@/server/services/calendar";
import { type Proposal, rowsFromProposal, keptFromRows, pinHeadline, rowWords } from "@/lib/screen-pin";
import type { SessionUser } from "@/server/auth/sessions";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

// Wednesday 8 AM in New York.
const NOW = new Date("2026-12-02T13:00:00Z");

async function withExam() {
  const u = await makeUser("One Skyling");
  const course = await u.run((s) => createCourse(s, { name: "Calculus 101", code: "CALC101" }));
  await u.run((s) => createAssignment(s, TZ, { courseId: course.id, title: "Midterm", kind: "exam", dueDate: "2026-12-10", dueTime: "10:00" }));
  const session: SessionUser = {
    id: u.user.id,
    email: u.user.email,
    name: u.user.name,
    timezone: TZ,
    accountKind: "standard",
    preferences: { aiConsentAt: "2026-01-01T00:00:00.000Z" },
  };
  const ctx = makeToolContext(session, "00000000-0000-0000-0000-000000000000", NOW, "");
  const call = async (name: string, args: unknown) => {
    const out = await executeToolCall(name, JSON.stringify(args), ctx, `c-${Math.random()}`);
    expect(out.kind).toBe("result");
    const r = out.result as { ok: boolean; data?: ToolData; error?: string };
    expect(r.ok, r.error).toBe(true);
    return r.data!;
  };
  return { ...u, course, session, call };
}

type ToolData = {
  created: { forThis?: Record<string, unknown> }[];
  alreadyOnSky?: { kind: string; title: string; day: string; message: string }[];
};

describe("one connected skyling: the exam read off the screen is the exam already on the sky", () => {
  it("a screen-derived 'study for it' makes a study block linked to the existing exam, never a second exam", async () => {
    const { run, call, course } = await withExam();
    const r = await call("create_events", {
      events: [{ title: "Study for Calc midterm", date: "2026-12-08", startTime: "16:00", endTime: "18:00", kind: "study" }],
    });
    expect(r.alreadyOnSky).toBeUndefined();
    expect(r.created).toHaveLength(1);
    expect(r.created[0].forThis).toMatchObject({ kind: "assignment", title: "Midterm", day: "2026-12-10" });
    // linked to the exam's course, with the exam named in the block
    const agenda = await run((s) => getAgenda(s, TZ, "2026-12-08", "2026-12-08", { now: NOW }));
    expect(agenda.map((a) => a.title)).toEqual(["Study for Calc midterm"]);
    // still exactly one exam on the sky, and no to-do for it
    expect((await run((s) => listAssignments(s, TZ, { view: "all" }))).map((a) => a.title)).toEqual(["Midterm"]);
    expect(await run((s) => listTasks(s))).toHaveLength(0);
    expect(course.id).toBeTruthy();
  });

  it("the same study time said twice is saved once; the exam itself, told again, comes back already on the sky", async () => {
    const { call, run } = await withExam();
    const block = { title: "Study for the Calculus midterm", date: "2026-12-08", startTime: "16:00", endTime: "18:00", kind: "study" };
    await call("create_events", { events: [block] });
    const again = await call("create_events", { events: [{ ...block, title: "Prep for Calc midterm", startTime: "19:00", endTime: "20:00" }] });
    expect(again.created).toHaveLength(0);
    expect(again.alreadyOnSky![0].message).toMatch(/^already on your sky: Study for the Calculus midterm, Tue, Dec 8$/);

    // the exam, read from the screen and told as a to-do or an event, is the one already there
    const todo = await call("create_tasks", { tasks: [{ title: "Calc midterm exam", dueDate: "2026-12-10" }] });
    expect(todo.created).toHaveLength(0);
    expect(todo.alreadyOnSky![0]).toMatchObject({
      kind: "assignment",
      title: "Midterm",
      day: "2026-12-10",
      message: "already on your sky: Midterm, Thu, Dec 10",
    });
    const ev = await call("create_events", { events: [{ title: "Midterm", date: "2026-12-11", startTime: "10:00", endTime: "11:00", kind: "exam" }] });
    expect(ev.created).toHaveLength(0);
    expect(ev.alreadyOnSky![0].title).toBe("Midterm");
    expect(await run((s) => listTasks(s))).toHaveLength(0);
  });

  it("different work in the same week is still saved (a numbered quiz, a final)", async () => {
    const { call } = await withExam();
    const r = await call("create_tasks", {
      tasks: [
        { title: "Final exam", dueDate: "2026-12-11" },
        { title: "Quiz 2", dueDate: "2026-12-10" },
      ],
    });
    expect(r.created).toHaveLength(2);
    expect(r.alreadyOnSky).toBeUndefined();
  });

  it("the circle's card marks rows that are already on the sky, leaves them out of the save, and says so", async () => {
    const { run } = await withExam();
    const proposal: Proposal = {
      classes: [],
      jobs: [],
      deadlines: [
        { title: "Calc midterm", courseName: "Calculus 101", kind: "exam", dueDate: "2026-12-10", dueTime: "10:00" },
        { title: "Problem set 7", courseName: "Calculus 101", kind: "assignment", dueDate: "2026-12-09", dueTime: null },
      ],
    };
    const marked = await run((s) => markOnSky(s, TZ, structuredClone(proposal)));
    expect(marked.deadlines![0].already).toBe("already on your sky: Midterm, Thu, Dec 10");
    expect(marked.deadlines![1].already).toBeUndefined();

    const rows = rowsFromProposal(marked);
    expect(rows.map((r) => [r.name, r.keep])).toEqual([
      ["Calc midterm", false],
      ["Problem set 7", true],
    ]);
    expect(rowWords(rows[0]).detail).toMatch(/^Already on your sky/);
    expect(pinHeadline(rows, "2026-12-02")).toBe("1 due date. Put it on your sky?");
    expect(keptFromRows(rows).deadlines.map((d) => d.title)).toEqual(["Problem set 7"]);
    // even if a row sneaks back as kept, the card never sends it
    expect(keptFromRows(rows.map((r) => ({ ...r, keep: true }))).deadlines.map((d) => d.title)).toEqual(["Problem set 7"]);
    expect(pinHeadline(rows.slice(0, 1), "2026-12-02")).toBe("That's already on your sky.");

    // and a save sent anyway adds nothing for it
    await expect(run((s) => pinToSky(s, TZ, { deadlines: proposal.deadlines!.slice(0, 1) }, { now: NOW }))).rejects.toThrow(
      /Already on your sky: Midterm, Thu, Dec 10/,
    );
    expect(await run((s) => listTasks(s))).toHaveLength(0);
    expect(await run((s) => listAssignments(s, TZ, { view: "all" }))).toHaveLength(1);
  });
});

describe("a call can answer money from the records, and the Money lock still holds", () => {
  it("reads spending through the call's tools, and a locked Money says so instead of finding nothing", async () => {
    const { session } = await withExam();
    process.env.OPENAI_API_KEY ||= "sk-test";
    const client = { realtime: { clientSecrets: { create: async () => ({ value: "ek_test", expires_at: 1_900_000_000, session: {} }) } } };
    const { conversationId, voiceSessionId } = await startVoiceSession(session, "home", client as never);
    const args = JSON.stringify({ from: "2026-11-01", to: "2026-11-30" });
    const open = await relayVoiceTool(session, { voiceSessionId, conversationId, callId: "m1", name: "spending_summary", arguments: args });
    expect(open.ok).toBe(true);
    const locked = await relayVoiceTool(
      session,
      { voiceSessionId, conversationId, callId: "m2", name: "spending_summary", arguments: args },
      { moneyLocked: true },
    );
    expect(locked.ok).toBe(false);
    expect(locked.output).toMatch(/Money is locked/);
    // a tool a call was not given is still refused
    await expect(relayVoiceTool(session, { voiceSessionId, conversationId, callId: "m3", name: "set_budget", arguments: "{}" })).rejects.toThrow(
      /Try it in the chat/,
    );
  });
});
