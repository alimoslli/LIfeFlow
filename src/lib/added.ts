/**
 * What the add sheet and the add forms put on the person's sky, and how the skyling says so when it lands (owner, 2026-12-06:
 * "the landed step is said by the skyling in its own words, with a proper Undo"). `AddedKind` is what a real Undo can take back.
 */
export const ADDED_KINDS = ["task", "event", "assignment", "shift", "transaction", "goal", "personal_goal", "milestone", "bill", "course"] as const;
export type AddedKind = (typeof ADDED_KINDS)[number];
export type Added = { kind: AddedKind; id: string; title: string };

const WHERE: Record<AddedKind, string> = {
  task: "your to-dos",
  event: "your calendar",
  assignment: "your due dates",
  shift: "your shifts",
  transaction: "your activity",
  goal: "your goals",
  personal_goal: "your goals",
  milestone: "your milestones",
  bill: "your bills",
  course: "your classes",
};

/** One short first-person line, in the skyling's voice. The title is the person's own words, cut so a long one stays one line. */
export function landedWords(a: Added): string {
  // a shift has no name of its own to say back
  if (a.kind === "shift") return "I added your shift.";
  const t = a.title.trim().length > 48 ? `${a.title.trim().slice(0, 47)}…` : a.title.trim();
  return `I put "${t}" on ${WHERE[a.kind]}.`;
}
