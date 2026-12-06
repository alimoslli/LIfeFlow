import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Owner, 2026-12-06: Health values reach the model only through the get_health_summary tool. No other file in the
// assistant's code may import the health service, so nothing puts Health values into a prompt or context by accident.
const ROOT = join(process.cwd(), "src/server/jarvis");
const ALLOWED = "tools/health.ts";
const HEALTH_IMPORT =
  /(?:from|import|require)\s*\(?\s*["'](?:@\/server\/services\/health|(?:\.\.?\/)+(?:server\/)?services\/health|(?:\.\.?\/)+health)(?:\/[^"']*)?["']/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|mts)$/.test(n) ? [p] : [];
  });
}

describe("Health data reaches the model only through get_health_summary", () => {
  it("no file under src/server/jarvis except tools/health.ts imports the health service", () => {
    const offenders = files(ROOT)
      .map((f) => relative(ROOT, f))
      .filter((f) => f !== ALLOWED)
      .filter((f) => HEALTH_IMPORT.test(readFileSync(join(ROOT, f), "utf8")));
    expect(offenders).toEqual([]);
  });

  it("the allowed file still imports it (so the guard is looking at the right thing)", () => {
    expect(HEALTH_IMPORT.test(readFileSync(join(ROOT, ALLOWED), "utf8"))).toBe(true);
  });

  it("the pattern catches the usual shapes", () => {
    for (const line of [
      `import { healthSummary } from "@/server/services/health";`,
      `import { healthSummary } from "../../services/health";`,
      `const h = await import("../services/health");`,
    ])
      expect(HEALTH_IMPORT.test(line)).toBe(true);
    expect(HEALTH_IMPORT.test(`import { x } from "./tools/health";`)).toBe(false);
  });
});
