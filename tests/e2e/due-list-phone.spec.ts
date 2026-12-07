import { expect, test, type Page } from "@playwright/test";
import { queryAsUser, signUp } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

/**
 * One list of what's due (audit 2026-12-02, finding 2): To-dos and School read the same things. A to-do tied to a class shows
 * under that class on School; an assignment shows on To-dos with its class; one thing shows once; and a tick on either page
 * ticks the real record, with its own star.
 */
async function seed(page: Page) {
  const email = await signUp(page, "Maya Torres");
  const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
  await queryAsUser(email, "insert into courses (user_id, name, code, color) select id, 'Intro to Biology', 'BIO 110', '#059669' from users where email = $1", [
    email,
  ]);
  await queryAsUser(
    email,
    `insert into assignments (user_id, course_id, title, kind, due_at, due_all_day, dedupe_key, source)
     select u.id, c.id, 'Lab report 3', 'assignment', $2, false, 'k-lab', 'manual' from users u join courses c on c.user_id = u.id where u.email = $1`,
    [email, at(2)],
  );
  await queryAsUser(
    email,
    `insert into tasks (user_id, course_id, title, due_at, due_all_day, source)
     select u.id, c.id, 'Study for the Bio quiz', $2, false, 'manual' from users u join courses c on c.user_id = u.id where u.email = $1`,
    [email, at(3)],
  );
  await queryAsUser(
    email,
    `insert into tasks (user_id, title, due_at, due_all_day, source) select id, 'Buy a calculator', $2, false, 'manual' from users where email = $1`,
    [email, at(1)],
  );
  return { email, at };
}

test("To-dos shows the class's assignment with its class, School shows the class's to-do under it, and each shows once", async ({ page }) => {
  test.setTimeout(120_000);
  const { email, at } = await seed(page);
  // the same piece of work written twice (a to-do with the assignment's words, due the same moment) is one thing
  await queryAsUser(
    email,
    `insert into tasks (user_id, course_id, title, due_at, due_all_day, source)
     select u.id, c.id, 'lab report 3', $2, false, 'manual' from users u join courses c on c.user_id = u.id where u.email = $1`,
    [email, at(2)],
  );

  // the week's tabs: each thing sits on the day it is due, and "Lab report 3" (written twice) is one star
  const day = (n: number) => at(n).slice(0, 10);
  await page.goto(`/tasks?day=${day(1)}`);
  await expect(page.locator("[data-source]").filter({ hasText: "Buy a calculator" })).toHaveCount(1);
  await page.goto(`/tasks?day=${day(3)}`);
  await expect(page.locator("[data-source]").filter({ hasText: "Study for the Bio quiz" })).toContainText("BIO 110");
  await page.goto(`/tasks?day=${day(2)}`);
  const rows = page.locator("[data-source]");
  await expect(rows).toHaveCount(1);
  const lab = rows.filter({ hasText: "Lab report 3" });
  await expect(lab).toHaveCount(1);
  await expect(lab).toHaveAttribute("data-source", "assignment");
  await expect(lab).toContainText("BIO 110");

  await page.goto("/school?view=upcoming");
  const due = page.getByRole("region", { name: "Due" });
  const bio = due.getByRole("region", { name: /BIO 110/ });
  await expect(bio.getByTestId("assignment-row")).toHaveCount(2);
  await expect(bio.getByTestId("assignment-row").filter({ hasText: "Study for the Bio quiz" })).toContainText("To-do");
  await expect(bio.getByTestId("assignment-row").filter({ hasText: "Lab report 3" })).toHaveCount(1);
  // a to-do with no class has no class to sit under
  await expect(due.getByText("Buy a calculator")).toHaveCount(0);
});

test("ticking from either page ticks the real record and earns its own star", async ({ page }) => {
  test.setTimeout(120_000);
  const { email, at } = await seed(page);
  const one = async (sql: string) => (await queryAsUser<{ v: string }>(email, sql))[0]?.v;

  // an assignment, ticked on To-dos
  await page.goto(`/tasks?day=${at(2).slice(0, 10)}`);
  await page.getByRole("checkbox", { name: /Mark "?Lab report 3"? done/ }).click();
  await expect.poll(() => one("select status as v from assignments where title = 'Lab report 3'")).toBe("done");
  await expect.poll(() => one("select count(*)::text as v from sky_rewards where key like 'assignment:%'")).toBe("1");
  // done, it stays on its day as a lit star
  await page.goto(`/tasks?day=${at(2).slice(0, 10)}`);
  await expect(page.locator("[data-source]").filter({ hasText: "Lab report 3" })).toHaveAttribute("data-done", "true");
  await page.goto("/tasks?view=done");
  await expect(page.locator("[data-source]").filter({ hasText: "Lab report 3" })).toHaveAttribute("data-source", "assignment");

  // a to-do tied to the class, ticked on School
  await page.goto("/school?view=upcoming");
  await page
    .getByRole("region", { name: "Due" })
    .getByRole("checkbox", { name: /Mark "?Study for the Bio quiz"? done/ })
    .click();
  await expect.poll(() => one("select status as v from tasks where title = 'Study for the Bio quiz'")).toBe("done");
  await expect.poll(() => one("select count(*)::text as v from sky_rewards where key like 'task:%'")).toBe("1");
  await page.goto(`/tasks?day=${at(3).slice(0, 10)}`);
  await expect(page.locator("[data-source]").filter({ hasText: "Study for the Bio quiz" })).toHaveAttribute("data-done", "true");

  // School's Done shows both, each from its own table
  await page.goto("/school?view=completed");
  const done = page.getByRole("region", { name: "Due" }).getByTestId("assignment-row");
  await expect(done).toHaveCount(2);
});

test("the To-dos door counts the class work too", async ({ page }) => {
  test.setTimeout(120_000);
  await seed(page);
  await page.goto("/");
  await page.getByRole("navigation", { name: "Main" }).last().getByRole("button", { name: "More" }).click();
  const everything = page.getByRole("dialog", { name: "Everything else" });
  await expect(everything.getByRole("link", { name: /To-dos/ })).toContainText("3 open");
});
