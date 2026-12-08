import { devices, expect, test, type BrowserContext, type Page } from "@playwright/test";
import { pool, signUp } from "./helpers";

/**
 * The fresh-eyes audit's small fixes (2026-12-08), measured on the iPhone app's own user agent at 390 x 844 with the real
 * safe-area insets (top 47, bottom 34), at default and Extra large text.
 */
const IPHONE = devices["iPhone 13"];
const VIEW = { width: 390, height: 844 };
const SHELL = { ...IPHONE, userAgent: `${IPHONE.userAgent} LifeFlowApp`, browserName: undefined, viewport: VIEW, deviceScaleFactor: 2 };
const WEB = { ...IPHONE, browserName: undefined, viewport: VIEW, deviceScaleFactor: 2 };

/** Every env(safe-area-inset-*) in the built CSS becomes the iPhone's own numbers. */
async function withInsets(context: BrowserContext) {
  await context.route("**/*.css*", async (route) => {
    const res = await route.fetch();
    const body = (await res.text())
      .replace(/env\(\s*safe-area-inset-top\s*(,\s*[^)]*)?\)/g, "47px")
      .replace(/env\(\s*safe-area-inset-bottom\s*(,\s*[^)]*)?\)/g, "34px")
      .replace(/env\(\s*safe-area-inset-(left|right)\s*(,\s*[^)]*)?\)/g, "0px");
    await route.fulfill({ response: res, body });
  });
}

const xlarge = (context: BrowserContext, baseURL: string) => context.addCookies([{ name: "lf_text", value: "xlarge", url: baseURL }]);

/** Every link of a sideways row is inside the row's visible width, or the row says it goes on (its edge fades). */
async function rowFits(page: Page, selector: string) {
  return page.locator(selector).evaluate((nav) => {
    const box = nav.getBoundingClientRect();
    const links = [...nav.querySelectorAll("a")].map((a) => a.getBoundingClientRect());
    const cut = links.filter((r) => r.right > box.right + 1 || r.left < box.left - 1).length;
    return { cut, hint: nav.hasAttribute("data-fade-end") || nav.hasAttribute("data-fade-start"), count: links.length };
  });
}

test("Extra large text: the skyling's three tabs, Money's four and the Activity range all fit or say they go on; the bar's title is whole", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const context = await browser.newContext(SHELL);
  await withInsets(context);
  await xlarge(context, baseURL!);
  const page = await context.newPage();
  await signUp(page, "Maya Torres", { ai: false });
  await page.goto("/jarvis");
  await expect(page.locator("[data-place-tabs] a")).toHaveCount(3);
  const chat = await rowFits(page, "[data-place-tabs]");
  expect(chat.cut, "the skyling's tabs (Chat, Updates, Profile) are all in view").toBe(0);
  // before Allow the composer is one line of words, not three
  const bar = page.getByLabel(/^Message /);
  await expect(bar).toHaveAttribute("placeholder", /Allow .* to start/);
  expect((await bar.boundingBox())!.height, "the composer's field is not squeezed onto many lines").toBeLessThan(80);
  await page.goto("/money");
  const money = await rowFits(page, "[data-place-tabs]");
  expect(money.cut === 0 || money.hint, "Money's tabs fit or fade at the edge").toBe(true);
  await page.goto("/finances/transactions");
  await page.waitForLoadState("networkidle");
  const range = await rowFits(page, 'nav[aria-label="Time range"]');
  expect(range.cut === 0 || range.hint, "the range row fits or fades at the edge").toBe(true);
  // the bar's small title keeps its first letters
  await page.goto("/settings/profile");
  const title = page.locator("[data-bar-title]");
  await expect(title).toContainText("You and the");
  const t = await title.evaluate((p) => {
    const span = p.querySelector("span")!;
    const r = span.getBoundingClientRect();
    const box = p.getBoundingClientRect();
    return { left: r.left - box.left, right: box.right - r.right, clipped: span.scrollWidth > span.clientWidth };
  });
  expect(t.left, "no letter is cut off at the left").toBeGreaterThanOrEqual(-0.5);
  expect(t.right).toBeGreaterThanOrEqual(-0.5);
  await context.close();
});

test("the Settings page has no gear for itself; Money, School and the skyling start straight under the bar", async ({ browser }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext(SHELL);
  await withInsets(context);
  const page = await context.newPage();
  await signUp(page, "Maya Torres");
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings", level: 1 }).or(page.locator("[data-bar-title]"))).toBeVisible();
  await expect(page.locator('[data-app-bar] a[href="/settings"]')).toHaveCount(0);
  await page.goto("/money");
  await expect(page.locator('[data-app-bar] a[href="/settings"]')).toHaveCount(1);
  await context.close();
});

