import { describe, expect, it } from "vitest";
import { byDue, CARD_H, countLayout, MAX_NAMED, MAX_STARS, namedLayout, overdueWords, rowsFor, tabOf, weekFrom } from "@/lib/todo-sky";

const TZ = "America/New_York";
const noon = (d: string) => new Date(`${d}T17:00:00Z`);

describe("which tab a to-do sits in", () => {
  const today = "2026-12-06";
  it("puts overdue and today's together under Today", () => {
    expect(tabOf({ done: false, dueAt: noon("2026-12-04"), completedAt: null }, today, TZ)).toBe(today);
    expect(tabOf({ done: false, dueAt: noon("2026-12-06"), completedAt: null }, today, TZ)).toBe(today);
  });
  it("puts the next six days on their own day, further out under later, and undated on Today", () => {
    expect(tabOf({ done: false, dueAt: noon("2026-12-07"), completedAt: null }, today, TZ)).toBe("2026-12-07");
    expect(tabOf({ done: false, dueAt: noon("2026-12-12"), completedAt: null }, today, TZ)).toBe("2026-12-12");
    expect(tabOf({ done: false, dueAt: noon("2026-12-13"), completedAt: null }, today, TZ)).toBe("later");
    expect(tabOf({ done: false, dueAt: null, completedAt: null }, today, TZ)).toBe(today);
    // an undated one ticked today stays on Today; ticked another day it's on no day tab
    expect(tabOf({ done: true, dueAt: null, completedAt: noon("2026-12-06") }, today, TZ)).toBe(today);
    expect(tabOf({ done: true, dueAt: null, completedAt: noon("2026-12-05") }, today, TZ)).toBeNull();
  });
  it("keeps a done one where it was due, or on today when it was finished today", () => {
    expect(tabOf({ done: true, dueAt: noon("2026-12-08"), completedAt: noon("2026-12-06") }, today, TZ)).toBe("2026-12-08");
    expect(tabOf({ done: true, dueAt: noon("2026-12-04"), completedAt: noon("2026-12-06") }, today, TZ)).toBe(today);
    expect(tabOf({ done: true, dueAt: noon("2026-12-04"), completedAt: noon("2026-12-05") }, today, TZ)).toBeNull();
  });
  it("names seven days starting today", () => {
    expect(weekFrom(today)).toHaveLength(7);
    expect(weekFrom(today)[0]).toBe(today);
    expect(weekFrom(today)[6]).toBe("2026-12-12");
  });
});

describe("named stars (a day with up to five)", () => {
  it("lays out 1 to 5 stars in one or two rows", () => {
    expect(rowsFor(1)).toEqual([1]);
    expect(rowsFor(3)).toEqual([3]);
    expect(rowsFor(4)).toEqual([2, 2]);
    expect(rowsFor(5)).toEqual([3, 2]);
    expect(rowsFor(0)).toEqual([]);
  });
  for (const width of [375, 390, 430]) {
    for (let n = 1; n <= MAX_NAMED; n++) {
      it(`${n} stars at ${width} px stay inside the sky and never overlap`, () => {
        const { slots, height } = namedLayout(n);
        expect(slots).toHaveLength(n);
        const boxes = slots.map((s) => ({ l: s.left * width, r: (s.left + s.width) * width, t: s.top, b: s.top + CARD_H }));
        for (const b of boxes) {
          expect(b.l).toBeGreaterThanOrEqual(-0.001);
          expect(b.r).toBeLessThanOrEqual(width + 0.001);
          expect(b.b).toBeLessThanOrEqual(height);
        }
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i];
            const c = boxes[j];
            const apart = a.r <= c.l + 0.001 || c.r <= a.l + 0.001 || a.b <= c.t || c.b <= a.t;
            expect(apart).toBe(true);
          }
      });
    }
  }
});

describe("counted stars (a heavy day)", () => {
  it("draws one star per to-do up to the cap, three rows of five at most", () => {
    expect(countLayout(6).shown).toBe(6);
    expect(countLayout(10).stars).toHaveLength(10);
    expect(countLayout(40).shown).toBe(MAX_STARS);
    expect(countLayout(0).stars).toHaveLength(0);
  });
  it("keeps every star inside the width on the second row's shift", () => {
    for (const s of countLayout(MAX_STARS).stars) {
      expect(s.left).toBeGreaterThan(0);
      expect(s.left).toBeLessThan(0.89);
    }
  });
});

describe("overdue words", () => {
  it("says from yesterday or how long ago, and nothing for today", () => {
    expect(overdueWords("2026-12-05", "2026-12-06")).toBe("from yesterday");
    expect(overdueWords("2026-12-01", "2026-12-06")).toBe("from 5 days ago");
    expect(overdueWords("2026-12-06", "2026-12-06")).toBe("");
  });
});

describe("a day's order", () => {
  it("puts dated to-dos first by time and undated ones after", () => {
    const items = [
      { id: "a", dueAt: null },
      { id: "b", dueAt: noon("2026-12-06") },
      { id: "c", dueAt: new Date("2026-12-06T14:00:00Z") },
    ];
    expect([...items].sort(byDue).map((x) => x.id)).toEqual(["c", "b", "a"]);
  });
});
