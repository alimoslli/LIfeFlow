import type { UserPreferences } from "@/server/db/schema";

export type LifeStage = NonNullable<UserPreferences["lifeStage"]>;
export type LifeAreas = { school: boolean; work: boolean };

/** Which parts of the app the user sees. Unknown (older accounts) shows everything; hidden parts keep their data. */
export function lifeAreas(stage: UserPreferences["lifeStage"]): LifeAreas {
  return { school: stage !== "working" && stage !== "life", work: stage !== "student" && stage !== "life" };
}

/** Three things to try with Jarvis first, picked for the user's week. */
export function starterIdeas(stage: UserPreferences["lifeStage"]): string[] {
  const a = lifeAreas(stage);
  return [
    a.school ? "Here's my syllabus. Add every due date." : "What do I have going on this week?",
    a.work ? "Add my shifts from this screenshot of my schedule." : "Remind me to call home on Sunday at 6.",
    "Where did my money go this month?",
  ];
}

/** The one life place in the dock, between Money and More (owner, 2026-12-06, "one way to move"). */
export type LifeSlot = "school" | "work" | null;

/**
 * School for someone with classes, Work for someone with a job and no classes, nothing for someone with neither. Real records
 * come first (classes or class events; jobs or shifts); the saved life stage only decides when there are none yet. With both,
 * School, and Work stays a door in More.
 */
export function lifeSlot(has: { school: boolean; work: boolean }, stage: UserPreferences["lifeStage"]): LifeSlot {
  if (has.school) return "school";
  if (has.work) return "work";
  if (stage === "student" || stage === "both") return "school";
  if (stage === "working") return "work";
  return null;
}
