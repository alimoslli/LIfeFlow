import { describe, expect, it } from "vitest";
import { genericTitle, plainTitle, widgetWords } from "@/lib/widget-line";

describe("which titles may be said on a home screen", () => {
  it("lets ordinary titles through unchanged", () => {
    for (const t of [
      "Calculus",
      "Calculus I",
      "Target shift",
      "Work · Target",
      "Lab report due",
      "Problem set 9",
      "Pitch with Northside Bakery",
      "CS 1301 Lecture",
      "Gym",
      "Dinner with Sam",
      "Deliver Rivera wedding gallery",
    ])
      expect(plainTitle(t), t).toBe(true);
  });
  it("holds back anything with money in it, in any sign, digits or language", () => {
    for (const t of [
      "Pay rent $1200",
      "Pay rent",
      "Rent due",
      "Electric bill",
      "Owe Sam 40",
      "€50 for Anna",
      "£12.50 lunch",
      "¥3000",
      "Pay 1,200",
      "12.50",
      "40 dollars",
      "Venmo Jo",
      "Tuition",
      "Loan payment",
      "دفع ١٢٠٠ دولار",
      "إيجار",
      "٥٠٠ ريال",
      "alquiler",
      "Miete",
      "P​ay rent",
      "ＰＡＹ ＲＥＮＴ", // invisible and full-width look-alikes
    ])
      expect(plainTitle(t), t).toBe(false);
  });
  it("holds back health words too, because the home screen is seen by others", () => {
    for (const t of [
      "Doctor",
      "Dr. Patel",
      "Therapy 3pm",
      "Pick up medicine",
      "Dentist",
      "Refill prescription",
      "Blood test",
      "Counseling",
      "Clinic",
      "موعد الطبيب",
      "médico",
    ])
      expect(plainTitle(t), t).toBe(false);
  });
  it("holds back an empty title", () => {
    expect(plainTitle("")).toBe(false);
    expect(plainTitle(null)).toBe(false);
  });
});

describe("the words put on the widget", () => {
  const ev = { origin: "event" as const, kind: "personal", title: "Pay rent $1200", subtitle: null };
  it("says the kind of thing when the title is private, and keeps plain ones as they are", () => {
    expect(widgetWords(ev, false)).toEqual({ title: "Something", subtitle: null });
    expect(widgetWords({ ...ev, kind: "class", title: "Doctor" }, false).title).toBe("Class");
    expect(widgetWords({ origin: "task", title: "Pay rent $1200" }, false).title).toBe("To-do");
    expect(widgetWords({ origin: "assignment", title: "Quiz 3", subtitle: "Therapy 101" }, false)).toEqual({ title: "Assignment", subtitle: null });
    expect(widgetWords({ origin: "assignment", title: "Quiz 3", subtitle: "MATH 151" }, false)).toEqual({ title: "Quiz 3", subtitle: "MATH 151" });
    expect(widgetWords({ origin: "event", title: "Calculus" }, false)).toEqual({ title: "Calculus", subtitle: null });
  });
  it("with the Money lock on, every title is generic, however ordinary", () => {
    expect(widgetWords({ origin: "event", kind: "class", title: "Calculus" }, true)).toEqual({ title: "Class", subtitle: null });
    expect(widgetWords({ origin: "shift", title: "Work · Target" }, true).title).toBe(genericTitle("shift"));
    expect(widgetWords({ origin: "assignment", title: "Lab report", subtitle: "BIO 101" }, true)).toEqual({ title: "Assignment", subtitle: null });
  });
});
