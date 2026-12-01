import { z } from "zod";
import type { UserPreferences } from "../db/schema";
import type { UserScope } from "../db/with-user";
import type { SetupAsk } from "@/lib/first-questions";
import { ServiceError } from "./errors";
import { createMemory, listActiveMemories } from "./memory";
import { QUESTIONS, SETUP_QUESTIONS, questionByKey, type Question } from "./proactive/questions";

/**
 * The curious beat of the first minute (first-run spec, frames 4 to 6). Up to three questions, each skippable, never required;
 * setup finishes without them. A question is left out when the person already answered it (a saved memory that starts with its
 * own words, from here or from an Updates card), so nobody is asked the same thing twice. Answers are saved as the person's own
 * memories through `createMemory` (the same path the get-to-know cards use), editable and deletable in What the skyling knows.
 */
const isStudent = (prefs: UserPreferences | undefined) => prefs?.lifeStage === "student" || prefs?.lifeStage === "both";

const prefixOf = (q: Question) => q.memory("x").split(":")[0].toLowerCase();

const HINTS: Record<string, { hint: string; placeholder: string }> = {
  story: { hint: "Where you're at and where you're headed. A sentence is plenty.", placeholder: "Second year, bio major, working toward vet school" },
  goes_wrong: { hint: "Pick one, or tell me.", placeholder: "Or in your own words" },
  semester_win: { hint: "Pick one, or tell me.", placeholder: "Or in your own words" },
  working_toward: { hint: "A sentence is plenty. Pick one, or tell me.", placeholder: "Or in your own words" },
};

const WORKING_TOWARD_CHOICES = ["A better job", "Saving money", "Getting healthier", "Something of my own"];

/** Which of the three to ask now, in order, given what is already known. `pile` is the first tap answer for the middle one. */
export async function setupAsks(scope: UserScope, prefs: UserPreferences | undefined, pile: string): Promise<SetupAsk[]> {
  const saved = (await listActiveMemories(scope)).map((m) => m.content.toLowerCase());
  const known = (...qs: Question[]) => qs.some((q) => saved.some((s) => s.startsWith(prefixOf(q))));
  const student = isStudent(prefs);
  const semester = QUESTIONS.find((q) => q.key === "semester_win")!;
  const third = student ? semester : SETUP_QUESTIONS.find((q) => q.key === "working_toward")!;
  const story = SETUP_QUESTIONS[0];
  const wrong = SETUP_QUESTIONS[1];
  const out: SetupAsk[] = [];
  if (!known(story)) out.push({ key: story.key, ask: story.ask, choices: null, ...HINTS.story });
  if (!known(wrong))
    out.push({ key: wrong.key, ask: wrong.ask, choices: [pile, "Late nights", "Forgetting due dates", "Too little free time"], ...HINTS.goes_wrong });
  // a student's third is the semester question; "what I'm working toward after school" counts as answered too
  const after = QUESTIONS.find((q) => q.key === "after_school")!;
  if (!known(third) && !(student && known(after)))
    out.push({
      key: third.key,
      ask: third.ask,
      choices: student ? (semester.choices as string[]) : WORKING_TOWARD_CHOICES,
      ...HINTS[third.key],
    });
  return out;
}

const ANSWER = z.object({ key: z.string().min(1).max(40), answer: z.string().trim().min(1).max(200) });
const KEYS = new Set(["story", "goes_wrong", "semester_win", "working_toward"]);

/** Saves one answer as the person's own memory. Their words, trimmed to one line; nothing else is stored. */
export async function answerSetupAsk(scope: UserScope, input: { key: string; answer: string }) {
  const d = ANSWER.parse(input);
  const q = KEYS.has(d.key) ? questionByKey(d.key) : undefined;
  if (!q) throw new ServiceError("That question isn't one I ask here.");
  const answer = d.answer.replace(/\s+/g, " ").replace(/[.!\s]+$/, "");
  if (!answer) throw new ServiceError("Tell me a few words, or skip this one.");
  const { memory, duplicate } = await createMemory(scope, { content: q.memory(answer), category: q.category }, "user");
  return { memoryId: memory.id, duplicate };
}
