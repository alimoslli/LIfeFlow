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
  for (const path of ["/admin", "/hq", "/hq/passkey", "/hq-handoff", "/hq-sign-in"]) expect((await page.goto(path))?.status(), path).toBe(404);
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

test("Settings has no door to Headquarters or Admin, for the owner on the web or in the app (owner, 2026-12-07)", async ({ browser }) => {
  const web = await owner(browser, WEB);
  const wp = web.pages()[0];
  await wp.goto("/settings");
  await expect(wp.getByRole("link", { name: /Privacy and your data/ })).toBeVisible();
  await expect(wp.getByRole("link", { name: /Headquarters/ })).toHaveCount(0);
  await expect(wp.getByRole("link", { name: /^Admin/ })).toHaveCount(0);
  const cookies = await web.cookies();

  const app = await browser.newContext(SHELL);
  await app.addCookies(cookies);
  const ap = await app.newPage();
  await ap.goto("/settings");
  await expect(ap.getByRole("link", { name: /Privacy and your data/ })).toBeVisible();
  await expect(ap.getByRole("link", { name: /Headquarters/ })).toHaveCount(0);
  await expect(ap.getByRole("link", { name: /^Admin/ })).toHaveCount(0);
  for (const path of ["/admin", "/hq", "/hq/passkey", "/hq-handoff", "/hq-sign-in"]) expect((await ap.goto(path))?.status(), path).toBe(404);
});

// The owner's iPhone run (2026-12-07): Today scrolled and the bars moved with the page. Inside the app the web view is the
// whole screen, under the status area and the home bar; these tests draw those safe areas (the CSS reads them through
// --lf-inset-top and --lf-inset-bottom) at three iPhone sizes. A real device's rubber band and keyboard can't be shown here.
const PHONES = [
  { name: "iPhone SE", width: 375, height: 667, top: 20, bottom: 0 },
  { name: "iPhone 13", width: 390, height: 844, top: 47, bottom: 34 },
  { name: "iPhone Pro Max", width: 430, height: 932, top: 59, bottom: 34 },
];
const insets = (top: number, bottom: number) => `:root{--lf-inset-top:${top}px !important;--lf-inset-bottom:${bottom}px !important}`;

for (const ph of PHONES)
  test(`in the app on an ${ph.name}, Today is one screen: the page itself never scrolls`, async ({ browser }) => {
    const ctx = await browser.newContext({ ...SHELL, viewport: { width: ph.width, height: ph.height } });
    const page = await ctx.newPage();
    await signUp(page, "Tia Today");
    await page.goto("/");
    await page.addStyleTag({ content: insets(ph.top, ph.bottom) });
    await expect(page.getByTestId("day-clock").first()).toBeVisible();
    await page.waitForTimeout(500);
    const m = await page.evaluate(() => ({ inner: innerHeight, doc: document.documentElement.scrollHeight }));
    expect(m.doc, `${ph.name}: the page is ${m.doc - m.inner}px taller than the screen`).toBeLessThanOrEqual(m.inner);
  });

for (const path of ["/money", "/tasks"])
  test(`in the app, the top bar, the tabs and the dock stay put while ${path} scrolls`, async ({ browser }) => {
    const ctx = await browser.newContext({ ...SHELL, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await signUp(page, "Pat Pages");
    await page.goto(path);
    await page.addStyleTag({ content: insets(47, 34) });
    const bar = page.locator("[data-app-bar]");
    const tabs = page.locator("[data-place-tabs]");
    const dock = page.locator(".lf-tabbar");
    await expect(bar).toBeVisible();
    const hasTabs = (await tabs.count()) > 0;
    const before = { bar: await bar.boundingBox(), tabs: hasTabs ? await tabs.boundingBox() : null, dock: await dock.boundingBox() };
    // make sure there is room to scroll (inside the page, so the page really is long), then scroll it
    await page.evaluate(() => document.querySelector("main")!.insertAdjacentHTML("beforeend", '<div style="height:2000px" data-filler></div>'));
    if (hasTabs)
      await page.evaluate(() =>
        document.querySelector("[data-place-tabs]")!.parentElement!.insertAdjacentHTML("beforeend", '<div style="height:2000px" data-filler></div>'),
      );
    await page.mouse.wheel(0, 600);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    const after = { bar: await bar.boundingBox(), tabs: hasTabs ? await tabs.boundingBox() : null, dock: await dock.boundingBox() };
    expect(after.bar!.y).toBeCloseTo(before.bar!.y, 0);
    expect(after.dock!.y).toBeCloseTo(before.dock!.y, 0);
    if (hasTabs) {
      expect(after.tabs!.y).toBeCloseTo(before.bar!.y + before.bar!.height + 4, -1);
      expect(after.tabs!.y).toBeGreaterThanOrEqual(after.bar!.y + after.bar!.height - 1);
      // once the page has moved, the tabs wear the bar's frosted glass so nothing shows through them
      await expect(tabs).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    }
  });

// No browser here has an on-screen keyboard, so this fakes iOS's as keyboard-phone.spec.ts does: the visible area gets
// shorter. What must hold on Today: the chat bar stays in view above the keyboard and the dock never covers it.
test("in the app, the keyboard on Today: the chat bar stays in view and the dock never covers it", async ({ browser }) => {
  const ctx = await browser.newContext({ ...SHELL, viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    let kb = 0;
    const real = Object.getOwnPropertyDescriptor(VisualViewport.prototype, "height")!;
    Object.defineProperty(VisualViewport.prototype, "height", {
      configurable: true,
      get() {
        return (real.get!.call(this) as number) - kb;
      },
    });
    (window as unknown as { keyboard: (h: number) => void }).keyboard = (h: number) => {
      kb = h;
      window.visualViewport!.dispatchEvent(new Event("resize"));
    };
  });
  await signUp(page, "Kai Keys");
  await page.goto("/");
  await page.addStyleTag({ content: insets(47, 34) });
  const box = page.locator(".dc-dock").getByRole("textbox").first();
  await box.tap();
  await page.evaluate(() => (window as unknown as { keyboard: (h: number) => void }).keyboard(336));
  await expect(box).toBeFocused();
  await page.waitForTimeout(400);
  const b = (await box.boundingBox())!;
  const visible = await page.evaluate(() => window.visualViewport!.height + window.visualViewport!.offsetTop);
  expect(b.y + b.height, "the chat bar sits above the keyboard").toBeLessThanOrEqual(visible + 1);
  const dock = page.locator(".lf-tabbar");
  const d = (await dock.boundingBox())!;
  const dockShown = (await dock.evaluate((e) => getComputedStyle(e).opacity)) !== "0" && d.y < visible;
  if (dockShown) expect(d.y, "the dock sits below the chat bar, never over it").toBeGreaterThanOrEqual(b.y + b.height - 1);
});

test("in the app, typing never zooms: the fields people tap are 16 px or larger", async ({ browser }) => {
  const ctx = await browser.newContext({ ...SHELL, viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto("/login");
  for (const label of ["Email", "Password"]) {
    const size = await page.getByLabel(label, { exact: true }).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(size, `${label} on sign-in`).toBeGreaterThanOrEqual(16);
  }
  await signUp(page, "Zed Zoom");
  await page.goto("/");
  const box = page.locator(".dc-dock").getByRole("textbox").first();
  expect(await box.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
});
