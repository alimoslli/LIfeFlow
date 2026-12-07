import { describe, expect, it } from "vitest";
import { buildRequest, parseArgs } from "../../scripts/hq";
import {
  CONNECT,
  JOURNEY_STEPS,
  MOVES,
  READING_STEPS,
  SKILLS,
  STEP_HELP,
  STEP_LABEL,
  STORE_ITEMS,
  STORE_SEED,
  moveDetail,
  moveNumber,
} from "@/server/hq/growth";

const build = (argv: string[]) => buildRequest(`${argv[0]} ${argv[1]}`, parseArgs(argv), { sessionId: "session_01Mhcz6BYyF8TLLXwBiWcWyk" });

describe("growth page content", () => {
  it("has seven journey steps, each with words, and the outside four each say what connects them", () => {
    expect(JOURNEY_STEPS).toHaveLength(7);
    for (const s of JOURNEY_STEPS) expect(STEP_LABEL[s] && STEP_HELP[s]).toBeTruthy();
    for (const s of READING_STEPS) expect(CONNECT[s]).toMatch(/\w/);
  });

  it("has the ten ranked moves from the research, in order, each findable again by its marker", () => {
    expect(MOVES.map((m) => m.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const m of MOVES) expect(moveNumber(moveDetail(m))).toBe(m.n);
    expect(moveNumber("Getting found, move 1 of 10. x")).toBe(1);
    expect(moveNumber("Getting found, move 10 of 10. x")).toBe(10);
    expect(moveNumber("something else")).toBeNull();
    // only the domain move and the store listing are under way on 2026-12-07 (PLAN)
    expect(MOVES.filter((m) => m.underway).map((m) => m.n)).toEqual([1, 4]);
  });

  it("seeds a store record for every part, and no em dash or the word assistant anywhere users could read it", () => {
    for (const k of STORE_ITEMS) expect(STORE_SEED[k].state).toBeTruthy();
    const all = JSON.stringify([MOVES, STORE_SEED, SKILLS, CONNECT]);
    expect(all).not.toMatch(/—/);
    expect(all.toLowerCase()).not.toMatch(/assistant|companion/);
    expect(SKILLS.map((s) => s.name)).toEqual(["store-listing", "search-pages", "ai-answers", "direct-answers"]);
  });
});

describe("hq cli: growth", () => {
  it("growth store, reading and aicheck build the report bodies", () => {
    expect(build(["growth", "store", "--item", "name", "--state", "done", "--value", "Skylings: Student Planner"]).body).toEqual({
      type: "growth",
      kind: "store",
      item: "name",
      state: "done",
      value: "Skylings: Student Planner",
    });
    expect(
      build(["growth", "reading", "--step", "found", "--value", "12", "--period", "last 28 days", "--date", "2026-12-07", "--what", "search clicks"]).body,
    ).toEqual({
      type: "growth",
      kind: "reading",
      step: "found",
      value: 12,
      period: "last 28 days",
      asOf: "2026-12-07",
      what: "search clicks",
    });
    expect(build(["growth", "aicheck", "--date", "2026-12-07", "--prompts", "15", "--tool", "chatgpt=3:2", "--tool", "claude=0"]).body).toEqual({
      type: "growth",
      kind: "ai_check",
      ranOn: "2026-12-07",
      prompts: 15,
      tools: [
        { tool: "chatgpt", named: 3, correct: 2 },
        { tool: "claude", named: 0 },
      ],
    });
  });

  it("refuses a reading that is not a whole number and a tool with no number", () => {
    expect(() => build(["growth", "reading", "--step", "found", "--value", "-1", "--period", "x", "--date", "2026-12-07"])).toThrow();
    expect(() => build(["growth", "aicheck", "--date", "2026-12-07", "--prompts", "15", "--tool", "chatgpt"])).toThrow();
  });
});
