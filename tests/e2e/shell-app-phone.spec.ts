import { devices, expect, test, type Browser, type BrowserContext } from "@playwright/test";
import { afterSignUp, pool, signUp, skipSetup } from "./helpers";

// The iPhone app opens the app, never the website (owner, 2026-12-06; lib/shell-route.ts). The shell adds "LifeFlowApp" to
// its user agent. A browser on the web sees no change.
const IPHONE = devices["iPhone 13"];
const SHELL = { ...IPHONE, userAgent: `${IPHONE.userAgent} LifeFlowApp`, browserName: undefined };
const WEB = { ...IPHONE, browserName: undefined };
const ADMIN_EMAIL = "admin-owner@example.com"; // matches ADMIN_EMAILS in playwright.config.ts

async function owner(browser: Browser, opts: typeof SHELL): Promise<BrowserContext> {
  await pool.query("delete from users where email = $1", [ADMIN_EMAIL]);
  const ctx = await browser.newContext(opts);
  const op = await ctx.newPage();
  await op.goto("/signup");
  await pool.query("delete from rate_limit_buckets where key like 'signup:ip:%'");
  await op.getByLabel("Email").fill(ADMIN_EMAIL);
  await op.getByLabel("Password").fill("correct horse battery");
  await op.getByRole("button", { name: "Create account" }).click();
  await op.waitForURL(afterSignUp);
  await pool.query(`update users set name = 'Owner Olu', preferences = preferences || '{"birthDate":"1990-06-15"}'::jsonb where email = $1`, [ADMIN_EMAIL]);
  await skipSetup(op);
  await op.waitForURL((u) => u.pathname === "/");
  await pool.query("update users set totp_enabled_at = now() where email = $1", [ADMIN_EMAIL]);
  return ctx;
}

test("signed out in the app: the front door, /landing and /about go to sign-in, never the website; internal tools are not found", async ({ browser }) => {
  const ctx = await browser.newContext(SHELL);
  const page = await ctx.newPage();
  for (const path of ["/", "/landing", "/about"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login$/);
    await expect(page.getByText("Join the waitlist")).toHaveCount(0);
  }
  for (const path of ["/admin", "/hq"]) expect((await page.goto(path))?.status(), path).toBe(404);
  // the same front door in a browser on the web is still the website
  const web = await (await browser.newContext(WEB)).newPage();
  await web.goto("/");
  await expect(web).toHaveURL(/\/$/);
  await expect(web.locator("body")).not.toContainText("Welcome back.");
});

test("signed in in the app: the front door is Today, the marketing pages come back to it", async ({ browser }) => {
  const ctx = await browser.newContext(SHELL);
  const page = await ctx.newPage();
  await signUp(page, "Abi App");
  for (const path of ["/", "/landing", "/about"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/$/);
    await expect(page.getByTestId("day-clock").first(), path).toBeVisible();
  }
});

test("the owner's Headquarters and Admin doors show on the web but never in the app", async ({ browser }) => {
  const web = await owner(browser, WEB);
  const wp = web.pages()[0];
  await wp.goto("/settings");
  await expect(wp.getByRole("link", { name: /Headquarters/ })).toBeVisible();
  await expect(wp.getByRole("link", { name: /^Admin/ })).toBeVisible();
  const cookies = await web.cookies();

  const app = await browser.newContext(SHELL);
  await app.addCookies(cookies);
  const ap = await app.newPage();
  await ap.goto("/settings");
  await expect(ap.getByRole("link", { name: /Privacy and your data/ })).toBeVisible();
  await expect(ap.getByRole("link", { name: /Headquarters/ })).toHaveCount(0);
  await expect(ap.getByRole("link", { name: /^Admin/ })).toHaveCount(0);
  for (const path of ["/admin", "/hq"]) expect((await ap.goto(path))?.status(), path).toBe(404);
});
