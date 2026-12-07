import { expect, test } from "@playwright/test";
import { pool, queryAsUser, signUp } from "./helpers";

// The Calendar by weeks (owner's pick, 2026-12-06, "Go with C"): one real week a screen, swiped sideways; plain rows (the
// day's name, each thing's picture, name and time); in this week the days gone fold away and today leads; a tap opens the day.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const TZ = "America/New_York";
const me = `current_setting('app.user_id')::uuid`;

test("a week reads in plain words, sums itself up, and a day opens as a sheet", async ({ page }) => {
  const email = await signUp(page, "Wren Week");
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

  await page.goto("/calendar?week=2027-03-08");
  const week = page.getByRole("region", { name: "Week of Mar 8" });
  await expect(week).toBeInViewport();
  await expect(week.getByText("Mar 8 to 14")).toBeVisible();
  // no month grid and no Week/Month tabs
  await expect(page.getByRole("navigation", { name: "Calendar view" })).toHaveCount(0);

  const tue = week.locator('a[data-day="2027-03-09"]');
  await expect(tue).toContainText("MATH 152");
  await expect(tue).toContainText("10 AM");
  await expect(tue).toContainText("Chem quiz");
  await expect(tue).toContainText("Advisor meeting");
  await expect(tue).toContainText("3:30 PM");
  await expect(week.locator('a[data-day="2027-03-10"]')).toContainText("Free");
  await expect(week.getByTestId("week-line")).toHaveText("2 classes, 1 quiz and 1 other plan. Tuesday is the full day.");

  // the day's sheet: each thing with its place and time, and the way to see it on the sky
  await tue.click();
  const day = page.getByRole("region", { name: "Selected day" });
  await expect(day.getByRole("heading", { name: /Tuesday/ })).toBeVisible();
  await expect(day.getByRole("button", { name: /MATH 152.*10:00 to 11:15 AM/ })).toBeVisible();
  await expect(day.getByRole("button", { name: /Advisor meeting.*Student Center 2F.*3:30 to 4:00 PM/ })).toBeVisible();
  await expect(day.getByRole("link", { name: "See this day on your sky" })).toHaveAttribute("href", /^\/\?stop=/);

  // closing the sheet keeps the week you were on
  await page.keyboard.press("Escape");
  await expect(day).toHaveCount(0);
  await expect(page).toHaveURL(/week=2027-03-08/);
  await expect(page.getByRole("region", { name: "Week of Mar 8" })).toBeInViewport();
});

test("this week leads with today, folds the days gone, and moves to the next", async ({ page }) => {
  const email = await signUp(page, "Tate Today");
  await pool.query("update users set timezone = $2 where email = $1", [email.toLowerCase(), TZ]);
  const [{ dow }] = await queryAsUser<{ dow: number }>(email, `select extract(isodow from now() at time zone '${TZ}')::int as dow`);
  await page.goto("/plan"); // the old week address shows the same page
  const week = page.getByRole("region", { name: "This week" });
  await expect(week).toBeInViewport();
  await expect(week.locator('a[aria-current="date"]')).toContainText("Today");

  const fold = week.getByTestId("week-fold");
  if (dow > 1) {
    // the days already gone sit folded above today, and open with a tap
    await expect(fold).toContainText("Earlier this week");
    await expect(fold.getByRole("link")).toHaveCount(0);
    await fold.locator("summary").click();
    await expect(fold.getByRole("link")).toHaveCount(dow - 1);
  } else {
    await expect(fold).toHaveCount(0);
  }
  // with fewer than three days left, next week's start follows, named
  await expect(week.getByText("Next week starts")).toHaveCount(dow >= 6 ? 1 : 0);

  // the arrow moves one week (a swipe does the same); "This week" comes back
  await page.getByRole("button", { name: "Later: Next week", exact: true }).click();
  await expect(page.getByRole("region", { name: "Next week" })).toBeInViewport();
  await page.getByRole("button", { name: "This week", exact: true }).click();
  await expect(week).toBeInViewport();
});

