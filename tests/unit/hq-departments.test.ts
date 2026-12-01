import { describe, expect, it } from "vitest";
import { buildDepartmentCard, buildDepartmentCards, DEPARTMENT_ORDER, type DeptInput, type DeptMission } from "@/server/hq/department-lines";

const T = (min: number) => new Date(Date.UTC(2026, 11, 1, 12, 0) - min * 60_000);
const m = (o: Partial<DeptMission> & { title: string }): DeptMission => ({
  status: "todo",
  priority: "normal",
  createdAt: T(600),
  updatedAt: T(300),
  doneAt: null,
  ...o,
});
const dept = (o: Partial<DeptInput> = {}): DeptInput => ({ role: "developer", missions: [], doneMessages: [], live: null, ...o });

describe("a department's Done, Now and Next", () => {
  it("has all three from real records", () => {
    const c = buildDepartmentCard(
      dept({
        missions: [
          m({ title: "Old fix", status: "done", doneAt: T(3000) }),
          m({ title: "Waitlist page is live", status: "done", doneAt: T(90) }),
          m({ title: "Face ID sign-in", status: "doing" }),
          m({ title: "Later thing", priority: "low", createdAt: T(900) }),
          m({ title: "Speed up Today", priority: "high", createdAt: T(100) }),
        ],
      }),
    );
    expect(c).toEqual({
      role: "developer",
      done: { text: "Waitlist page is live", at: T(90) },
      now: { text: "Face ID sign-in", live: false },
      next: { text: "Speed up Today" },
    });
  });

  it("takes the newest finished thing, whether a mission or its own done message", () => {
    const c = buildDepartmentCard(
      dept({
        missions: [m({ title: "Mission done", status: "done", doneAt: T(60) })],
        doneMessages: [{ body: "First run is live. QA checked it.", at: T(10) }],
      }),
    );
    expect(c?.done).toEqual({ text: "First run is live. QA checked it.", at: T(10) });
  });

  it("falls back to the live line for Now, and never repeats it as Next", () => {
    const c = buildDepartmentCard(
      dept({
        live: "Moving HQ to its own address",
        missions: [m({ title: "Moving HQ to its own address" }), m({ title: "Something else", createdAt: T(10) })],
      }),
    );
    expect(c?.now).toEqual({ text: "Moving HQ to its own address", live: true });
    expect(c?.next).toEqual({ text: "Something else" });
  });

  it("leaves out a line with nothing real, and ignores blocked, waiting and dropped work", () => {
    const only = buildDepartmentCard(
      dept({
        missions: [
          m({ title: "Shipped it", status: "done", doneAt: T(5) }),
          m({ title: "Stuck", status: "blocked" }),
          m({ title: "Skipped", status: "dropped" }),
        ],
      }),
    );
    expect(only).toEqual({ role: "developer", done: { text: "Shipped it", at: T(5) }, now: null, next: null });
    expect(buildDepartmentCard(dept({ missions: [m({ title: "Queue only" })] }))).toEqual({
      role: "developer",
      done: null,
      now: null,
      next: { text: "Queue only" },
    });
  });

  it("gives a department with nothing at all no card", () => {
    expect(buildDepartmentCard(dept())).toBeNull();
    expect(buildDepartmentCard(dept({ live: "   ", missions: [m({ title: "  ", status: "doing" })], doneMessages: [{ body: " ", at: T(1) }] }))).toBeNull();
  });

  it("clips a long line", () => {
    const c = buildDepartmentCard(dept({ missions: [m({ title: "x".repeat(300), status: "doing" })] }));
    expect(c?.now?.text.length).toBe(110);
    expect(c?.now?.text.endsWith("…")).toBe(true);
  });

  it("lists only departments with something, engineering first and the COO last", () => {
    const cards = buildDepartmentCards([
      dept({ role: "assistant", live: "Running the round" }),
      dept({ role: "finance" }),
      dept({ role: "marketing", missions: [m({ title: "Film the page" })] }),
      dept({ role: "developer", live: "Coding" }),
    ]);
    expect(cards.map((c) => c.role)).toEqual(["developer", "marketing", "assistant"]);
    expect(DEPARTMENT_ORDER[0]).toBe("developer");
    expect(DEPARTMENT_ORDER.at(-1)).toBe("assistant");
  });
});
