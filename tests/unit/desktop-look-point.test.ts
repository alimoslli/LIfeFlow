import { describe, expect, it } from "vitest";
import { FRAMES, GRID, pixels } from "@/components/day-clock/companion";
import { shellCanLook, withFallbacks } from "@/components/desktop/bridge";
import { companionOf } from "@/lib/companions";
import { LOOK_UNAVAILABLE_OLD_APP } from "@/lib/screen-point";

// An older copy of Skylings for Mac has no look now and no pointing: the page never breaks, and says so in words (owner's yes, 2026-12-03).
describe("an older app and the new calls", () => {
  it("look now and pointing answer 'not available in this version' and the page keeps working", async () => {
    const old = withFallbacks({ setInteractive() {} });
    expect(await old.lookNow()).toEqual({ ok: false, reason: LOOK_UNAVAILABLE_OLD_APP });
    expect(await old.pointAt({ x: 0.5, y: 0.5, reduced: false })).toEqual({ ok: false, reason: LOOK_UNAVAILABLE_OLD_APP });
    expect(() => old.pointEnd()).not.toThrow();
    expect(old.onPoint(() => {})).toBeTypeOf("function");
    expect(old.onPointPose(() => {})).toBeTypeOf("function");
    expect(LOOK_UNAVAILABLE_OLD_APP).toMatch(/isn't available in this version/);
  });

  it("a call is offered the look only when the shell can really take one (an older app has no lookNow)", () => {
    const g = globalThis as unknown as { window?: { lifeflowDesktop?: Record<string, unknown> } };
    expect(shellCanLook()).toBe(false); // no bridge here at all
    g.window = { lifeflowDesktop: { setInteractive() {} } };
    expect(shellCanLook()).toBe(false);
    g.window = { lifeflowDesktop: { lookNow: async () => ({ ok: false, reason: "x" }) } };
    expect(shellCanLook()).toBe(true);
    delete g.window;
  });
});

describe("the pointing pose", () => {
  it("has two frames, an arm out to the side, and every pixel sits on the 24 x 24 grid for the whole cast, by day and at night", () => {
    expect(FRAMES.point).toHaveLength(2);
    expect(FRAMES.point.every((f) => f.arms === "point")).toBe(true);
    for (const key of ["dawn", "ray", "goldie", "star", "moon"])
      for (const night of [false, true])
        for (let f = 0; f < FRAMES.point.length; f++)
          for (const [x, y] of pixels(companionOf(key), "point", f, night)) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThan(GRID);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThan(GRID);
          }
  });
});
