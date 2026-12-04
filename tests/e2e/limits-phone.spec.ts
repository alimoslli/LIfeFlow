import { expect, test } from "@playwright/test";
import { queryAsUser, signUp } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

/**
 * A monthly limit set by telling the skyling shows on Money's "Where it went" as "$212 of $300", plainly: no percent, no
 * new bar (owner's yes, 2026-12-04; docs/backlog/2026-12-04-skyling-budgets.md). The first 7 days of a month show last
 * month there, so this runs from the 8th (a picture run sets the server's clock with E2E_SERVER_NODE_OPTIONS).
 */
test("a limit reads 'of $300' on its category in Where it went", async ({ page }) => {
  const day = Number(new Date().toISOString().slice(8, 10));
  const clock = process.env.LF_TEST_CLOCK;
  test.skip(!clock && day <= 7, "Where it went shows last month for the first 7 days");
  const now = clock ? new Date(clock) : new Date();
  const month = `${now.toISOString().slice(0, 7)}-01`;
  const on = (d: number) => `${now.toISOString().slice(0, 7)}-${String(d).padStart(2, "0")}`;

  const email = await signUp(page, "Lena Park");
  const me = `current_setting('app.user_id')::uuid`;
  await queryAsUser(
    email,
    `insert into financial_accounts (user_id, name, type, subtype, current_balance_cents) values (${me}, 'Checking', 'depository', 'checking', 184000)`,
  );
  const spend = (cat: string, date: string, what: string, cents: number) =>
    queryAsUser(
      email,
      `insert into transactions (user_id, account_id, date, description, merchant_name, amount_cents, kind, category_id)
       select ${me}, a.id, $2::date, $3, $3, $4, 'expense', c.id
       from financial_accounts a, categories c where a.user_id = ${me} and c.user_id = ${me} and c.name = $1`,
      [cat, date, what, -cents],
    );
  await spend("Groceries", on(2), "Trader Joe's", 6400);
  await spend("Restaurants", on(4), "Chipotle", 3800);
  await spend("Groceries", on(6), "Kroger", 7200);
  await spend("Food Delivery", on(7), "DoorDash", 3800);
  await spend("Clothing", on(5), "Uniqlo", 6400);
  await spend("Gas", on(3), "Shell", 4800);
  for (const [cat, cents] of [
    ["Food & Dining", 30000],
    ["Shopping", 20000],
  ] as const)
    await queryAsUser(
      email,
      `insert into budgets (user_id, month, category_id, limit_cents, carry_cents)
       select ${me}, $2::date, c.id, $3, $3 from categories c where c.user_id = ${me} and c.name = $1`,
      [cat, month, cents],
    );

  await page.goto("/money");
  await page.getByTestId("money-month").locator("summary").click();
  const where = page.getByRole("region", { name: "Where it went" });
  await expect(where.getByText("Food & Dining")).toBeVisible();
  const food = where.locator("li", { hasText: "Food & Dining" });
  await expect(food).toContainText("$212");
  await expect(food.getByTestId("limit-of")).toHaveText("of $300");
  await expect(where.locator("li", { hasText: "Shopping" }).getByTestId("limit-of")).toHaveText("of $200");
  // no limit, no "of"
  await expect(where.locator("li", { hasText: "Transportation" }).getByTestId("limit-of")).toHaveCount(0);
  // plainly: no percent anywhere in it
  expect(await where.innerText()).not.toMatch(/%/);
  if (process.env.PICTURE_DIR) {
    await where.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${process.env.PICTURE_DIR}/where-it-went-limits.png` });
  }
});
