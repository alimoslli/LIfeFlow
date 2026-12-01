import { describe, expect, it } from "vitest";
import { pileChip, pileUpWeekday } from "@/lib/first-questions";
import type { ClockItem } from "@/lib/day-clock";

// Monday 2026-11-16, 8:00 AM
const TODAY = "2026-11-16";
let n = 0;
const at = (day: number, hour: number, p: Partial<ClockItem> = {}): ClockItem => ({
  id: `q${n++}`,
  kind: "block",
  cat: "class",
  icon: "x",
  title: "T",
  start: day * 1440 + hour * 60,
  end: day * 1440 + hour * 60 + 50,
  allDay: false,
  href: "/",
  source: "",
  subtitle: null,
  origin: "event",
  ...p,
});

describe("the chip for 'what usually goes wrong'", () => {
  it("names the weekday of the next 7 that really holds 3 or more things", () => {
    const items = [at(1, 9), at(3, 9), at(3, 13), at(3, 17, { origin: "shift", cat: "work" }), at(4, 10)];
    expect(pileChip(items, TODAY, 480)).toBe("Thursdays pile up");
  });
  it("is the plain 'Some days pile up' when no day holds three, and never counts done or all-day things", () => {
    expect(pileChip([at(1, 9), at(1, 10)], TODAY, 480)).toBe("Some days pile up");
    expect(pileChip([at(3, 9), at(3, 10), at(3, 11, { done: true }), at(3, 12, { allDay: true })], TODAY, 480)).toBe("Some days pile up");
  });
});

describe("reading a saved answer back", () => {
  it.each([
    ["What usually goes wrong in my week: thursdays pile up.", 4],
    ["What usually goes wrong in my week: mondays are the busiest.", 1],
    ["What usually goes wrong in my week: tuesdays are packed.", 2],
    ["What usually goes wrong in my week: saturday is the worst.", 6],
  ])("%s", (text, day) => expect(pileUpWeekday(text)).toBe(day));
  it("is null for answers that name no day", () => {
    expect(pileUpWeekday("What usually goes wrong in my week: late nights.")).toBeNull();
    expect(pileUpWeekday("My story: I love thursdays and long walks.")).toBeNull();
  });
});
