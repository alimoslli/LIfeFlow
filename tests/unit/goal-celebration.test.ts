import { describe, expect, it } from "vitest";
import { goalCelebrationTag, lowSpot } from "../../src/lib/goal-celebration";

describe("goal celebration banner", () => {
  it("says the goal's own percent, the one its card shows, not the milestone it passed", () => {
    const g = { name: "Emergency fund", savedCents: 412_000, targetCents: 600_000 };
    const cardPercent = Math.min(100, Math.round((g.savedCents / g.targetCents) * 100));
    expect(cardPercent).toBe(69);
    expect(goalCelebrationTag(g.name, cardPercent)).toBe("Emergency fund: 69%");
  });
  it("keeps the number between 0 and 100", () => {
    expect(goalCelebrationTag("A", 140)).toBe("A: 100%");
    expect(goalCelebrationTag("A", -3)).toBe("A: 0%");
  });
  it("plays low on the screen, below the hero at the top, on a phone and a laptop", () => {
    expect(lowSpot(390, 844).y).toBeGreaterThan(500);
    expect(lowSpot(1440, 900).y).toBeGreaterThan(600);
  });
});
