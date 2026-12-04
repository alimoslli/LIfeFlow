import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getTool } from "@/server/jarvis/registry";

// A limit is set or ended only when the person asked for it (QA money review, 2026-12-04): nothing else in code can
// tell a limit they asked for from one the model chose, so the tools' own rules and the skill say it in plain words.
describe("limits only when asked", () => {
  it("set_budget, remove_budget and apply_budget_plan say they run only on the person's own ask", () => {
    expect(getTool("set_budget")!.description).toMatch(/Only when the person asked for that limit in this conversation; never one they didn't ask for/);
    expect(getTool("remove_budget")!.description).toMatch(/Only when the person asked to end that limit in this conversation/);
    expect(getTool("apply_budget_plan")!.description).toMatch(
      /only after the user agreed to a plan from suggest_budgets in this conversation; never a limit they didn't agree to/,
    );
  });

  it("the skill tells it never to add a limit they didn't ask for", () => {
    const skill = readFileSync("skills/spending-limits/SKILL.md", "utf8");
    expect(skill).toMatch(/Set or remove a limit only when the person asked for that limit in this conversation\. Never add one they didn't ask for/);
  });

  it("every way a limit is saved says it carries on every month", () => {
    expect(getTool("set_budget")!.description).toMatch(/every month after until changed or removed/);
    expect(getTool("apply_budget_plan")!.description).toMatch(/carrying on every month until changed or removed/);
    expect(getTool("suggest_budgets")!.description).toMatch(/limits carry on every month until they're changed or removed/);
  });
});
