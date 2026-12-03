import { expect, test } from "@playwright/test";
import { queryAsUser, signUp } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

// Plan my week (owner's yes on the picture, 2026-12-03: "i hate boxes"): the plan comes back in the middle of Today as
// plain lines with no box, "Book it" and "Not now"; after Book it, one line says what was booked, with Undo. The test
// model answers; our planner decides the times.
test("Plan my week on a phone: plain lines, Book it books, one line back with Undo, Undo takes it back", async ({ page }) => {
  const email = await signUp(page, "Wes Week");
  const [course] = await queryAsUser<{ id: string }>(
    email,
    "insert into courses (user_id, name, code) values (current_setting('app.user_id')::uuid, 'English', 'ENG 102') returning id",
  );
  await queryAsUser(
    email,
    "insert into assignments (user_id, course_id, title, kind, due_at, dedupe_key) values (current_setting('app.user_id')::uuid, $1, 'Essay draft', 'assignment', now() + interval '3 days', 'e2e-essay')",
    [course.id],
  );

  await page.goto("/");
  const box = page.locator(".dc-dock").getByRole("textbox", { name: "Message Ray" });
  await box.fill("Plan my week");
  await box.press("Enter");

  const reply = page.locator('[data-testid="today-reply"]:visible');
  const plan = reply.getByTestId("week-plan");
  await expect(plan).toContainText("Here's a week that fits", { timeout: 20_000 });
  // the card lists every session it would book, from the person's own records (QA, 2026-12-03)
  await expect(reply.getByTestId("week-sessions")).toContainText(/Book (this study session|these \d+ study sessions)\?/);
  await expect(reply.getByTestId("week-sessions")).toContainText(/\w{3} \d{1,2}(:\d\d)?( [AP]M)? – \d{1,2}(:\d\d)? [AP]M · Work on Essay draft/);
  // no box: no card background, ring or shadow around the plan (owner: "i hate boxes")
  const look = await reply.evaluate((el) => {
    const s = getComputedStyle(el);
    return { bg: s.backgroundColor, shadow: s.boxShadow };
  });
  expect(look.bg).toBe("rgba(0, 0, 0, 0)");
  expect(look.shadow).toBe("none");
  // nothing booked before the tap
  expect(await queryAsUser(email, "select id from calendar_events where kind = 'study'")).toHaveLength(0);
  await expect(reply.getByRole("button", { name: "Not now" })).toBeVisible();

  await reply.getByRole("button", { name: "Book it" }).click();
  await expect(reply.getByTestId("week-booked")).toContainText(/^Booked \d+ study sessions? this week\. \w+ \d{1,2}(:\d\d)? (AM|PM) is first\./);
  // once booked, only that line (and Undo) is left
  await expect(plan).toHaveCount(0);
  await expect.poll(async () => (await queryAsUser(email, "select id from calendar_events where kind = 'study'")).length).toBeGreaterThan(0);

  await reply.getByRole("button", { name: "Undo" }).click();
  await expect(reply).toContainText(/Took that back/);
  await expect.poll(async () => (await queryAsUser(email, "select id from calendar_events where kind = 'study'")).length).toBe(0);
});

test("the empty chat has Plan my week as one line of words", async ({ page }) => {
  await signUp(page, "Cora Chat");
  await page.goto("/jarvis");
  const line = page.getByTestId("plan-week");
  await expect(line).toHaveText("Plan my week");
  await expect(line).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});
