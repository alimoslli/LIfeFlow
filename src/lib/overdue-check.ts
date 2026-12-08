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
  allDone: "Yes, all done",
  allTomorrow: "Still on them: tomorrow",
  allWeek: "Still on them: next week",
  allDrop: "Drop them all",
  tick: "Yes, tick it",
  notYet: "Not yet",
} as const;

export const overdueChoices = (many: boolean): string[] =>
  many
    ? [OVERDUE_CHOICES.allDone, OVERDUE_CHOICES.allTomorrow, OVERDUE_CHOICES.allWeek, OVERDUE_CHOICES.allDrop]
    : [OVERDUE_CHOICES.done, OVERDUE_CHOICES.tomorrow, OVERDUE_CHOICES.soon, OVERDUE_CHOICES.week, OVERDUE_CHOICES.drop];
export const SUBMISSION_CHOICES: string[] = [OVERDUE_CHOICES.tick, OVERDUE_CHOICES.notYet];

export type OverdueAnswer = { kind: "done" } | { kind: "later"; days: number } | { kind: "drop" } | { kind: "none" };
/** What a chosen answer means; null for text that isn't one of ours. */
export function overdueAnswer(choice: string): OverdueAnswer | null {
  const C = OVERDUE_CHOICES;
  if (choice === C.done || choice === C.allDone || choice === C.tick) return { kind: "done" };
  if (choice === C.tomorrow || choice === C.allTomorrow) return { kind: "later", days: 1 };
  if (choice === C.soon) return { kind: "later", days: 3 };
  if (choice === C.week || choice === C.allWeek) return { kind: "later", days: 7 };
  if (choice === C.drop || choice === C.allDrop) return { kind: "drop" };
  if (choice === C.notYet) return { kind: "none" };
  return null;
}
