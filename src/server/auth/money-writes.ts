/**
 * Money writes respect the Money lock (COO, 2026-12-08, a pre-approved security fix): a lock that can be written through isn't a lock.
 * `mutate` refuses these action names while Money is locked in this session, with one plain sentence and nothing else about the lock.
 * Plaid syncs and crons are not user writes and never pass through here. A new money action must be listed (tests/unit/money-writes.test.ts
 * fails on a `mutate` name that looks like money and isn't).
 */
export const MONEY_LOCKED_LINE = "Unlock Money to change this.";

/** Every action that writes money: transactions, bills and subscriptions, accounts and holdings, money goals and budgets, pay, category rules. */
// Paychecks live on Work, which is outside the lock (owner: only money goals and Money's pages sit behind it), so they aren't listed.
const MONEY_PREFIXES = ["transaction.", "recurring.", "subscription.", "account.", "holding.", "category_rule.", "budget."];
const MONEY_NAMES = new Set([
  "goal.create",
  "goal.update",
  "goal.archive",
  "goal.contribution",
  "goal.delete", // a money goal to the trash (trashAction names it `${kind}.delete`; personal goals are goal.personal.*)
  "integration.plaid.disconnected",
  // the inbox files bills, spends and paychecks from a photo or an email; while locked it files nothing (a schedule can wait a minute)
  "inbox.file_suggestion",
  "inbox.answer_question",
  "inbox.undo",
]);

export const isMoneyWrite = (name: string) => MONEY_NAMES.has(name) || MONEY_PREFIXES.some((p) => name.startsWith(p));

/** What a deleted money item is called while Money is locked (Settings › Privacy and your data). */
export const LOCKED_MONEY_LABEL = "A money item";

/** Kinds the add sheet's Undo can take back that hold money (`add.undo` checks these itself; the action's name covers every kind). */
export const MONEY_ADDED_KINDS = new Set(["transaction", "goal", "bill"]);

/** Trash kinds that hold money (their delete and restore are money writes). */
export const MONEY_TRASH_KINDS = new Set(["transaction", "goal", "budget"]);

/** The trash list as shown while Money is locked: a money item keeps its place and date but not its name. */
export const hideMoneyLabels = <T extends { kind: string; label: string }>(items: T[]) =>
  items.map((i) => (MONEY_TRASH_KINDS.has(i.kind) ? { ...i, label: LOCKED_MONEY_LABEL } : i));
