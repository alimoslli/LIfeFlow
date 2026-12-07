import { expect, test } from "@playwright/test";

// App Store review needs a Support URL that opens without signing in.
test("the support page opens signed out", async ({ page }) => {
  const res = await page.goto("/support");
  expect(res?.status()).toBe(200);
  await expect(page).toHaveURL(/\/support$/);
  await expect(page.getByRole("heading", { level: 1, name: "Support" })).toBeVisible();
  await expect(page.getByRole("link", { name: "support@skylingsapp.com" })).toHaveAttribute("href", "mailto:support@skylingsapp.com");
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  await expect(page.getByRole("link", { name: "Terms of Use" })).toHaveAttribute("href", "/terms");
  await expect(page.getByText(/Tap .Delete my account.\./)).toBeVisible();
  await expect(page.getByText("Tap the gear at the top of the app.")).toBeVisible();
  await expect(page.getByText("Can't sign in? Write to us from the email address on your account and we'll delete it for you.")).toBeVisible();
  const text = (await page.locator("body").innerText()).toLowerCase();
  expect(text).not.toContain("assistant");
  expect(text).not.toContain("lifeflow");
  await expect(page).toHaveTitle(/Support/);
});
