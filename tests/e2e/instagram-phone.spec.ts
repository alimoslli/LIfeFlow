import { expect, test, type Browser, type Page } from "@playwright/test";
import { pool, signUp } from "./helpers";

// The Instagram bridge (owner, 2026-12-01): the first look stays smooth inside Instagram (nothing on the front page or sign-up);
// after they join, the waitlist page offers one tap to Safari, with the steps and Copy link as the backup.
const IG = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E236 Instagram 330.0.0.0";
const TIKTOK =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_33.0 BytedanceWebview/d8a21c6";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const PHONE = { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SHOTS = "/tmp/claude-0/-workspace-LIfeFlow/f88947bb-17ba-59ee-934a-43df1518cad1/scratchpad/instagram-bridge";

test.afterAll(async () => {
  await pool.query("update app_access set waitlist_on = false");
});

async function waiting(browser: Browser, userAgent: string): Promise<Page> {
  const ctx = await browser.newContext({ ...PHONE, userAgent });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await ctx.newPage();
  await pool.query("update app_access set waitlist_on = false");
  await signUp(page, "Maya Torres");
  await pool.query("update app_access set waitlist_on = true");
  await page.goto("/waitlist");
  await expect(page.getByRole("heading", { level: 1, name: /in line/ })).toBeVisible();
  return page;
}

test("inside Instagram the front page and sign-up stay clean", async ({ browser }) => {
  const page = await (await browser.newContext({ ...PHONE, userAgent: IG })).newPage();
  await page.goto("/?invite=abc123");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.getByTestId("open-in-browser")).toHaveCount(0);
  await page.goto("/signup?invite=abc123");
  await expect(page.getByTestId("open-in-browser")).toHaveCount(0);
});

test("after joining inside Instagram, one tap opens Safari, with the steps and Copy link as the backup", async ({ browser }) => {
  const page = await waiting(browser, IG);
  const card = page.getByTestId("open-in-browser");
  await expect(card).toBeVisible();
  await expect(card.getByRole("heading")).toHaveText("Open Skylings in Safari to keep it on your Home Screen");
  const jump = card.getByTestId("open-outside");
  await expect(jump).toHaveText(/Open in Safari/);
  expect(await jump.getAttribute("href")).toMatch(/^x-safari-https?:\/\/[^/]+\/waitlist/);
  expect((await jump.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(card).toContainText("Open in external browser");
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/waitlist-instagram.png` });
  await card.getByTestId("copy-link").click();
  await expect(card.getByTestId("copy-status")).toContainText("paste it");
});

test("the same one tap for TikTok", async ({ browser }) => {
  const page = await waiting(browser, TIKTOK);
  await expect(page.getByTestId("open-in-browser")).toHaveAttribute("data-app", "TikTok");
  await expect(page.getByTestId("open-outside")).toBeVisible();
});

test("in Safari nothing is shown", async ({ browser }) => {
  const page = await waiting(browser, SAFARI);
  await expect(page.getByTestId("open-in-browser")).toHaveCount(0);
});
