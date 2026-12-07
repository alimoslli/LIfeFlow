import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("every section is one tap from its place, as horizon tabs", async ({ page }) => {
  await signUp(page, "Nav Tester");
  await page.goto("/");
  // a person with nothing yet has four places: Today, the skyling, Money and More (the rail shows the links, More is its button)
  expect(await page.getByRole("navigation", { name: "Main" }).first().getByRole("link").count()).toBe(3);
  const groups = [
    [
      "/money",
      "Money sections",
      [
        ["Activity", /\/finances\/transactions/],
        ["Bills", /\/finances\/bills/],
        ["Accounts", /\/finances\/accounts/],
        ["Overview", /\/money$/],
      ],
    ],
    [
      "/jarvis/says",
      "Skyling sections",
      [
        ["Profile", /\/jarvis\/profile/],
        ["Chat", /\/jarvis$/],
        ["Updates", /\/jarvis\/says/],
      ],
    ],
    [
      "/school",
      "School sections",
      [
        ["Due", /\/school#due/],
        ["Notes", /\/notes/],
        ["Classes", /\/school$/],
      ],
    ],
  ] as const;
  for (const [start, nav, items] of groups) {
    await page.goto(start);
    for (const [label, url] of items) {
      const tabs = page.getByRole("navigation", { name: nav });
      await expect(tabs).toHaveClass(/lf-horizon/);
      await tabs.getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(url);
      await expect(page.getByRole("navigation", { name: nav }).getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    }
  }
  // the pill rows are gone: no pill-shaped section links anywhere, and Today's other pages are doors in More with a way back
  await page.goto("/plan");
  await expect(page.getByRole("navigation", { name: "Today sections" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
});

test("calendar moves between weeks and opens a day", async ({ page }) => {
  await signUp(page, "Cal Tester");
  await page.goto("/calendar");
  const weeks = page.getByTestId("weeks");
  const start = Number(await weeks.getAttribute("data-at"));
  await page.getByRole("button", { name: "Later: Next week", exact: true }).click();
  await expect(weeks).toHaveAttribute("data-at", String(start + 1));
  await page.getByRole("region", { name: "Next week" }).getByRole("link").first().click();
  await expect(page.getByRole("region", { name: "Selected day" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Selected day" })).toHaveCount(0);
  await page.getByRole("button", { name: "This week", exact: true }).click();
  await expect(weeks).toHaveAttribute("data-at", String(start));
});

test("appearance can be set to light or dark and is remembered", async ({ page }) => {
  await signUp(page, "Theme Tester");
  await page.goto("/settings/profile");
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("radio", { name: "Light" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("radio", { name: "System" }).click();
  await page.reload();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
});
