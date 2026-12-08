import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { safeStopId } from "@/lib/today-stop";

const SAFE = /^[A-Za-z0-9:_-]{1,120}$/;

describe("a stop's id in the widget's links", () => {
  it.each([
    "event:5f0c2b7e-1d1a-4b7a-9d11-0a1b2c3d4e5f:2026-12-07T16:00:00.000Z",
    "shift:5f0c2b7e-1d1a-4b7a-9d11-0a1b2c3d4e5f",
    "assignment:5f0c2b7e-1d1a-4b7a-9d11-0a1b2c3d4e5f",
    "task:5f0c2b7e-1d1a-4b7a-9d11-0a1b2c3d4e5f",
    "event:x|y@z.com:2026-12-07T16:00:00+05:30",
    "bill:a b/c?d=e&f#g",
  ])("%s becomes one the app opens", (key) => {
    const safe = safeStopId(key);
    expect(safe).toMatch(SAFE);
    expect(safeStopId(safe)).toBe(safe); // already safe: unchanged, so either form names the same stop
  });
  it("is at most 120 characters", () => expect(safeStopId("a".repeat(300)).length).toBe(120));
  it("the day clock finds a stop by its real id or its safe one", () => {
    const engine = readFileSync(new URL("../../src/components/day-clock/engine.ts", import.meta.url), "utf8");
    expect(engine).toContain("safeStopId(x.id) === id");
    expect(engine).toMatch(/show\(id: string\) \{\s*id = canonicalStop\(id\)/);
    expect(engine).toMatch(/look\(id: string\) \{\s*id = canonicalStop\(id\)/);
  });
});
