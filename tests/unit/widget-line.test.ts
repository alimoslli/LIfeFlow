import { describe, expect, it } from "vitest";
import { genericTitle, plainTitle, widgetWords } from "@/lib/widget-line";

describe("names that may be said (the second check, on a course's or a job's name)", () => {
  it("lets ordinary names through", () => {
    for (const t of ["Calculus", "Calculus I", "CS 1301", "Target", "Work · Target", "Starbucks", "Intro to Biology"]) expect(plainTitle(t), t).toBe(true);
  });
  it("holds back money and health in any sign, digits or language", () => {
    for (const t of [
      "Rent Law",
      "Planned Parenthood",
      "Pay rent $1200",
      "Electric bill",
      "€50",
      "إيجار",
      "Doctor",
      "Dentist",
      "Therapy 101",
      "Copay",
      "Landlord",
      "Rx",
      "Refill",
      "Urgent care",
      "Birth control",
      "STD test",
      "Court date",
      "Lawyer",
      "AA meeting",
      "P​ay rent",
    ])
      expect(plainTitle(t), t).toBe(false);
    expect(plainTitle("")).toBe(false);
    expect(plainTitle(null)).toBe(false);
  });
});

describe("the widget says only what a record of its own names (an allowlist)", () => {
  it("a class meeting says its course's name, never the event's own title", () => {
    expect(widgetWords({ origin: "event", kind: "class", title: "Pay rent $1200", courseName: "CS 1301 Data Structures" }, false)).toEqual({
      title: "Data Structures",
      subtitle: null,
    });
    expect(widgetWords({ origin: "event", kind: "class", title: "Calculus" }, false).title).toBe("Class"); // no course linked: its title is free text
  });
  it("a shift says its job's name", () => {
    expect(widgetWords({ origin: "shift", title: "Work · Target", employerName: "Target" }, false).title).toBe("Work · Target");
    expect(widgetWords({ origin: "shift", title: "Work · Planned Parenthood", employerName: "Planned Parenthood" }, false).title).toBe("Work · Work");
  });
  it("an assignment says its course's name and that it is due, never its own title", () => {
    expect(widgetWords({ origin: "assignment", kind: "deadline", title: "Doctor note", courseName: "Calculus" }, false)).toEqual({
      title: "Assignment",
      subtitle: "Calculus",
    });
    expect(widgetWords({ origin: "assignment", title: "Quiz 3", courseName: "Rent Law" }, false)).toEqual({ title: "Assignment", subtitle: null });
  });
  it("everything else is only its kind: events, to-dos, anything new", () => {
    expect(widgetWords({ origin: "event", kind: "personal", title: "Calculus", courseName: "Calculus" }, false).title).toBe("Something");
    expect(widgetWords({ origin: "task", title: "Calculus homework" }, false).title).toBe("To-do");
    expect(widgetWords({ origin: "event", kind: "work", title: "Lunch with Sam" }, false).title).toBe("Something");
  });
  it("with the Money lock on, every title is generic, however ordinary", () => {
    expect(widgetWords({ origin: "event", kind: "class", title: "x", courseName: "Calculus" }, true).title).toBe("Class");
    expect(widgetWords({ origin: "shift", title: "x", employerName: "Target" }, true).title).toBe(genericTitle("shift"));
    expect(widgetWords({ origin: "assignment", title: "x", courseName: "BIO 101" }, true)).toEqual({ title: "Assignment", subtitle: null });
  });
  it("the reviewer's probe list, as event and to-do titles, never comes out", () => {
    const probes = [
      "Copay",
      "Send 500 to Sam",
      "١٢٠٠",
      "Landlord",
      "Birth control",
      "STD test",
      "Rx",
      "Refill",
      "AA meeting",
      "Urgent care",
      "Court date",
      "Lawyer",
      "Pay rent $1200",
      "Doctor",
      "Therapy 3pm",
      "Abortion clinic",
      "Visa interview",
      "Gay pride",
    ];
    for (const t of probes)
      for (const origin of ["event", "task"] as const)
        expect(JSON.stringify(widgetWords({ origin, kind: "personal", title: t }, false)), `${origin}: ${t}`).not.toContain(t);
  });
});
