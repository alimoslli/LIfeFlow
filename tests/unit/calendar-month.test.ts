import { describe, expect, it } from "vitest";
import { countLine, monthWeeks, openWeekIndex, thingIcon, thingWord, weekLine, type MonthThing } from "@/lib/calendar-month";

let n = 0;
const at = (day: string, hour = 9) => new Date(`${day}T${String(hour).padStart(2, "0")}:00:00Z`);
function thing(p: Partial<MonthThing> & { day?: string; hour?: number }): MonthThing {
  const startsAt = at(p.day ?? "2026-12-08", p.hour ?? 9);
  return {
    key: `k${n++}`,
    origin: "event",
    kind: "personal",
    title: "Something",
    allDay: false,
    startsAt,
    endsAt: new Date(startsAt.getTime() + 3_600_000),
    ...p,
  };
}

describe("the month's weeks", () => {
  it("covers December 2026 Monday first, from Nov 30 to Jan 3", () => {
    const w = monthWeeks("2026-12-01");
    expect(w).toHaveLength(5);
    expect(w[0][0]).toBe("2026-11-30");
    expect(w[4][6]).toBe("2027-01-03");
    expect(w.every((x) => x.length === 7)).toBe(true);
  });

  it("opens the asked week, else the chosen day's, else today's, else the first", () => {
    const w = monthWeeks("2026-12-01");
    expect(openWeekIndex(w, "2026-12-06")).toBe(0);
    expect(openWeekIndex(w, "2026-12-06", { week: "2026-12-07" })).toBe(1);
    expect(openWeekIndex(w, "2026-12-06", { date: "2026-12-17" })).toBe(2);
    expect(openWeekIndex(w, "2026-12-06", { week: "2027-03-01", date: "2026-12-29" })).toBe(4);
    expect(openWeekIndex(monthWeeks("2027-02-01"), "2026-12-06")).toBe(0);
  });
});

describe("one short word and its icon", () => {
  it("names classes by their course code", () => {
    expect(thingWord(thing({ kind: "class", title: "MATH 152" }))).toBe("MATH");
    expect(thingWord(thing({ kind: "class", title: "PSY101 Lecture" }))).toBe("PSY");
    expect(thingIcon(thing({ kind: "class", title: "BIO 105" }))).toBe("class");
  });

  it("says Work, Due, To-do, Quiz, Exam and Meet for what they are", () => {
    expect(thingWord(thing({ origin: "shift", kind: "work", title: "Work · Target" }))).toBe("Work");
    expect(thingIcon(thing({ origin: "shift", kind: "work", title: "Work · Target" }))).toBe("shift");
    expect(thingWord(thing({ origin: "assignment", kind: "deadline", title: "Problem Set 7" }))).toBe("Due");
    expect(thingIcon(thing({ origin: "assignment", kind: "deadline", title: "Problem Set 7" }))).toBe("note");
    expect(thingWord(thing({ origin: "task", kind: "task", title: "Call mom" }))).toBe("To-do");
    expect(thingWord(thing({ kind: "exam", title: "Chem quiz 3" }))).toBe("Quiz");
    expect(thingWord(thing({ kind: "exam", title: "BIO midterm" }))).toBe("Exam");
    expect(thingWord(thing({ kind: "class", title: "PSY 101 Quiz" }))).toBe("Quiz");
    expect(thingWord(thing({ kind: "appointment", title: "Advisor meeting" }))).toBe("Meet");
    expect(thingIcon(thing({ kind: "appointment", title: "Advisor meeting" }))).toBe("person");
  });

  it("keeps any other title to its first word, cut short", () => {
    expect(thingWord(thing({ title: "Dentist at noon" }))).toBe("Dentist".slice(0, 5) + ".");
    expect(thingWord(thing({ title: "Gym" }))).toBe("Gym");
    expect(thingWord(thing({ title: "🎂 Birthday" }))).toBe("Birth.");
  });
});

describe("the week's line", () => {
  const byDay = (things: MonthThing[]) => {
    const m = new Map<string, MonthThing[]>();
    for (const t of things) {
      const d = t.startsAt.toISOString().slice(0, 10);
      m.set(d, [...(m.get(d) ?? []), t]);
    }
    return m;
  };
  const week = monthWeeks("2026-12-01")[1]; // Dec 7 to 13

  it("counts next week and names its full day", () => {
    const things = [
      thing({ day: "2026-12-07", kind: "class", title: "PSY 101" }),
      thing({ day: "2026-12-08", kind: "class", title: "MATH 152" }),
      thing({ day: "2026-12-08", origin: "shift", kind: "work", title: "Work · Library" }),
      thing({ day: "2026-12-08", origin: "assignment", kind: "deadline", title: "Problem Set 7" }),
      thing({ day: "2026-12-10", kind: "exam", title: "Chem quiz" }),
    ];
    const line = weekLine(week, byDay(things), "2026-12-04", at("2026-12-04", 12));
    expect(line.lead).toBe("Next week:");
    expect(line.rest).toBe("2 classes, 1 shift, 1 quiz and 1 thing due. Tuesday is the full day.");
  });

  it("says a week you are in is nearly done when nothing is left, with the full day it had", () => {
    const things = [
      thing({ day: "2026-12-10", kind: "class", title: "PSY 101" }),
      thing({ day: "2026-12-10", kind: "class", title: "BIO 105" }),
      thing({ day: "2026-12-11", kind: "class", title: "MATH 152" }),
    ];
    const line = weekLine(week, byDay(things), "2026-12-13", at("2026-12-13", 15));
    expect(line).toEqual({ lead: "This week is nearly done.", rest: "Thursday was the full day; nothing is left today." });
  });

  it("counts only what is still left in the week you are in, never done things", () => {
    const things = [
      thing({ day: "2026-12-08", kind: "class", title: "PSY 101", hour: 8 }),
      thing({ day: "2026-12-08", kind: "class", title: "BIO 105", hour: 16 }),
      thing({ day: "2026-12-09", origin: "assignment", kind: "deadline", title: "Essay", done: true }),
      thing({ day: "2026-12-09", origin: "task", kind: "task", title: "Call mom" }),
    ];
    const line = weekLine(week, byDay(things), "2026-12-08", at("2026-12-08", 12));
    expect(line.rest).toMatch(/^1 class and 1 thing due left\./);
  });

  it("says plainly when a week is empty", () => {
    expect(weekLine(week, new Map(), "2026-12-04", at("2026-12-04"))).toEqual({ lead: "Next week:", rest: "Nothing planned yet." });
    expect(weekLine(week, new Map(), "2026-12-20", at("2026-12-20")).rest).toBe("Nothing was planned.");
    expect(weekLine(week, new Map(), "2026-12-08", at("2026-12-08")).lead).toBe("This week is clear.");
  });

  it("joins counts the plain way", () => {
    expect(countLine([])).toBe("");
    expect(countLine([thing({ kind: "class", title: "PSY 101" })])).toBe("1 class");
    expect(countLine([thing({ kind: "class", title: "A 101" }), thing({ title: "Dinner" })])).toBe("1 class and 1 other plan");
  });
});