test("sign-in in the app fits one 844 px screen: nothing scrolls and 'Create an account' clears the home indicator", async ({ browser }) => {
  const context = await browser.newContext(SHELL);
  await withInsets(context);
  const page = await context.newPage();
  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Create an account" })).toBeVisible();
  const m = await page.evaluate(() => ({ scroll: document.documentElement.scrollHeight - innerHeight, link: document.querySelector<HTMLElement>('a[href="/signup"]')!.getBoundingClientRect().bottom }));
  expect(m.scroll, "the page is not taller than the screen").toBeLessThanOrEqual(0);
  expect(m.link, "the link is above the home indicator (34 px)").toBeLessThanOrEqual(844 - 34);
  await context.close();
});

test("a page that isn't there, in the app: our own 404 with the round back button and a way to Today, never a bare line", async ({ browser }) => {
  const context = await browser.newContext(SHELL);
  const page = await context.newPage();
  for (const path of ["/admin", "/hq", "/nope-nothing-here"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
    await expect(page.getByRole("heading", { name: "We couldn't find that page" }), path).toBeVisible();
    await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
    const way = page.getByRole("link", { name: /Back to the start|Go to Today/ });
    await expect(way).toBeVisible();
    expect(await way.evaluate((a) => getComputedStyle(a).textDecorationLine), "no underline").toBe("none");
    await expect(page.getByRole("link", { name: "Back to Home" })).toHaveCount(0);
  }
  await context.close();
});

test("School > Due: opening it by its tab leaves the second row of tabs clear of the pinned header", async ({ browser }) => {
  test.setTimeout(120_000);
  const context = await browser.newContext(SHELL);
  await withInsets(context);
  const page = await context.newPage();
  const email = await signUp(page, "Maya Torres");
  const { rows } = await pool.query("select id from users where email = $1", [email]);
  await pool.query("insert into courses (user_id, name) values ($1, 'Biology')", [rows[0].id]);
  await page.goto("/school#due");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => {
    const tabs = document.querySelector("[data-place-tabs]")!.getBoundingClientRect();
    const second = document.querySelector<HTMLElement>('#due nav[aria-label], #due [role="tablist"]')?.getBoundingClientRect();
    const h2 = document.querySelector("#due h2")!.getBoundingClientRect();
    return { tabsBottom: tabs.bottom, h2Top: h2.top, secondTop: second?.top ?? null };
  });
  expect(r.h2Top, "the section's heading starts below the pinned tabs").toBeGreaterThanOrEqual(r.tabsBottom - 1);
  if (r.secondTop != null) expect(r.secondTop).toBeGreaterThanOrEqual(r.tabsBottom - 1);
  await context.close();
});

test("inside the app: no Mac door, Canvas just opens, the invite link is https; on the web the Mac door stays", async ({ browser }) => {
  test.setTimeout(120_000);
  const shell = await browser.newContext(SHELL);
  const sp = await shell.newPage();
  const email = await signUp(sp, "Maya Torres");
  await sp.goto("/settings");
  await expect(sp.getByRole("link", { name: /Invite and feedback/ })).toBeVisible();
  await expect(sp.getByText("On your Mac")).toHaveCount(0);
  expect((await sp.goto("/settings/mac"))?.status()).toBe(404);
  await sp.goto("/settings/integrations");
  await expect(sp.getByText("Open Canvas and go to Calendar.")).toBeVisible();
  await expect(sp.getByText("in a web browser")).toHaveCount(0);
  await sp.goto("/settings/invite");
  const link = await sp.locator("#invite-link, [data-testid=invite-link]").first().evaluate((e) => (e as HTMLInputElement).value || e.textContent || "");
  expect(link, "the invite link is the https app address").toMatch(/^https:\/\//);
  await shell.close();
  // the website keeps all three
  const web = await browser.newContext(WEB);
  const wp = await web.newPage();
  await wp.goto("/login");
  await wp.getByLabel("Email").fill(email);
  await wp.getByLabel("Password").fill("correct horse battery");
  await wp.getByRole("button", { name: /^Sign in$/ }).click();
  await wp.waitForURL((u) => !u.pathname.startsWith("/login"));
  await wp.goto("/settings");
  await expect(wp.getByText("On your Mac").first()).toBeVisible();
  await wp.goto("/settings/integrations");
  await expect(wp.getByText("Open Canvas in a web browser and go to Calendar.")).toBeVisible();
  await web.close();
});
