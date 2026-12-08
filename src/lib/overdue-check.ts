/**
 * "Did you do it?" for open work nobody ticked (owner, 2026-12-08: "Assignments don't get ticked off unless I tick them").
 * Two days past due an open assignment or dated to-do leaves the wheel and the line and the skyling asks once. Nothing is
 * ever ticked by waiting (ADR 0031): only by a tap, a chat answer or a verified submission email. Unanswered, it stays in
 * To-dos and School as "Not sure" and stops asking.
 */
export const DAY_MS = 86_400_000;
/** Days past due before it leaves the wheel and the skyling asks. */
export const STALE_AFTER_DAYS = 2;
/** The question waits this long for an answer (days after it was asked, here counted from the due time: 2 + 7). */
export const NOT_SURE_AFTER_DAYS = 9;

/** Gone from the wheel and the line, and asked about. */
export const isStale = (dueAt: Date | null | undefined, now: Date) => !!dueAt && now.getTime() - dueAt.getTime() >= STALE_AFTER_DAYS * DAY_MS;
/** Nobody answered in time: kept in the lists, marked "Not sure", never asked again. */
export const isNotSure = (dueAt: Date | null | undefined, now: Date) => !!dueAt && now.getTime() - dueAt.getTime() >= NOT_SURE_AFTER_DAYS * DAY_MS;
/** Asked about now: stale but not yet "Not sure". */
export const isAskable = (dueAt: Date | null | undefined, now: Date) => isStale(dueAt, now) && !isNotSure(dueAt, now);

export type OverdueItem = { origin: "task" | "assignment"; id: string; title: string; course?: string | null; due: string };

export const OVERDUE_CHOICES = {
  done: "Yes, done",
  tomorrow: "Still on it: tomorrow",
  soon: "Still on it: in 3 days",
  week: "Still on it: next week",
  drop: "Drop it",
  tick: "Yes, tick it",
  notYet: "Not yet",
} as const;

export const overdueChoices = (): string[] => [
  OVERDUE_CHOICES.done,
  OVERDUE_CHOICES.tomorrow,
  OVERDUE_CHOICES.soon,
  OVERDUE_CHOICES.week,
  OVERDUE_CHOICES.drop,
];

/**
 * A batch card answers one thing per tap (accuracy rule: one tap never marks several things done). Each thing still on the card has
 * three buttons, in a fixed order, so a tap names exactly one thing and one answer. Two things with the same name get "(2)".
 */
const BATCH_ANSWERS = [OVERDUE_CHOICES.done, OVERDUE_CHOICES.tomorrow, OVERDUE_CHOICES.drop] as const;
const BATCH_WORDS = ["Done", "Tomorrow", "Drop"] as const;
export function batchChoices(titles: string[]): string[] {
  const seen = new Map<string, number>();
  const names = titles.map((t) => {
    const k = t.slice(0, 40);
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return n > 1 ? `${k} (${n})` : k;
  });
  return names.flatMap((n) => BATCH_WORDS.map((w) => `${w}: ${n}`));
}
/** Which thing (its place among those still on the card) and which answer a batch button means. */
export function decodeBatch(choices: string[], value: string): { index: number; answer: string } | null {
  const at = choices.indexOf(value);
  return at < 0 ? null : { index: Math.floor(at / 3), answer: BATCH_ANSWERS[at % 3] };
}
export const SUBMISSION_CHOICES: string[] = [OVERDUE_CHOICES.tick, OVERDUE_CHOICES.notYet];

export type OverdueAnswer = { kind: "done" } | { kind: "later"; days: number } | { kind: "drop" } | { kind: "none" };
/** What a chosen answer means; null for text that isn't one of ours. */
export function overdueAnswer(choice: string): OverdueAnswer | null {
  const C = OVERDUE_CHOICES;
  if (choice === C.done || choice === C.tick) return { kind: "done" };
  if (choice === C.tomorrow) return { kind: "later", days: 1 };
  if (choice === C.soon) return { kind: "later", days: 3 };
  if (choice === C.week) return { kind: "later", days: 7 };
  if (choice === C.drop) return { kind: "drop" };
  if (choice === C.notYet) return { kind: "none" };
  return null;
}
