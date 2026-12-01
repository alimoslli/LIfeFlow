import { expect, test, type Page } from "@playwright/test";

const IG = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E236 Instagram 330.0.0.0";
const TIKTOK =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_33.0 BytedanceWebview/d8a21c6";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const SHOTS = "/tmp/claude-0/-workspace-LIfeFlow/f88947bb-17ba-59ee-934a-43df1518cad1/scratchpad/instagram-bridge";

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

test.describe("inside Instagram", () => {
  test.use({ userAgent: IG });
  test("the landing page asks to open Safari, with the exact steps, and Copy link keeps the invite code", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/?invite=abc123");
    const card = page.getByTestId("open-in-browser");
    await expect(card).toBeVisible();
    await expect(card.getByRole("heading")).toHaveText("Open LifeFlow in Safari to keep it on your Home Screen");
    await expect(card).toContainText("Tap the ••• menu at the top right.");
    await expect(card).toContainText("Open in external browser");
    await expect(page.getByTestId("home-screen-ask")).toHaveCount(0);
    expect((await card.getByTestId("copy-link").boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await noSideScroll(page)).toBe(true);
    await page.screenshot({ path: `${SHOTS}/landing-instagram.png` });
    await page.getByTestId("copy-link").click();
    await expect(page.getByTestId("copy-status")).toContainText("paste it");
    const copied = new URL(await page.evaluate(() => navigator.clipboard.readText()));
    expect(copied.pathname + copied.search).toBe("/?invite=abc123");
  });

  test("sign-up shows it too, invite kept", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/signup?invite=abc123");
    await expect(page.getByTestId("open-in-browser")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/signup-instagram.png` });
    await page.getByTestId("copy-link").click();
    await expect(page.getByTestId("copy-status")).toContainText("paste it");
    expect(new URL(await page.evaluate(() => navigator.clipboard.readText())).search).toBe("?invite=abc123");
  });
});

test.describe("inside TikTok", () => {
  test.use({ userAgent: TIKTOK });
  test("the landing page shows the same step for TikTok", async ({ page }) => {
    await page.goto("/");
    const card = page.getByTestId("open-in-browser");
    await expect(card).toHaveAttribute("data-app", "TikTok");
    await expect(card).toContainText("Open in external browser");
    await page.screenshot({ path: `${SHOTS}/landing-tiktok.png` });
  });
});

test.describe("in Safari", () => {
  test.use({ userAgent: SAFARI });
  test("nothing is shown", async ({ page }) => {
    await page.goto("/?invite=abc123");
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(page.getByTestId("open-in-browser")).toHaveCount(0);
  });
});
