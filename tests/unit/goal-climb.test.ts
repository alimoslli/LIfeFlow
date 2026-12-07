import { describe, expect, it } from "vitest";
import { climbCurve, CLOUD_GAP_REM, curvePath, END_X, MAX_SHARE, shareOf, standAt, START_X } from "@/lib/goal-climb";

const curve = climbCurve(236);

describe("where the skyling stands on the way to a flag", () => {
  it("stands at the start for nothing done, inside the screen's left edge", () => {
    const s = standAt(curve, 0);
    expect(s.t).toBe(0);
    expect(s.at.x).toBeCloseTo(START_X, 5);
    // a 48 px skyling centred there fits at 375 wide
    expect(s.at.x * 375 - 24).toBeGreaterThanOrEqual(0);
  });
  it("moves a little for a tiny share", () => {
    const a = standAt(curve, 0);
    const b = standAt(curve, 0.02);
    expect(b.at.x).toBeGreaterThan(a.at.x);
    expect(b.t).toBeGreaterThan(0);
    expect(b.t).toBeLessThan(0.1);
  });
  it("goes further along for more done, and always higher or level as it climbs", () => {
    let last = standAt(curve, 0);
    for (const p of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const s = standAt(curve, p);
      expect(s.t).toBeGreaterThan(last.t);
      expect(s.at.x).toBeGreaterThan(last.at.x);
      expect(s.at.y).toBeLessThanOrEqual(last.at.y + 0.001);
      last = s;
    }
  });
  it("reaches the end of the path when done, never past it, and the cloud starts clear of the skyling", () => {
    const near = standAt(curve, 0.99);
    const full = standAt(curve, 1);
    const over = standAt(curve, 4);
    expect(near.t).toBeLessThan(full.t);
    expect(over.t).toBe(full.t);
    expect(full.t).toBeCloseTo(1, 3);
    expect(full.at.x).toBeCloseTo(END_X, 3);
    // at default and Extra large text (the rem is 16 and 20 px): a 3 rem skyling centred on the end, and the 96 px cloud that
    // starts CLOUD_GAP_REM past it, both inside the sky
    for (const rem of [16, 20]) {
      for (const width of [375, 390, 430, 640]) {
        expect(full.at.x * width + 1.5 * rem + 4).toBeLessThanOrEqual(END_X * width + CLOUD_GAP_REM * rem);
        expect(END_X * width + CLOUD_GAP_REM * rem + 96).toBeLessThanOrEqual(width);
      }
    }
    expect(MAX_SHARE).toBe(1);
  });
  it("treats a negative share as the start", () => {
    expect(standAt(curve, -3).t).toBe(0);
  });
  it("draws gold and dots as paths that join where the skyling stands", () => {
    const { t } = standAt(curve, 0.5);
    expect(curvePath(curve, 0, t).startsWith("M")).toBe(true);
    const gold = curvePath(curve, 0, t).split("L").pop();
    const dots = curvePath(curve, t, 1).split("L")[0].replace("M", "");
    expect(gold).toBe(dots);
  });
  it("ends at the cloud", () => {
    const last = curvePath(curve, 0, 1).split("L").pop()!.split(" ");
    expect(Number(last[0])).toBeCloseTo(END_X * 1000, 0);
  });
});

describe("share done", () => {
  it("is done over total, held between 0 and 1, and unknown without a number", () => {
    expect(shareOf(4120, 6000)).toBeCloseTo(0.6867, 3);
    expect(shareOf(0, 12)).toBe(0);
    expect(shareOf(15, 12)).toBe(1);
    expect(shareOf(null, 12)).toBeNull();
    expect(shareOf(3, null)).toBeNull();
    expect(shareOf(3, 0)).toBeNull();
  });
});
