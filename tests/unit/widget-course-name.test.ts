import { describe, expect, it } from "vitest";
import { cleanCourseName, widgetWords } from "@/lib/widget-line";

describe("a course's name on the widget", () => {
  it.each([
    ["MATH-2413-001 Calculus I (Fall 2026)", "Calculus I"],
    ["PHYS 2425 Physics 3", "Physics 3"],
    ["Calculus II", "Calculus II"],
    ["ECON 257: Principles of Economics, Section 004", "Principles of Economics"],
    ["BIO 105L Intro Biology Lab - Spring 2027", "Intro Biology Lab"],
    ["CS-101-02 Data Structures IV", "Data Structures IV"],
    ["Chemistry 2 (Sec 12)", "Chemistry 2"],
    ["Organic Chemistry 001", "Organic Chemistry"],
    ["Fall 2026 Statistics", "Statistics"],
  ])("%s -> %s", (raw, out) => expect(cleanCourseName(raw)).toBe(out));

  it.each(["", "   ", null, undefined, "MATH-2413-001", "CS 101", "2413 001", "(Fall 2026)", "12345"])("nothing real left (%s) -> Class", (raw) =>
    expect(cleanCourseName(raw as string)).toBe("Class"),
  );

  it("is used by the widget words for a class and for an assignment, and money titles stay generic", () => {
    expect(widgetWords({ origin: "event", kind: "class", title: "x", courseName: "MATH-2413-001 Calculus I (Fall 2026)" }, false)).toEqual({
      title: "Calculus I",
      subtitle: null,
    });
    expect(widgetWords({ origin: "assignment", title: "x", courseName: "PHYS 2425 Physics 3" }, false)).toEqual({ title: "Assignment", subtitle: "Physics 3" });
    expect(widgetWords({ origin: "event", kind: "class", title: "x", courseName: "Personal Finance and Budgeting" }, false).title).toBe("Class");
    expect(widgetWords({ origin: "event", kind: "class", title: "x", courseName: "MATH-2413 Calculus I" }, true).title).toBe("Class");
  });
});
