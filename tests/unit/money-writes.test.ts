import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isMoneyWrite } from "@/server/auth/money-writes";

/** Every `mutate("name")` in the app, literal names and the template ones written out. */
function mutateNames() {
  const names = new Set<string>();
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(f)) for (const m of readFileSync(p, "utf8").matchAll(/mutate\(\s*"([a-z_.]+)"/g)) names.add(m[1]);
    }
  };
  walk("src");
  // trashAction names `${kind}.delete`; the Plaid include switch is a ternary of two literals
  for (const k of ["task", "note", "event", "assignment", "shift", "transaction", "goal", "course", "project"]) names.add(`${k}.delete`);
  names.add("account.plaid.included").add("account.plaid.excluded");
  return [...names];
}

/** Words that mean money in an action name. Personal goals (goal.personal.*) are not money. */
/** Reviewed: changing the Money lock's own settings is a security setting with its own passkey check, not a money write. */
const NOT_MONEY = new Set([
  "money.lock_settings", // its own check: turning it off or lengthening the wait needs an unlock (passkey-actions.ts)
  "paycheck.create", // Work is outside the lock
  "goal.milestone_seen", // a background celebration marker, not a change the person makes
  "inbox.sender_add", // which addresses may forward mail: not money
  "inbox.sender_verify",
  "inbox.sender_remove",
]);
const LOOKS_LIKE_MONEY =
  /^(inbox|transaction|recurring|subscription|account|holding|paycheck|category_rule|budget|bill|goal(?!\.personal)|money|finance|plaid|integration\.plaid)/;

describe("every money write is on the Money lock's list (auth/money-writes.ts)", () => {
  it("a mutate name that looks like money is a money write", () => {
    const names = mutateNames();
    expect(names.length).toBeGreaterThan(50);
    const missed = names.filter((n) => LOOKS_LIKE_MONEY.test(n) && !NOT_MONEY.has(n) && !isMoneyWrite(n));
    expect(missed, `add these to money-writes.ts (or say why they aren't money): ${missed.join(", ")}`).toEqual([]);
  });

  it("and nothing that isn't money is locked", () => {
    for (const n of ["task.create", "goal.personal.create", "goal.personal.delete", "shift.create", "event.create", "course.create", "auth.password_changed"])
      expect(isMoneyWrite(n), n).toBe(false);
    for (const n of [
      "transaction.create",
      "recurring.create",
      "goal.contribution",
      "goal.delete",
      "account.plaid.excluded",
      "subscription.cancelled",
      "inbox.answer_question",
    ])
      expect(isMoneyWrite(n), n).toBe(true);
  });

  it("the offline replay's money change is on the list", () => {
    const src = readFileSync("src/server/services/offline.ts", "utf8");
    const kinds = [...src.matchAll(/kind: z\.literal\("([a-z_.]+)"\)/g)].map((m) => m[1]);
    expect(kinds).toContain("transaction.create");
    expect(kinds.filter((k) => LOOKS_LIKE_MONEY.test(k)).every(isMoneyWrite)).toBe(true);
  });

  it("every user-facing bank route checks the lock", () => {
    for (const r of ["integrations/plaid/sync", "integrations/plaid/link-token", "inbox/upload"])
      expect(readFileSync(`src/app/api/${r}/route.ts`, "utf8"), r).toContain("moneyLocked(user)");
  });
});
