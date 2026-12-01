import { expect, test, type Browser, type Page } from "@playwright/test";
import { pool, queryAsUser, signUp } from "./helpers";

const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const PHONE = { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SHOTS = process.env.SHOTS_DIR ?? "test-results";

test.afterAll(async () => {
  await pool.query("update app_access set waitlist_on = false");
});

/** A virtual platform authenticator (like Face ID): real WebAuthn ceremonies, approved automatically. */
async function addFaceId(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

async function waiting(browser: Browser): Promise<{ page: Page; email: string }> {
  const ctx = await browser.newContext({ ...PHONE, userAgent: SAFARI });
  const page = await ctx.newPage();
  await addFaceId(page);
  await pool.query("update app_access set waitlist_on = false");
  const email = await signUp(page, "Maya Torres");
  await pool.query("update app_access set waitlist_on = true");
  await page.goto("/waitlist");
  await expect(page.getByRole("heading", { level: 1, name: /in line/ })).toBeVisible();
  return { page, email };
}

const ask = (page: Page) => page.getByTestId("home-screen-ask");
const count = async (email: string) =>
  Number((await pool.query("select count(*)::int as n from passkeys where user_id = (select id from users where email = $1)", [email])).rows[0].n);

test("save Face ID on the waitlist card, then the icon signs in with one tap", async ({ browser }) => {
  test.setTimeout(150_000);
  const { page, email } = await waiting(browser);
  await expect(ask(page)).toHaveAttribute("data-step", "face");
  await expect(ask(page).getByRole("heading", { name: "Save Face ID for one-tap sign-in" })).toBeVisible();
  expect((await ask(page).getByTestId("save-face-id").boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  await ask(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/1-waitlist-save-face-id.png` });
  await ask(page).getByTestId("save-face-id").click();
  await expect(page.getByTestId("face-saved")).toBeVisible();
  await expect(ask(page)).toContainText("Add to Home Screen");
  expect(await count(email)).toBe(1);
  await ask(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/2-waitlist-saved-steps.png` });

  // on a reload the account already has one: only the Home Screen steps
  await page.reload();
  await expect(ask(page)).toHaveAttribute("data-step", "steps");
  await expect(ask(page).getByTestId("save-face-id")).toHaveCount(0);

  // the Home Screen icon: standalone, signed out
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/login");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { value: true });
    // no quiet autofill sign-in here: the test taps the big button itself
    PublicKeyCredential.isConditionalMediationAvailable = async () => false;
  });
  await page.goto("/login");
  const face = page.getByTestId("face-id-signin");
  await expect(face).toBeVisible();
  expect((await face.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // first and biggest: above the email field
  const emailBox = await page.getByLabel("Email").boundingBox();
  expect((await face.boundingBox())!.y).toBeLessThan(emailBox!.y);
  await page.screenshot({ path: `${SHOTS}/3-login-installed.png` });
  await face.click();
  // the account still waits: one tap lands on its place in line
  await expect(page.getByRole("heading", { level: 1, name: /in line/ })).toBeVisible();
  const audit = (await queryAsUser<{ action: string }>(email, "select action from audit_events order by created_at")).map((r) => r.action);
  expect(audit).toEqual(expect.arrayContaining(["auth.passkey_added", "auth.login"]));
});

test("in the browser (not installed) /login keeps its usual passkey button", async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ ...PHONE, userAgent: SAFARI });
  const page = await ctx.newPage();
  await addFaceId(page);
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in with a passkey" })).toBeVisible();
  await expect(page.getByTestId("face-id-signin")).toHaveCount(0);
});

test("skipping still shows the Home Screen steps with one plain line", async ({ browser }) => {
  test.setTimeout(120_000);
  const { page, email } = await waiting(browser);
  await ask(page).getByRole("button", { name: "Skip" }).click();
  await expect(ask(page)).toContainText("Add to Home Screen");
  await expect(page.getByTestId("face-skipped")).toContainText("sign in again");
  expect(await count(email)).toBe(0);
  await ask(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/4-waitlist-skipped.png` });
});

test("a failed save still shows the steps", async ({ browser }) => {
  test.setTimeout(120_000);
  const { page, email } = await waiting(browser);
  await page.route("**/api/passkeys/register-options", (r) =>
    r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Couldn't start." }) }),
  );
  await ask(page).getByTestId("save-face-id").click();
  await expect(ask(page)).toContainText("Add to Home Screen");
  await expect(page.getByTestId("face-skipped")).toContainText("sign in again");
  expect(await count(email)).toBe(0);
});

test("someone who already has a passkey sees only the Home Screen steps", async ({ browser }) => {
  test.setTimeout(150_000);
  const { page, email } = await waiting(browser);
  await ask(page).getByTestId("save-face-id").click();
  await expect(page.getByTestId("face-saved")).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(ask(page)).toHaveAttribute("data-step", "steps");
  await expect(ask(page)).toContainText("Add to Home Screen");
  await expect(ask(page)).not.toContainText("Save Face ID");
  expect(await count(email)).toBe(1);
  await ask(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/5-waitlist-has-passkey.png` });
});
