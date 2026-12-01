import { describe, expect, it } from "vitest";
import { clockOfMinutes, firstProof } from "@/lib/first-proof";
import type { ClockCategory, ClockItem } from "@/lib/day-clock";

// Monday 2026-11-16, 8:00 AM. Days count from today's midnight: Tuesday is 1, Thursday is 3.
const TODAY = "2026-11-16";
const NOW = 8 * 60;
let n = 0;
const t = (h: number, m = 0) => h * 60 + m;
const base = (p: Partial<ClockItem>): ClockItem => ({
  id: `i${n++}`,
  kind: "block",
  cat: "class",
  icon: "x",
  title: "Thing",
  start: 0,
  end: null,
  allDay: false,
  href: "/",
  source: "",
  subtitle: null,
  origin: "event",
  ...p,
});
const block = (day: number, from: [number, number?], to: [number, number?], title: string, cat: ClockCategory = "class") =>
  base({ kind: "block", cat, title, start: day * 1440 + t(...from), end: day * 1440 + t(...to), origin: cat === "work" ? "shift" : "event" });
const due = (day: number, at: [number, number?], title: string) =>
  base({ kind: "due", cat: "due", title, start: day * 1440 + t(...at), end: null, origin: "assignment" });

// ten made-up weeks, students first
const WEEKS: { name: string; items: ClockItem[]; kind: string; has: string[]; not?: string[] }[] = [
  {
    name: "student with a job: lab ends 4:00, shift starts 4:30",
    items: [block(1, [10], [11], "Calculus"), block(3, [13], [16], "Bio lab"), block(3, [16, 30], [21], "Target", "work"), due(4, [23, 59], "Quiz 4")],
    kind: "tight",
    has: ["Thursday", "Bio lab ends at 4:00 PM", "Target starts at 4:30 PM", "30 minutes"],
  },
  {
    name: "two classes back to back are not a meeting",
    items: [block(1, [9], [10], "Chem"), block(1, [10], [11], "Calculus")],
    kind: "next",
    has: ["Chem is next", "tomorrow at 9:00 AM", "Nothing in your next 7 days bumps into anything else"],
  },
  {
    name: "a class and a shift that overlap",
    items: [block(2, [15], [17], "Stats"), block(2, [16, 30], [20], "Cafe", "work")],
    kind: "clash",
    has: ["Wednesday", "Stats runs 3:00 PM to 5:00 PM", "Cafe starts at 4:30 PM", "overlap"],
  },
  {
    name: "two things due the same night",
    items: [block(1, [9], [10], "History"), due(2, [23, 59], "Lab report"), due(2, [23, 59], "Essay draft")],
    kind: "late",
    has: ["Wednesday night", "Essay draft is due at 11:59 PM", "Lab report at 11:59 PM"],
  },
  {
    name: "Canvas only, nothing due for days, one class",
    items: [block(4, [10], [11, 15], "Econ")],
    kind: "next",
    has: ["Econ is next: Friday at 10:00 AM", "only thing on your sky this week"],
  },
  {
    name: "two shifts, no classes (worker): not a meeting",
    items: [block(1, [17], [21], "Target", "work"), block(2, [17], [21], "Target", "work")],
    kind: "next",
    has: ["Target is next: tomorrow at 5:00 PM"],
  },
  {
    name: "a gap of 90 minutes is not tight",
    items: [block(0, [12], [13], "Physics"), block(0, [14, 30], [18], "Cafe", "work")],
    kind: "next",
    has: ["Physics is next: today at 12:00 PM"],
    not: ["tight"],
  },
  {
    name: "class ends, shift starts right away (no time between)",
    items: [block(0, [14], [15, 15], "Spanish"), block(0, [15, 15], [19], "Bookstore", "work")],
    kind: "tight",
    has: ["Today: your Spanish ends at 3:15 PM", "No time between them"],
  },
  {
    name: "things already past or done are never named",
    items: [block(0, [6], [7], "Early run"), { ...due(1, [20], "Done essay"), done: true }, block(2, [10], [11], "Art")],
    kind: "next",
    has: ["Art is next"],
    not: ["Early run", "Done essay"],
  },
  {
    name: "one item beyond 7 days and a sunny week: nothing to name",
    items: [block(9, [10], [11], "Far class")],
    kind: "none",
    has: [],
  },
  {
    name: "an all-day item never meets anything",
    items: [base({ title: "Fall break", allDay: true, start: 1440, end: null }), block(1, [9], [10], "Music")],
    kind: "next",
    has: ["Music is next"],
    not: ["Fall break"],
  },
  {
    name: "tight beats late; the earliest tight spot is named",
    items: [
      due(1, [22], "Reading"),
      due(1, [23], "Quiz"),
      block(2, [12], [13], "Lab"),
      block(2, [13, 20], [17], "Gap Shift", "work"),
      block(0, [11], [12], "Writing"),
      block(0, [12, 40], [16], "Early Shift", "work"),
    ],
    kind: "tight",
    has: ["Today: your Writing ends at 12:00 PM", "Early Shift starts at 12:40 PM"],
  },
  {
    name: "a bank or money item is not a real saved week item",
    items: [base({ title: "Rent", origin: "bill", kind: "due", cat: "due", start: 1440 + t(20), end: null }), block(3, [9], [10], "Chem")],
    kind: "next",
    has: ["Chem is next"],
    not: ["Rent"],
  },
  {
    name: "working adult: kid's game on Saturday, two shifts",
    items: [block(5, [10], [12], "Maya's game", "other"), block(1, [8], [16], "Warehouse", "work"), block(3, [8], [16], "Warehouse", "work")],
    kind: "next",
    has: ["Warehouse is next: tomorrow at 8:00 AM"],
  },
  {
    name: "the same title in emoji form reads plainly",
    items: [block(1, [9], [10], "🧪 Bio lab"), block(1, [10, 30], [14], "Target", "work")],
    kind: "tight",
    has: ["your Bio lab ends at 10:00 AM"],
    not: ["🧪"],
  },
];

describe("the first proof: only saved items, only what really meets", () => {
  it("covers at least 10 made-up weeks", () => expect(WEEKS.length).toBeGreaterThanOrEqual(10));
  for (const w of WEEKS) {
    it(w.name, () => {
      const p = firstProof(w.items, TODAY, NOW);
      expect(p.kind).toBe(w.kind);
      for (const s of w.has) expect(p.line).toContain(s);
      for (const s of w.not ?? []) expect(p.line).not.toContain(s);
      if (w.kind === "none") {
        expect(p.stopId).toBeNull();
        expect(p.line).toBe("");
      } else {
        // the stop is one of the saved items, never made up
        expect(w.items.map((i) => i.id)).toContain(p.stopId);
      }
      // house rules: no em dash, no guilt words
      expect(p.line).not.toMatch(/—|slipping|missed/);
    });
  }

  it("says how many of each it read", () => {
    const p = firstProof(WEEKS[0].items, TODAY, NOW);
    expect(p.counts).toBe("2 classes, 1 shift, 1 due date");
  });

  it("formats minutes as a clock", () => {
    expect(clockOfMinutes(0)).toBe("12:00 AM");
    expect(clockOfMinutes(16 * 60 + 30)).toBe("4:30 PM");
    expect(clockOfMinutes(1440 + 9 * 60)).toBe("9:00 AM");
  });
});
