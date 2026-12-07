import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { pool, signUp } from "./helpers";
import { noSideScroll, signInOwner } from "./hq-room-helpers";

// HQ's Growth page (owner, 2026-12-07): the third page beside Home and Team. Owner-only like the rest of HQ (a 404 for anyone
// else), real records only: our own counts, "Not connected yet" with what connects it, the ten moves, the store, the AI check.

const E2E_DB = process.env.E2E_DATABASE_URL ?? "postgresql://budgetflow:budgetflow_dev@localhost:5432/budgetflow_e2e";

test("Growth is the owner's only: everyone else gets a 404", async ({ page, request }) => {
  test.setTimeout(90_000);
  expect((await request.get("/hq/growth", { maxRedirects: 0 })).status()).toBe(404);
  await signUp(page, "Regular Gus");
  expect((await page.goto("/hq/growth"))?.status()).toBe(404);
});

test("the owner sees the journey, the ten moves, the store, the AI check and the skills; nothing is invented", async ({ page }) => {
  test.setTimeout(120_000);
  await pool.query("delete from hq_growth");
  await pool.query("delete from hq_missions where detail like 'Getting found, move %'");
  await signInOwner(page);
  await page.goto("/hq/growth");
  await expect(page.getByRole("heading", { name: "Growth" })).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Headquarters pages" });
  await expect(tabs.getByRole("link", { name: "Growth" })).toHaveAttribute("aria-current", "page");

  const journey = page.getByTestId("journey");
  await expect(journey.locator("li.hq-step")).toHaveCount(7);
  // outside numbers: Not connected yet, with the one thing that connects it, never 0
  for (const s of ["found", "visits", "pageviews", "downloads"]) {
    const row = journey.locator(`[data-step="${s}"]`);
    await expect(row).toContainText("Not connected yet");
    await expect(row).not.toHaveAttribute("data-live", "");
  }
  await expect(journey.locator('[data-step="found"]')).toContainText("Search Console");
  // our own database: sign-ups count the people really there
  await expect(journey.locator('[data-step="signups"]')).toHaveAttribute("data-live", "");

  // before the seed the moves say so; no AI check has run
  await expect(page.getByTestId("moves").locator("li")).toHaveCount(10);
  await expect(page.getByTestId("moves").locator('[data-move="1"]')).toContainText("Not added yet");
  await expect(page.getByTestId("ai-check")).toContainText("No check run yet");
  await expect(page.getByTestId("ai-check")).toContainText("due after launch");
  await expect(page.getByTestId("skills").locator("li")).toHaveCount(4);

  // a reading posted for a step lights it with its period; a mission's real status shows
  await pool.query(
    `insert into hq_growth (key, data) values ('reading:found', '{"value":321,"period":"last 28 days","what":"search clicks","asOf":"2026-12-07"}')`,
  );
  await pool.query(
    `insert into hq_missions (role, title, detail, status, source) values ('developer', 'Getting found 1: x', 'Getting found, move 1 of 10. x', 'doing', 'import')`,
  );
  await page.reload();
  await expect(page.getByTestId("journey").locator('[data-step="found"]')).toContainText("321");
  await expect(page.getByTestId("journey").locator('[data-step="found"]')).toContainText("last 28 days");
  await expect(page.getByTestId("moves").locator('[data-move="1"]')).toContainText("Under way");
  expect(await noSideScroll(page)).toBe(true);
});

for (const [name, viewport, touch] of [
  ["phone", { width: 390, height: 844 }, true],
  ["laptop", { width: 1440, height: 900 }, false],
] as const) {
  test(`Growth on a ${name} has no side scroll, and a swipe or tap moves between the pages`, async ({ browser }) => {
    test.setTimeout(150_000);
    const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
    const page = await ctx.newPage();
    await signInOwner(page);
    await page.goto("/hq/growth");
    await expect(page.getByTestId("journey")).toBeVisible();
    expect(await noSideScroll(page)).toBe(true);
    await page.getByRole("navigation", { name: "Headquarters pages" }).getByRole("link", { name: "Team" }).click();
    await page.waitForURL(/\/hq\/team$/);
    await page.getByRole("navigation", { name: "Headquarters pages" }).getByRole("link", { name: "Growth" }).click();
    await page.waitForURL(/\/hq\/growth$/);
    await ctx.close();
  });

  // Screenshots for docs/design/2026-12-07-hq-growth (only when asked: GROWTH_SHOTS=1), after the real seed.
  test(`screenshot: Growth on a ${name}`, async ({ browser }) => {
    test.skip(!process.env.GROWTH_SHOTS, "only when GROWTH_SHOTS=1");
    test.setTimeout(150_000);
    await pool.query("delete from hq_growth");
    await pool.query("delete from hq_missions where detail like 'Getting found, move %'");
    execSync("npx tsx scripts/seed-growth.ts", { env: { ...process.env, DATABASE_URL: E2E_DB }, stdio: "inherit" });
    const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, colorScheme: "light" });
    const page = await ctx.newPage();
    await signInOwner(page);
    await page.goto("/hq/growth");
    await expect(page.getByTestId("moves").locator('[data-move="4"]')).toContainText("Under way");
    mkdirSync("docs/design/2026-12-07-hq-growth", { recursive: true });
    await page.screenshot({ path: `docs/design/2026-12-07-hq-growth/growth-${name}.png`, fullPage: true });
    await ctx.close();
  });
}