test("at Extra large text the week still reads: names whole or shortened at a word, nothing overlapping, arrows clear of Back", async ({
  page,
  context,
  baseURL,
}) => {
  const email = await signUp(page, "Lex Large");
  await pool.query("update users set timezone = $2 where email = $1", [email.toLowerCase(), TZ]);
  const add = (title: string, kind: string, start: string, end: string) =>
    queryAsUser(email, `insert into calendar_events (user_id, title, kind, starts_at, ends_at) values (${me}, $1, $2, $3, $4)`, [title, kind, start, end]);
  await add("Organic Chemistry II lecture", "class", "2027-03-09T14:00:00Z", "2027-03-09T15:15:00Z");
  await add("Problem Set 7: Integration by parts", "personal", "2027-03-09T17:00:00Z", "2027-03-09T18:00:00Z");
  await add("Advisor meeting", "appointment", "2027-03-09T20:30:00Z", "2027-03-09T21:00:00Z");
  await add("Study group in the library", "study", "2027-03-09T23:00:00Z", "2027-03-10T00:30:00Z");
  await context.addCookies([{ name: "lf_text", value: "xlarge", url: baseURL! }]);
  await page.goto("/calendar?week=2027-03-08");
  await expect(page.locator("html")).toHaveAttribute("data-text", "xlarge");
  const week = page.getByRole("region", { name: "Week of Mar 8" });
  await expect(week).toBeInViewport();

  const tue = week.locator('a[data-day="2027-03-09"]');
  // each name is the whole title or ends at a whole word with "…", and is never clipped by the row
  const names = await tue
    .locator(".lf-week-thing-name")
    .evaluateAll((els) => els.map((e) => ({ text: e.textContent ?? "", clipped: e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1 })));
  expect(names.map((n) => n.text)).toEqual(["Organic Chemistry II…", "Problem Set 7…", "Advisor meeting", "Study group in the…"]);
  expect(names.filter((n) => n.clipped)).toEqual([]);

  // no thing's line overlaps another, and nothing pokes out of the page sideways
  const boxes = await tue.locator(".lf-week-thing").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].top).toBeGreaterThanOrEqual(boxes[i - 1].bottom - 0.5);
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sideways).toBeLessThanOrEqual(1);

  // the week's arrows sit clear of the top bar's Back button
  const back = await page.getByRole("button", { name: "Back", exact: true }).boundingBox();
  const earlier = await week.getByRole("button", { name: /^Earlier/ }).boundingBox();
  expect(back && earlier).toBeTruthy();
  const apart = earlier!.y >= back!.y + back!.height || earlier!.x >= back!.x + back!.width;
  expect(apart).toBe(true);
});

test("a Sunday-start account's week runs Sunday to Saturday, with today leading", async ({ page }) => {
  const email = await signUp(page, "Sunny Sunday");
  await pool.query("update users set timezone = $2, preferences = coalesce(preferences, '{}'::jsonb) || '{\"weekStartsOn\":0}'::jsonb where email = $1", [
    email.toLowerCase(),
    TZ,
  ]);
  await page.goto("/calendar");
  const week = page.getByRole("region", { name: "This week" });
  await expect(week).toBeInViewport();
  const fold = week.getByTestId("week-fold");
  if (await fold.count()) await fold.locator("summary").click();
  // the week's own seven days (not next week's preview): first a Sunday, last a Saturday
  const days = await week.locator("a[data-day]").evaluateAll((els) => els.map((e) => e.getAttribute("data-day")!));
  const own = days.slice(0, 7);
  const dow = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
  expect(own).toHaveLength(7);
  expect(dow(own[0])).toBe(0);
  expect(dow(own[6])).toBe(6);
  await expect(week.locator('a[aria-current="date"]')).toContainText("Today");
});

test("old links still land: /plan?date= opens that day's week and its sheet; Today's stop links stay on Today", async ({ page }) => {
  const email = await signUp(page, "Lin Links");
  await pool.query("update users set timezone = $2 where email = $1", [email.toLowerCase(), TZ]);
  await queryAsUser(email, `insert into calendar_events (user_id, title, kind, starts_at, ends_at) values (${me}, 'Lab', 'class', $1, $2)`, [
    "2027-03-09T15:00:00Z",
    "2027-03-09T16:00:00Z",
  ]);
  await page.goto("/plan?date=2027-03-09");
  await expect(page.getByRole("region", { name: "Week of Mar 8" })).toBeInViewport();
  const day = page.getByRole("region", { name: "Selected day" });
  await expect(day.getByRole("heading", { name: /Tuesday/ })).toBeVisible();
  // "See this day on your sky" is a Today stop link, untouched by the Calendar
  const sky = day.getByRole("link", { name: "See this day on your sky" });
  await expect(sky).toHaveAttribute("href", /^\/\?stop=/);
  // the reminders' plain /plan opens this week
  await page.goto("/plan");
  await expect(page.getByRole("region", { name: "This week" })).toBeInViewport();
});
