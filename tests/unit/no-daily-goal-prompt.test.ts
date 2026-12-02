import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { KIND_LABELS } from "@/lib/jarvis-voice";
import { GROUP_TOOLS } from "@/server/jarvis/tool-groups";

// Owner, 2026-11-06 (vision 15, item 11): "No daily 'how did you work toward your goals?' prompt. Progress comes from the data."
describe("no daily goal prompt", () => {
  it("has no such message kind and no skill that asks it", () => {
    expect(Object.keys(KIND_LABELS)).not.toContain("goal_checkin");
    const skill = readFileSync("skills/goal-progress/SKILL.md", "utf8");
    expect(skill).toMatch(/Never ask "how did today go/);
    expect(skill).not.toMatch(/^2\. Ask one short question/m);
  });
  it("still lets a person tell their skyling what they did (the tool stays)", () => {
    expect(Object.values(GROUP_TOOLS).flat()).toContain("log_goal_checkin");
  });
});
