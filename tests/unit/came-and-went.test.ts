import { describe, expect, it } from "vitest";
import { cameAndWent, daySpent } from "@/server/services/finance/came-and-went";

const base = { periodKey: "month" as const, periodLabel: "Dec 1 to 6, 2026" };

describe("the one line under Spent and Came in", () => {
  it("says how much more went out", () => {
    const v = cameAndWent({ ...base, incomeCents: 121583, spentCents: 211508 });
    expect(v.line).toBe("$899 more went out than came in.");
    expect(v.sun).toBeCloseTo(121583 / 211508);
    expect(v.depth).toBe(1);
  });
  it("says how much more came in", () => {
    const v = cameAndWent({ ...base, incomeCents: 300000, spentCents: 120050 });
    expect(v.line).toBe("$1,800 more came in than went out.");
    expect(v.sun).toBe(1);
    expect(v.depth).toBeLessThan(1);
  });
  it("says the same when equal", () => {
    expect(cameAndWent({ ...base, incomeCents: 5000, spentCents: 5000 }).line).toBe("The same came in as went out.");
  });
  it("never rounds a small gap to $0", () => {
    expect(cameAndWent({ ...base, incomeCents: 5000, spentCents: 5040 }).line).toBe("$0.40 more went out than came in.");
  });
  it("says nothing has landed, and keeps the sun at the horizon", () => {
    const v = cameAndWent({ ...base, incomeCents: 0, spentCents: 125228 });
    expect(v.line).toBe("Nothing has landed yet this month.");
    expect(v.note).toBe("Dec 1 to 6, 2026. Pay counts the day it lands, never before.");
    expect(v.sun).toBe(0);
    expect(v.landed).toBe(false);
  });
  it("never counts income that hasn't landed: a negative total is nothing", () => {
    expect(cameAndWent({ ...base, incomeCents: -2000, spentCents: 100 }).line).toBe("Nothing has landed yet this month.");
  });
  it("words other ranges and filters plainly", () => {
    expect(cameAndWent({ ...base, periodKey: "last_month", incomeCents: 0, spentCents: 100 }).line).toBe("Nothing landed last month.");
    expect(cameAndWent({ ...base, periodKey: "90d", incomeCents: 0, spentCents: 100 }).line).toBe("Nothing landed in this time.");
    expect(cameAndWent({ ...base, incomeCents: 0, spentCents: 100, filtered: true }).line).toBe("Nothing came in for these filters.");
  });
  it("with nothing at all, the sun and reflection stay put without dividing by zero", () => {
    const v = cameAndWent({ ...base, incomeCents: 0, spentCents: 0 });
    expect(v.sun).toBe(0);
    expect(v.depth).toBe(0);
  });
  it("names hidden rows in the small print and no guilt words anywhere", () => {
    const v = cameAndWent({ ...base, incomeCents: 100, spentCents: 900, hiddenCount: 2 });
    expect(v.note).toContain("2 hidden");
    expect(`${v.line} ${v.note}`).not.toMatch(/overspen|slipp|missed|too much/i);
  });
});

describe("a day's total", () => {
  it("counts spending, takes refunds off, leaves out transfers, hidden rows and income", () => {
    expect(
      daySpent([
        { amountCents: -4117, kind: "expense", excluded: false },
        { amountCents: -1660, kind: "expense", excluded: false },
        { amountCents: 500, kind: "refund", excluded: false },
        { amountCents: -90000, kind: "transfer", excluded: false },
        { amountCents: -999, kind: "expense", excluded: true },
        { amountCents: 62000, kind: "income", excluded: false },
      ]),
    ).toBe(5277);
  });
  it("is never negative", () => {
    expect(daySpent([{ amountCents: 62000, kind: "refund", excluded: false }])).toBe(0);
  });
});
