import { describe, expect, it } from "vitest";
import { optionalNumber } from "@/server/env";

// COO, 2026-12-06: a blank optional number setting means "not set", never 0 (a blank AI_GLOBAL_* ceiling paused the skyling).
describe("optional number settings", () => {
  it("reads blank as not set", () => {
    expect(optionalNumber.parse("")).toBeUndefined();
    expect(optionalNumber.parse(" ")).toBeUndefined();
    expect(optionalNumber.parse("\t")).toBeUndefined();
    expect(optionalNumber.parse(undefined)).toBeUndefined();
  });
  it("keeps a real zero and real numbers", () => {
    expect(optionalNumber.parse("0")).toBe(0);
    expect(optionalNumber.parse("12.5")).toBe(12.5);
    expect(optionalNumber.parse(" 3 ")).toBe(3);
  });
  it("still refuses what isn't a number, or is negative", () => {
    expect(optionalNumber.safeParse("abc").success).toBe(false);
    expect(optionalNumber.safeParse("-1").success).toBe(false);
  });
});
