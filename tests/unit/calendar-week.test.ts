import { describe, expect, it } from "vitest";
import {
  countLine,
  thingIcon,
  thingName,
  thingTime,
  weekLayout,
  weekLine,
  weekSpan,
  weekStarts,
  weekTitle,
  WEEKS_AHEAD,
  WEEKS_BACK,
  type WeekThing,
} from "@/lib/calendar-week";

const TZ = "America/New_York";
let n = 0;
const at = (day: string, hour = 9, min = 0) => new Date(`${day}T${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}:00Z`);
function thing(p: Partial<WeekThing> & { day?: string; hour?: number }): WeekThing {
  const startsAt = at(p.day ?? "2026-12-08", p.hour ?? 15);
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
const byDay = (things: WeekThing[]) => {
  const m = new Map<string, WeekThing[]>();
  for (const t of things) {
    const d = t.startsAt.toISOString().slice(0, 10);
    m.set(d, [...(m.get(d) ?? []), t]);
  }
  return m;
};

describe("which weeks, and what they're called", () => {
  it("swipes WEEKS_BACK back and WEEKS_AHEAD ahead of the real week you are in, Monday first by default", () => {
    const { starts, current } = weekStarts("2026-12-09");
    expect(starts).toHaveLength(WEEKS_BACK + 1 + WEEKS_AHEAD);
    expect(starts[current]).toBe("2026-12-07");
    expect(starts[current + 1]).toBe("2026-12-14");
    expect(starts[0]).toBe("2026-11-09");
  });

  it("follows a Sunday week start when the person chose it", () => {
    expect(weekStarts("2026-12-09", 0).starts[WEEKS_BACK]).toBe("2026-12-06");
    expect(weekTitle("2026-12-06", "2026-12-06", 0)).toBe("This week");
    expect(weekTitle("2026-12-07", "2026-12-06", 1)).toBe("Next week");
  });

  it("names weeks in words", () => {
    expect(weekTitle("2026-12-07", "2026-12-09")).toBe("This week");
    expect(weekTitle("2026-12-14", "2026-12-09")).toBe("Next week");
    expect(weekTitle("2026-11-30", "2026-12-09")).toBe("Last week");
    expect(weekTitle("2027-01-11", "2026-12-09")).toBe("Week of Jan 11");
    expect(weekSpan("2026-12-07")).toBe("Dec 7 to 13");
    expect(weekSpan("2026-11-30")).toBe("Nov 30 to Dec 6");
  });
});

describe("the week you are in: today first", () => {
  it("folds the days gone, leads with today, and adds nothing when enough of the week is left", () => {
    expect(weekLayout("2026-12-07", "2026-12-09")).toEqual({
      past: ["2026-12-07", "2026-12-08"],
      days: ["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"],
      next: [],
    });
  });

  it("near the week's end, next week's first three days follow, named", () => {
    const sat = weekLayout("2026-12-07", "2026-12-12");
    expect(sat.days).toEqual(["2026-12-12", "2026-12-13"]);
    expect(sat.next).toEqual(["2026-12-14", "2026-12-15", "2026-12-16"]);
    const sun = weekLayout("2026-11-30", "2026-12-06");
    expect(sun.past).toHaveLength(6);
    expect(sun.days).toEqual(["2026-12-06"]);
    expect(sun.next).toEqual(["2026-12-07", "2026-12-08", "2026-12-09"]);
    // Friday still has three days left
    expect(weekLayout("2026-12-07", "2026-12-11").next).toEqual([]);
  });

  it("shows any other week whole", () => {
    expect(weekLayout("2026-12-14", "2026-12-09")).toEqual({
      past: [],
      days: ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"],
      next: [],
    });
  });
});

describe("a thing on its row: picture, name and time in plain words", () => {
  it("says the time the plain way, in the person's zone", () => {
    expect(thingTime(thing({ day: "2026-12-08", hour: 15 }), TZ)).toBe("10 AM");
    expect(thingTime(thing({ startsAt: at("2026-12-08", 18, 30) }), TZ)).toBe("1:30 PM");
    expect(thingTime(thing({ origin: "shift", kind: "work", startsAt: at("2026-12-08", 21), endsAt: at("2026-12-09", 2) }), TZ)).toBe("4 to 9 PM");
    expect(thingTime(thing({ origin: "shift", kind: "work", startsAt: at("2026-12-08", 14), endsAt: at("2026-12-08", 19) }), TZ)).toBe("9 AM to 2 PM");
    expect(thingTime(thing({ origin: "assignment", kind: "deadline", startsAt: at("2026-12-09", 4, 59), endsAt: null }), TZ)).toBe("due 11:59 PM");
    expect(thingTime(thing({ allDay: true }), TZ)).toBe("all day");
  });

  it("names a shift Work and cuts long names", () => {
    expect(thingName(thing({ origin: "shift", kind: "work", title: "Work · Campus Library" }))).toBe("Work");
    expect(thingName(thing({ title: "Problem Set 7: Integration by parts" }))).toBe("Problem Set 7…");
    expect(thingName(thing({ title: "Chapter 6 reading response" }))).toBe("Chapter 6 reading…");
    expect(thingName(thing({ title: "Supercalifragilisticexpialidocious" }))).toBe("Supercalifragilisticexpi…");
    expect(thingName(thing({ title: "Research methods quiz" }))).toBe("Research methods quiz");
  });

  it("picks the picture by what it is", () => {
    expect(thingIcon(thing({ kind: "class", title: "BIO 105" }))).toBe("class");
    expect(thingIcon(thing({ origin: "shift", kind: "work", title: "Work · Target" }))).toBe("shift");
    expect(thingIcon(thing({ origin: "assignment", kind: "deadline", title: "Problem Set 7" }))).toBe("note");
    expect(thingIcon(thing({ origin: "task", kind: "task", title: "Call mom" }))).toBe("todo");
    expect(thingIcon(thing({ kind: "exam", title: "Chem quiz" }))).toBe("exam");
    expect(thingIcon(thing({ kind: "appointment", title: "Advisor meeting" }))).toBe("person");
  });
});

describe("the line that sums up a week", () => {
  const week = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];

  it("counts next week and names its full day", () => {
    const things = [
      thing({ day: "2026-12-07", kind: "class", title: "PSY 101" }),
      thing({ day: "2026-12-08", kind: "class", title: "MATH 152" }),
      thing({ day: "2026-12-08", origin: "shift", kind: "work", title: "Work · Library" }),
      thing({ day: "2026-12-08", origin: "assignment", kind: "deadline", title: "Problem Set 7" }),
      thing({ day: "2026-12-10", kind: "exam", title: "Chem quiz" }),
    ];
    expect(weekLine(week, byDay(things), "2026-12-04", at("2026-12-04", 12))).toEqual({
      lead: "Next week:",
      rest: "2 classes, 1 shift, 1 quiz and 1 thing due. Tuesday is the full day.",
    });
  });

  it("knows next week by the person's own week start", () => {
    // with Sunday weeks, Sunday Dec 6's next week starts Dec 13, so a week starting Dec 7 is just "Week of Dec 7"
    expect(weekLine(week, new Map(), "2026-12-06", at("2026-12-06"), 0).lead).toBe("Week of Dec 7:");
    expect(weekLine(week, new Map(), "2026-12-06", at("2026-12-06"), 1).lead).toBe("Next week:");
  });

  it("says this week is nearly done when nothing is left, with the full day it had", () => {
    const things = [
      thing({ day: "2026-12-10", kind: "class", title: "PSY 101" }),
      thing({ day: "2026-12-10", kind: "class", title: "BIO 105" }),
      thing({ day: "2026-12-11", kind: "class", title: "MATH 152" }),
    ];
    expect(weekLine(week, byDay(things), "2026-12-13", at("2026-12-13", 20))).toEqual({
      lead: "This week is nearly done.",
      rest: "Thursday was the full day; nothing is left today.",
    });
  });

  it("counts only what is still left in this week, never done things", () => {
    const things = [
      thing({ day: "2026-12-08", kind: "class", title: "PSY 101", hour: 13 }),
      thing({ day: "2026-12-08", kind: "class", title: "BIO 105", hour: 21 }),
      thing({ day: "2026-12-09", origin: "assignment", kind: "deadline", title: "Essay", done: true }),
      thing({ day: "2026-12-09", origin: "task", kind: "task", title: "Call mom" }),
    ];
    expect(weekLine(week, byDay(things), "2026-12-08", at("2026-12-08", 17)).rest).toMatch(/^1 class and 1 thing due left\./);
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
