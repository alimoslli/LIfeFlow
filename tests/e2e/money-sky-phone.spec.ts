import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";
import { overlaps, seed } from "./money-sky-helpers";

/**
 * Money and Transactions in the "no boxes" look (owner's yes, 2026-12-06): nothing lies over anything. Every piece of text and
 * every picture on the page is measured, and no two may overlap. A month where pay landed and one where nothing did, and Extra
 * large text; sizes are the phone's short window here and a laptop in money-sky.spec.ts.
 */
for (const size of [{ name: "phone 390 x 664", width: 390, height: 664 }]) {
  test(`Money and Transactions: no text or picture overlaps another (${size.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    const email = await signUp(page, "Maya Torres");
    await seed(email);
    for (const text of ["normal", "xlarge"]) {
      await page.context().addCookies([{ name: "lf_text", value: text, url: page.url() }]);
      for (const path of ["/money", "/finances/transactions", "/finances/transactions?period=last_month"]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        if (path === "/money") await page.getByTestId("money-month").locator("summary").click();
        const r = await overlaps(page);
        expect(r.count, `${path} measured something`).toBeGreaterThan(10);
        expect(r.out, `${path} at ${text} text`).toEqual([]);
        expect(r.wide, `${path} sideways scroll`).toBeLessThanOrEqual(0);
      }
    }
  });
}

test("Transactions: the picture says it in one line, Find or filter opens the filters, Add stays", async ({ page }) => {
  test.setTimeout(120_000);
  const email = await signUp(page, "Maya Torres");
  await seed(email);
  await page.goto("/finances/transactions?period=last_month");
  const scene = page.getByTestId("spend-horizon");
  await expect(scene).toContainText("Came in");
  await expect(scene).toContainText("$1,215.83");
  await expect(scene).toContainText("Spent");
  await expect(page.getByTestId("came-and-went-line")).toHaveText(/^\$\d[\d,]* more (went out than came in|came in than went out)\.$/);
  // pay hasn't landed this month: the line says so and the sun stays at the horizon
  await page.goto("/finances/transactions");
  await expect(page.getByTestId("came-and-went-line")).toHaveText("Nothing has landed yet this month.");
  await expect(scene).toContainText("$0.00");
  // adding stays reachable: the add control puts a transaction first
  await page.locator("[data-add-slot]").click();
  await expect(page.getByRole("dialog", { name: "Bring it in" }).locator("[data-add-kind]").first()).toHaveAttribute("data-add-kind", "spend");
  await page.keyboard.press("Escape");
  // one link opens the search and filters in the sheet
  await page.getByRole("button", { name: /Find or filter/ }).click();
  const sheet = page.getByRole("dialog", { name: "Find or filter" });
  await expect(sheet.getByLabel("Search")).toBeVisible();
  await sheet.getByLabel("Category").selectOption({ label: "Food & Dining" });
  await sheet.getByRole("button", { name: "Show", exact: true }).click();
  await expect(page).toHaveURL(/category=/);
  // days are horizon lines with the day's total; a row has its pixel icon, not a letter circle
  await expect(
    page
      .getByRole("heading", { level: 2 })
      .filter({ hasText: /^(Today|Yesterday|\w{3}, \w{3} \d+)$/ })
      .first(),
  ).toBeVisible();
  await expect(page.locator("a.ms-row svg").first()).toBeVisible();
});

// the check itself must catch the bug it is here for: the skyling on its coins dragged over the amount
test("the overlap check flags a skyling lying over the amount", async ({ page }) => {
  const email = await signUp(page, "Maya Torres");
  await seed(email);
  await page.goto("/money");
  await page.waitForLoadState("networkidle");
  await page.addStyleTag({ content: ".ms-top-stand{left:0 !important;right:auto !important;bottom:40px !important}" });
  const r = await overlaps(page);
  expect(r.out.join("\n")).toMatch(/ms-top-stand|text/);
  expect(r.out.length).toBeGreaterThan(0);
});
