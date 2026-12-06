import { expect, test } from "@playwright/test";
import { pool, queryAsUser, signUp } from "./helpers";

// The Calendar as a real month (owner's yes on the picture, 2026-12-06, v6-1): one week open with each thing as its pixel
// icon and one word, other weeks small rows that open with a tap, a line that sums up the open week, and a day's sheet.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const TZ = "America/New_York";
const me = `current_setting('app.user_id')::uuid`;

test("a week opens with its things as icons and words, sums itself up, and a day opens as a sheet", async ({ page }) => {
  const email = await signUp(page, "Mona Month");
  await pool.query("update users set timezone = $2 where email = $1", [email.toLowerCase(), TZ]);
  // the week of Monday, March 8, 2027 (well in the future, so nothing in it has passed)
  const add = (title: string, kind: string, start: string, end: string, location: string | null = null) =>
    queryAsUser(email, `insert into calendar_events (user_id, title, kind, location, starts_at, ends_at) values (${me}, $1, $2, $3, $4, $5)`, [
      title,
      kind,
      location,
      start,
      end,
    ]);
  await add("PSY 101", "class", "2027-03-08T15:00:00Z", "2027-03-08T16:15:00Z", "Hall 4");
  await add("MATH 152", "class", "2027-03-09T15:00:00Z", "2027-03-09T16:15:00Z");
  await add("Chem quiz", "exam", "2027-03-09T18:00:00Z", "2027-03-09T19:00:00Z");
  await add("Advisor meeting", "appointment", "2027-03-09T20:30:00Z", "2027-03-09T21:00:00Z", "Student Center 2F");

  await page.goto("/calendar?month=2027-03");
  // no Week/Month tabs and no timeline on top
  await expect(page.getByRole("navigation", { name: "Calendar view" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("March 2027");

  // March 2027 opens on its first week; the week of the 8th is a small row with its blocks, and a tap opens it
  const small = page.getByRole("link", { name: "Open the week of March 8" });
  await expect(small.locator('[data-day="2027-03-09"] .lf-cal-blocks i')).toHaveCount(3);
  await small.click();
  const open = page.getByTestId("open-week");
  const tue = open.getByRole("link", { name: /^Tuesday, March 9: 3 items$/ });
  await expect(tue).toContainText("MATH");
  await expect(tue).toContainText("Quiz");
  await expect(tue).toContainText("Meet");
  await expect(open.getByRole("link", { name: /^Monday, March 8: 1 item$/ })).toContainText("PSY");
  await expect(page.getByTestId("week-line")).toHaveText("Week of Mar 8: 2 classes, 1 quiz and 1 other plan. Tuesday is the full day.");

  // the day's sheet: each thing with its place and time, and the way to see it on the sky
  await tue.click();
  const day = page.getByRole("region", { name: "Selected day" });
  await expect(day.getByRole("heading", { name: /Tuesday/ })).toBeVisible();
  await expect(day.getByRole("button", { name: /MATH 152.*10:00 to 11:15 AM/ })).toBeVisible();
  await expect(day.getByRole("button", { name: /Advisor meeting.*Student Center 2F.*3:30 to 4:00 PM/ })).toBeVisible();
  await expect(day.getByRole("link", { name: "See this day on your sky" })).toHaveAttribute("href", /^\/\?stop=/);

  // closing the sheet keeps the week you opened
  await page.keyboard.press("Escape");
  await expect(day).toHaveCount(0);
  await expect(page).toHaveURL(/week=2027-03-08/);
  await expect(page.getByTestId("open-week").getByRole("link", { name: /^Tuesday, March 9/ })).toBeVisible();
});

test("the old week address shows the same month, with today's week open", async ({ page }) => {
  await signUp(page, "Paul Plan");
  await page.goto("/plan");
  await expect(page.getByTestId("open-week").locator(".lf-cal-today")).toHaveCount(1);
  await expect(page.getByTestId("week-line")).toBeVisible();
  await expect(page.getByText("Tap a week to open it. Tap a day for its details.")).toBeVisible();
});
