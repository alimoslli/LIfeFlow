import { expect, test, type Browser, type Page } from "@playwright/test";
import { pool, signUp } from "./helpers";

const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E236 Instagram 330.0.0.0";
const PHONE = { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

test.afterAll(async () => {
  await pool.query("update app_access set waitlist_on = false");
});

async function waiting(browser: Browser, userAgent: string, standalone = false): Promise<Page> {
  const ctx = await browser.newContext({ ...PHONE, userAgent });
  if (standalone) await ctx.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  const page = await ctx.newPage();
  await pool.query("update app_access set waitlist_on = false");
  await signUp(page, "Maya Torres");
  await pool.query("update app_access set waitlist_on = true");
  await page.goto("/waitlist");
  await expect(page.getByRole("heading", { level: 1, name: /in line/ })).toBeVisible();
  return page;
}

const ask = (page: Page) => page.getByTestId("home-screen-ask");

test("iPhone Safari sees the two steps after the birthday, and Later is remembered", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await waiting(browser, SAFARI);
  await expect(ask(page)).toBeVisible();
  await expect(ask(page)).toContainText("Add to Home Screen");
  const later = ask(page).getByRole("button", { name: "Later" });
  expect((await later.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  await page.screenshot({ path: "test-results/home-screen-first.png" });
  await later.click();
  await expect(ask(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: /in line/ })).toBeVisible();
  await expect(ask(page)).toHaveCount(0);
});

test("it is not shown before the birthday is saved", async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ ...PHONE, userAgent: SAFARI });
  const page = await ctx.newPage();
  await signUp(page, "Noor Aziz", { onboarding: "stay" });
  await pool.query("update app_access set waitlist_on = true");
  await page.goto("/waitlist");
  await expect(page.getByRole("heading", { name: "First, when's your birthday?" })).toBeVisible();
  await expect(ask(page)).toHaveCount(0);
});

test("it is hidden in Instagram's browser", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await waiting(browser, INSTAGRAM);
  await expect(page.getByRole("heading", { name: "Every friend who joins moves you up." })).toBeVisible();
  await expect(ask(page)).toHaveCount(0);
});

test("it is hidden once installed (standalone)", async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await waiting(browser, SAFARI, true);
  await expect(page.getByRole("heading", { name: "Every friend who joins moves you up." })).toBeVisible();
  await expect(ask(page)).toHaveCount(0);
});
