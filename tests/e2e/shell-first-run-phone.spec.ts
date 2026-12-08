import { mkdirSync } from "node:fs";
import { devices, expect, test, type Page } from "@playwright/test";
import { signUp, walkSetup } from "./helpers";

// The iPhone app's first run feels like an app (owner, 2026-12-07): sign-in without the website around it, no ask to install
// to the Home Screen, fields that never zoom the page, and every setup step fitting the screen. The shell adds "LifeFlowApp"
// to its user agent. A browser on the web is unchanged.
const IPHONE = devices["iPhone 13"];
test.use({ ...IPHONE, userAgent: `${IPHONE.userAgent} LifeFlowApp`, browserName: undefined });

const SIZES = [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];
const SHOTS = process.env.FIRST_RUN_SHOTS; // a folder: write the pictures for the owner (390 x 844, insets 47 / 34)

/** The phone's safe areas, as the app's shell hands them to the page. */
async function insets(page: Page, top = 47, bottom = 34) {
  await page.context().addInitScript(
    ([t, b]) => {
      const put = () => {
        const s = document.createElement("style");
        s.textContent = `:root{--lf-inset-top:${t}px;--lf-inset-bottom:${b}px}`;
        document.documentElement.appendChild(s);
      };
      if (document.documentElement) put();
      else document.addEventListener("DOMContentLoaded", put);
    },
    [top, bottom],
  );
}

async function picture(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(3300); // motion settles, and the skyling has said its note
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Every text field on the page, with the size it is drawn at. */
const fieldSizes = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("input, select, textarea")]
      .filter((e) => !["hidden", "checkbox", "radio", "range", "file"].includes((e as HTMLInputElement).type) && e.getClientRects().length > 0)
      .map((e) => ({ what: e.getAttribute("name") ?? e.getAttribute("aria-label") ?? e.tagName, size: parseFloat(getComputedStyle(e).fontSize) })),
  );

// an ask to install the website (inside the iPhone app it is already installed); the widget card's "your day on the home screen" is not one
const NO_HOME_SCREEN = /Add to Home Screen|to your Home Screen/i;

test("sign-in and sign-up in the app: no website around them, the terms stay, and the fields never zoom", async ({ page }) => {
  await insets(page);
  for (const path of ["/login", "/signup"]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(page.getByTestId("shell-auth")).toBeVisible();
    // nothing of the website: no way to the front page, About or pricing, and none of its words
    await expect(page.getByRole("link", { name: /Skylings home/i })).toHaveCount(0);
    for (const href of ["/", "/landing", "/about", "/pricing"]) await expect(page.locator(`a[href="${href}"]`), `${path} → ${href}`).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("Five little ones");
    await expect(page.locator("body")).not.toContainText("Your data stays private to your account");
    // the Terms and the Privacy page stay
    await expect(page.getByRole("link", { name: "Terms" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Privacy" }).first()).toBeVisible();
    // fields never zoom the page
    const sizes = await fieldSizes(page);
    expect(sizes.length).toBeGreaterThanOrEqual(2);
    for (const f of sizes) expect(f.size, `${path} ${f.what}`).toBeGreaterThanOrEqual(16);
    await expect(page.locator("body")).not.toContainText(NO_HOME_SCREEN);
    await picture(page, path === "/login" ? "01-sign-in" : "02-sign-up");
  }
});

test("sign-in in the app puts Apple first, then the passkey, then Google, then email", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  const top = (loc: ReturnType<Page["locator"]>) => loc.first().evaluate((e) => e.getBoundingClientRect().top);
  const apple = page.getByRole("link", { name: /Sign in with Apple/ });
  const passkey = page.getByRole("button", { name: /Sign in with a passkey/ });
  const google = page.getByRole("link", { name: /Sign in with Google/ });
  const email = page.getByLabel("Email");
  const shown: number[] = [];
  for (const l of [apple, passkey, google]) if (await l.count()) shown.push(await top(l));
  shown.push(await top(email));
  // the test server may have no Apple or Google set up; whatever is offered must keep this order
  expect(shown, "Apple, passkey, Google, then email").toEqual([...shown].sort((a, b) => a - b));
  // with Apple, the passkey and Google all offered (the server has them set), Apple is first and the passkey is next
  if ((await apple.count()) && (await passkey.count()) && (await google.count())) expect(await top(apple)).toBeLessThan(await top(passkey));
});

test("the web login is exactly as it was: the logo link, the footer and the tagline", async ({ browser }) => {
  const { defaultBrowserType: _ignored, ...phone } = IPHONE;
  const ctx = await browser.newContext(phone);
  const page = await ctx.newPage();
  await page.goto("/login");
  await expect(page.getByTestId("shell-auth")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Skylings home" }).first()).toBeAttached();
  await expect(page.locator("body")).toContainText("Your data stays private to your account.");
  await ctx.close();
});

for (const size of SIZES) {
  test(`setup in the app at ${size.width} x ${size.height}: every step fits, the note and its button are in view, no ask to install, no zoom`, async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await insets(page);
    await page.setViewportSize(size);
    // the browser's install prompt would show from the second visit; the app must never show it
    await page.context().addInitScript(() => {
      try {
        localStorage.setItem("lf-install-test", "1");
        localStorage.setItem("lf-visits", "5");
      } catch {}
    });
    const email = await signUp(page, "Maya Chen", { onboarding: "stay", ai: false });
    await page.goto("/");
    await page.waitForURL((u) => u.pathname === "/");
    let n = 0;
    await walkSetup(page, email, async (step) => {
      await page.waitForTimeout(250);
      // the page itself never scrolls
      const fits = await page.evaluate(() => document.scrollingElement!.scrollHeight <= window.innerHeight + 1);
      expect(fits, `${step}: the page fits the screen`).toBe(true);
      // a sheet is inside the screen; otherwise the note's button is in view
      const dialog = page.getByRole("dialog").filter({ visible: true });
      const box = (await dialog.count())
        ? await dialog.last().boundingBox()
        : await page.getByTestId("setup-note").filter({ visible: true }).first().boundingBox();
      expect(box, `${step}: something to look at`).not.toBeNull();
      expect(box!.y, `${step}: starts on screen`).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height, `${step}: ends above the bottom`).toBeLessThanOrEqual(size.height + 1);
      if (!(await dialog.count())) {
        const buttons = page.getByTestId("setup-note").filter({ visible: true }).first().getByRole("button");
        const first = await buttons.first().boundingBox();
        expect(first, `${step}: its one button`).not.toBeNull();
        expect(first!.y + first!.height, `${step}: the button is above the bottom`).toBeLessThanOrEqual(size.height - 0);
        expect(first!.y, `${step}: the button is below the top`).toBeGreaterThanOrEqual(47);
      }
      // fields never zoom the page, and nothing asks for the Home Screen
      for (const f of await fieldSizes(page)) expect(f.size, `${step}: ${f.what}`).toBeGreaterThanOrEqual(16);
      await expect(page.locator("body")).not.toContainText(NO_HOME_SCREEN);
      if (SHOTS && size.height === 844 && size.width === 390) {
        n += 1;
        await picture(page, `${String(n + 2).padStart(2, "0")}-${step.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`);
      }
    });
    await expect(page.locator("body")).not.toContainText(NO_HOME_SCREEN);
    await page.goto("/settings/notifications");
    await expect(page.locator("body")).not.toContainText(NO_HOME_SCREEN);
  });
}
