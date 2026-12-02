import { describe, expect, it } from "vitest";
import { BOX_NOTCH_MIN, FOLD_SWIPE_PX, normalizeWheel } from "@/components/day-clock/input";

const ev = (deltaX: number, deltaY: number, deltaMode = 0, shiftKey = false) => ({ deltaX, deltaY, deltaMode, shiftKey });

describe("the box's pointing devices (docs/desktop/SPEC.md, Pointing devices)", () => {
  it("a trackpad swipe is a stream of small pixel steps, in either direction, never a notch", () => {
    for (const [dx, dy] of [
      [14, 0],
      [0, 9],
      [-22, 3],
      [3, -31],
      [0, 63],
    ])
      expect(normalizeWheel(ev(dx, dy), 16, true).kind).toBe("pixel");
  });
  it("a mouse wheel is a notch: whole line steps, or whole pixel steps of 100, 120 or 150, even when they come fast", () => {
    expect(normalizeWheel(ev(0, 3, 1), 200, true).kind).toBe("notch");
    expect(normalizeWheel(ev(0, -1, 1), 10, true).kind).toBe("notch");
    expect(normalizeWheel(ev(0, 100), 400, true).kind).toBe("notch");
    expect(normalizeWheel(ev(0, 120), 12, true).kind).toBe("notch");
    expect(normalizeWheel(ev(0, -150), 12, true).kind).toBe("notch");
  });
  it("shift turns a mouse wheel sideways, and the direction is kept", () => {
    const w = normalizeWheel(ev(0, 120, 0, true), 300, true);
    expect(w).toMatchObject({ axis: "x", kind: "notch" });
    expect(w.px).toBe(120);
    expect(normalizeWheel(ev(0, -120), 300, true).px).toBe(-120);
  });
  it("Today's own rule is unchanged: a fast whole step is not a notch there", () => {
    expect(normalizeWheel(ev(0, 120), 12).kind).toBe("pixel");
    expect(normalizeWheel(ev(0, 120), 300).kind).toBe("notch");
  });
  it("a notch on the wheel is an hour, and the fold swipe is a clear distance", () => {
    expect(BOX_NOTCH_MIN).toBe(60);
    expect(FOLD_SWIPE_PX).toBeGreaterThanOrEqual(60);
  });
});
