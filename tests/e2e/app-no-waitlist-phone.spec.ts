import { devices, expect, test, type Page } from "@playwright/test";
import { fillBirthday, pool, queryAsUser, signUp } from "./helpers";

// Inside the iPhone app there is no waitlist (owner, 2026-12-06, via the COO: "straight into setup"). The shell adds
// "LifeFlowApp" to its user agent; a browser keeps the waitlist exactly as before. The switch is on for every test here.
const IPHONE = devices["iPhone 13"];
const SHELL_UA = `${IPHONE.userAgent} LifeFlowApp`;
const note = (page: Page) => page.getByTestId("setup-note");

test.beforeEach(async () => {
  await pool.query("update app_access set waitlist_on = true");
});
test.afterAll(async () => {
  await pool.query("update app_access set waitlist_on = false");
});

test.describe("in the app", () => {
  test.use({ userAgent: SHELL_UA });

  test("a new sign-up goes straight to setup on Today, with a record, and no plan change", async ({ page }) => {
    const email = await signUp(page, "Abi App", { onboarding: "stay", ai: false });
    await page.waitForURL((u) => u.pathname === "/");
    await expect(page.locator(".dc-today[data-setup]")).toBeVisible();
    const [r] = (await pool.query("select access, accepted_at, plan from users where email = $1", [email])).rows;
    expect(r.access).toBe("in");
    expect(r.accepted_at).toBeTruthy();
    expect(r.plan).toBe("free");
    const rec = await pool.query("select count(*)::int as n from admin_actions where action = 'waitlist.in_via_app' and target_email = $1", [email]);
    expect(rec.rows[0].n).toBe(1);
  });

  test("a waiting account is let in the moment it opens the app, and /waitlist sends it to Today", async ({ page }) => {
    const email = await signUp(page, "Wes Waiting", { onboarding: "stay", ai: false });
    await pool.query("update users set access = 'waiting', accepted_at = null where email = $1", [email]);
    await pool.query("delete from admin_actions where target_email = $1", [email]);
    await page.goto("/waitlist");
    await page.waitForURL((u) => u.pathname === "/");
    await expect(page.locator(".dc-today[data-setup]")).toBeVisible();
    const [r] = (await pool.query("select access from users where email = $1", [email])).rows;
    expect(r.access).toBe("in");
    await page.goto("/");
    const rec = await pool.query("select count(*)::int as n from admin_actions where action = 'waitlist.in_via_app' and target_email = $1", [email]);
    expect(rec.rows[0].n).toBe(1);
  });

  test("no plan or price in the app: the Plan page goes back to Settings", async ({ page }) => {
    await signUp(page, "Pia Plan", { ai: false });
    await page.goto("/settings/plan?need=google");
    await page.waitForURL((u) => u.pathname === "/settings");
    await expect(page.getByText(/Upgrade to Pro|\$\d/)).toHaveCount(0);
  });

  test("under 13 still locks in the app", async ({ page }) => {
    const email = await signUp(page, "Kid Example", { onboarding: "stay", ai: false });
    await page.goto("/");
    await note(page).getByRole("button", { name: "Meet the skylings" }).click();
    await page.getByRole("dialog", { name: "Meet the skylings" }).getByRole("radio", { name: /^Ray/ }).click();
    await page.getByRole("dialog", { name: "Meet the skylings" }).getByRole("button", { name: "This one" }).click();
    await note(page).getByRole("button", { name: "About you" }).click();
    const about = page.getByRole("dialog", { name: "About you" });
    await about.getByLabel("What should I call you?").fill("Kid");
    await about.getByRole("radio", { name: /^Neither/ }).click();
    await fillBirthday(about, `${new Date().getFullYear() - 10}-04-12`);
    await about.getByRole("button", { name: "Continue" }).click();
    await page.waitForURL("**/welcome");
    const [row] = await queryAsUser<{ locked: string | null }>(email, "select preferences->>'ageBlockedAt' as locked from users where email = $1", [email]);
    expect(row.locked).toBeTruthy();
  });
});

test.describe("in a browser", () => {
  test("with the switch on, sign-up still lands on the waitlist and the account stays waiting", async ({ page }) => {
    const email = await signUp(page, "Bo Browser", { onboarding: "stay", ai: false });
    await page.waitForURL((u) => u.pathname === "/waitlist");
    await page.goto("/");
    await page.waitForURL((u) => u.pathname === "/waitlist");
    const [r] = (await pool.query("select access from users where email = $1", [email])).rows;
    expect(r.access).toBe("waiting");
  });
});
