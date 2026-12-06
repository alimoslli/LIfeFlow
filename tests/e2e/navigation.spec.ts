import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("four tabs, and every section is one tap from its tab", async ({ page }) => {
  await signUp(page, "Nav Tester");
  const groups = [
    [
      "/plan",
      "Today sections",
      [
        ["To-dos", /\/tasks/],
        ["Goals", /\/goals$/],
        ["Health", /\/habits/],
        ["Work", /\/work/],
        ["Calendar", /\/plan$/],
      ],
    ],
    [
      "/money",
      "Money sections",
      [
        ["Activity", /\/finances\/transactions/],
        ["Accounts", /\/finances\/accounts/],
        ["Overview", /\/money$/],
      ],
    ],
    [
      "/jarvis/says",
      "Skyling sections",
      [
        ["Profile", /\/jarvis\/profile/],
        ["Updates", /\/jarvis\/says/],
      ],
    ],
    [
      "/school",
      "School sections",
      [
        ["Notes", /\/notes/],
        ["Classes", /\/school/],
      ],
    ],
  ] as const;
  for (const [start, nav, items] of groups) {
    await page.goto(start);
    for (const [label, url] of items) {
      await page.getByRole("navigation", { name: nav }).getByRole("link", { name: label }).click();
      await expect(page).toHaveURL(url);
      await expect(page.getByRole("navigation", { name: nav }).getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    }
  }
});

test("calendar moves between weeks and opens a day", async ({ page }) => {
  await signUp(page, "Cal Tester");
  await page.goto("/calendar");
  const weeks = page.getByTestId("weeks");
  const start = Number(await weeks.getAttribute("data-at"));
  await page.getByRole("button", { name: "On to Next week", exact: true }).click();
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
