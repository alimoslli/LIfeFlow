import { expect, test, type Page } from "@playwright/test";
import { queryAsUser, signUp } from "./helpers";

/**
 * The one add control (owner's pictures v6-8 and v7-1, approved 2026-12-06): the talk button's night twin in the top bar, left of
 * search, on adding pages only. Its sheet ("Bring it in") puts the page's own kind first, everything saved goes through the existing
 * forms, and what lands is said by the skyling with a real Undo. The old per-page add buttons are gone.
 */
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const control = (page: Page) => page.locator("[data-add-slot]");
const sheet = (page: Page) => page.getByRole("dialog", { name: "Bring it in" });

/** The page may not have hydrated when the first tap lands, so tap until the sheet is up. */
async function openSheet(page: Page) {
  await expect(async () => {
    if (!(await sheet(page).isVisible())) await control(page).click({ timeout: 3_000 });
    await expect(sheet(page)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

async function stepIn(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

test("the control is on adding pages only, 44 px, immediately left of search", async ({ page }) => {
  const email = await signUp(page, "Ada Add");
  await queryAsUser(email, "insert into courses (user_id, name) select id, 'BIO 110' from users where email = $1", [email]);
  for (const [path, shows] of [
    ["/", true],
    ["/tasks", true],
    ["/calendar", true],
    ["/goals", true],
    ["/finances/bills", true],
    ["/finances/transactions", true],
    ["/school", true],
    ["/money", false],
    ["/jarvis", false],
    ["/settings", false],
  ] as const) {
    await stepIn(page, path);
    await expect(control(page), path).toHaveCount(shows ? 1 : 0);
    if (!shows) continue;
    const b = (await control(page).boundingBox())!;
    const s = (await page.getByRole("button", { name: "Search and ask" }).boundingBox())!;
    expect(Math.round(b.width), `${path} width`).toBe(44);
    expect(Math.round(b.height), `${path} height`).toBe(44);
    expect(s.x - (b.x + b.width), `${path}: right beside search`).toBeLessThan(4);
  }
});

test("the sheet puts the page's own kind first and still reaches every kind", async ({ page }) => {
  const email = await signUp(page, "Ola Order");
  await queryAsUser(email, "insert into courses (user_id, name) select id, 'BIO 110' from users where email = $1", [email]);
  for (const [path, first] of [
    ["/tasks", "todo"],
    ["/calendar", "event"],
    ["/goals", "goal"],
    ["/finances/bills", "bill"],
    ["/finances/transactions", "spend"],
    ["/school", "course"],
    ["/", "todo"],
  ] as const) {
    await stepIn(page, path);
    await openSheet(page);
    const kinds = await sheet(page)
      .locator("[data-add-kind]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-add-kind")));
    expect(kinds[0], `${path}: first kind`).toBe(first);
    // nothing was lost with the buttons that left the pages
    expect([...kinds].sort(), `${path}: every kind`).toEqual(["assignment", "bill", "course", "event", "goal", "milestone", "shift", "spend", "todo"]);
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();
  }
  // Goals' Done view leads with a milestone
  await stepIn(page, "/goals?view=done");
  await openSheet(page);
  expect(await sheet(page).locator("[data-add-kind]").first().getAttribute("data-add-kind")).toBe("milestone");
});

test("the per-page add buttons are gone and To-dos keeps its line", async ({ page }) => {
  const email = await signUp(page, "Rae Removed");
  await queryAsUser(email, "insert into courses (user_id, name) select id, 'BIO 110' from users where email = $1", [email]);
  // the add control itself is named "Add"; the old per-page buttons were not that control
  const none = (name: string | RegExp, exact = true) => page.getByRole("button", { name, exact }).and(page.locator(":not([data-add-slot])"));
  await stepIn(page, "/goals");
  await expect(none("Goal")).toHaveCount(0);
  await stepIn(page, "/goals?view=done");
  await expect(none("Milestone")).toHaveCount(0);
  await stepIn(page, "/finances/transactions");
  await expect(none("Add")).toHaveCount(0);
  await stepIn(page, "/calendar");
  await expect(none("Add")).toHaveCount(0);
  await expect(none("Event")).toHaveCount(0);
  await stepIn(page, "/finances/bills");
  await expect(none("Add a bill")).toHaveCount(0);
  await stepIn(page, "/school");
  await expect(none("Add course")).toHaveCount(0);
  await expect(none("Add assignment")).toHaveCount(0);
  await stepIn(page, "/jarvis");
  await expect(page.getByRole("button", { name: "Capture" })).toHaveCount(0);
  // To-dos: typing into the list stays
  await stepIn(page, "/tasks");
  await expect(page.getByPlaceholder("Add a to-do, in your own words")).toBeVisible();
});

async function undoLanded(page: Page, said: RegExp) {
  const landed = page.getByTestId("landed");
  await expect(landed).toContainText(said);
  await landed.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("landed")).toContainText("Took that back.");
}

test("a goal added from the sheet is said by the skyling, and Undo really removes it", async ({ page }) => {
  const email = await signUp(page, "Gus Goal");
  await stepIn(page, "/goals");
  await openSheet(page);
  await sheet(page).locator('[data-add-kind="goal"]').click();
  await page.getByRole("dialog", { name: "Add a goal" }).getByLabel("Goal", { exact: true }).fill("Read 12 books");
  await page.getByRole("dialog", { name: "Add a goal" }).getByRole("button", { name: "Add goal" }).click();
  // its own words, its picture and name, and a real Undo button (not a bare link)
  await expect(page.getByTestId("landed")).toContainText('I put "Read 12 books" on your goals.');
  expect((await queryAsUser(email, "select 1 from personal_goals")).length).toBe(1);
  await undoLanded(page, /Read 12 books/);
  expect((await queryAsUser(email, "select 1 from personal_goals")).length).toBe(0);
  await expect(page.getByText("Read 12 books", { exact: true })).toHaveCount(0);
});

test("an event from Calendar's sheet and a to-do typed on To-dos: each lands in the skyling's words and Undo takes it back", async ({ page }) => {
  const email = await signUp(page, "Eve Event");
  await stepIn(page, "/calendar");
  await openSheet(page);
  await sheet(page).locator('[data-add-kind="event"]').click();
  const form = page.getByRole("dialog", { name: "New event" });
  await form.getByLabel("Title").fill("Study group");
  await form.getByRole("button", { name: "Add event" }).click();
  await expect(page.getByTestId("landed")).toContainText('I put "Study group" on your calendar.');
  expect((await queryAsUser(email, "select 1 from calendar_events where title = 'Study group'")).length).toBe(1);
  await undoLanded(page, /Study group/);
  expect((await queryAsUser(email, "select 1 from calendar_events where title = 'Study group'")).length).toBe(0);

  await stepIn(page, "/tasks");
  await page.getByPlaceholder("Add a to-do, in your own words").fill("Renew bus pass");
  await page.getByRole("button", { name: "Add to-do" }).click();
  await expect(page.getByTestId("landed")).toContainText('I put "Renew bus pass" on your to-dos.');
  expect((await queryAsUser(email, "select 1 from tasks where title = 'Renew bus pass'")).length).toBe(1);
  await undoLanded(page, /Renew bus pass/);
  expect((await queryAsUser(email, "select 1 from tasks where title = 'Renew bus pass'")).length).toBe(0);
});

test("a bill and a class from their pages' sheets reach the same forms and undo", async ({ page }) => {
  const email = await signUp(page, "Bea Bill");
  await stepIn(page, "/finances/bills");
  await openSheet(page);
  await sheet(page).locator('[data-add-kind="bill"]').click();
  const bill = page.getByRole("dialog", { name: "Add a bill" });
  await bill.getByLabel("Name").fill("Spotify");
  await bill.getByLabel("Amount ($)").fill("11.99");
  await bill.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByTestId("landed")).toContainText('I put "Spotify" on your bills.');
  await undoLanded(page, /Spotify/);
  expect((await queryAsUser(email, "select 1 from recurring_items where name = 'Spotify' and status = 'active'")).length).toBe(0);

  await stepIn(page, "/school");
  await openSheet(page);
  await sheet(page).locator('[data-add-kind="course"]').click();
  const course = page.getByRole("dialog", { name: "Add a course" });
  await course.getByLabel("Course name").fill("Intro to Psychology");
  await course.getByRole("button", { name: "Add course" }).click();
  await expect(page.getByTestId("landed")).toContainText('I put "Intro to Psychology" on your classes.');
  expect((await queryAsUser(email, "select 1 from courses where name = 'Intro to Psychology'")).length).toBe(1);
  await undoLanded(page, /Intro to Psychology/);
  expect((await queryAsUser(email, "select 1 from courses where name = 'Intro to Psychology'")).length).toBe(0);
});

test("a photo of a schedule: read, checked, put on the sky, and Undo takes all of it back", async ({ page }) => {
  const email = await signUp(page, "Pia Photo");
  await stepIn(page, "/tasks");
  await openSheet(page);
  await sheet(page)
    .getByRole("button", { name: /A photo/ })
    .click();
  const shot = await page.context().newPage();
  await shot.setContent(`<body style="font:16px sans-serif"><h2>Fall schedule (made up)</h2><p>BIO 110 Mon Wed Fri 10:00 to 10:50</p></body>`);
  const buffer = await shot.screenshot({ type: "png" });
  await shot.close();
  await page.getByTestId("add-photo-file").setInputFiles({ name: "schedule.png", mimeType: "image/png", buffer });
  const card = page.getByTestId("pin-card");
  await expect(card).toBeVisible({ timeout: 30_000 });
  // plain lines with their pixel pictures: no coloured dots and no key
  await expect(card.getByTestId("pin-row")).toHaveCount(2);
  expect((await queryAsUser(email, "select 1 from courses")).length).toBe(0); // nothing is saved before the yes
  await card.getByTestId("pin-save").click();
  await expect(page.getByTestId("landed")).toContainText("I added 2 classes");
  expect((await queryAsUser(email, "select 1 from courses")).length).toBe(2);
  await undoLanded(page, /I added 2 classes/);
  expect((await queryAsUser(email, "select 1 from courses")).length).toBe(0);
});

test("the sheet's ways bring you to where things are connected", async ({ page }) => {
  await signUp(page, "Wes Ways");
  await stepIn(page, "/tasks");
  await openSheet(page);
  for (const [name, href] of [
    ["Your school", "/settings/integrations"],
    ["Your calendar", "/settings/integrations"],
    ["Your bank", "/finances/accounts"],
    ["An email", "/inbox"],
  ] as const)
    await expect(sheet(page).getByRole("link", { name: new RegExp(name) })).toHaveAttribute("href", href);
  await expect(sheet(page).getByRole("button", { name: /^Tell / })).toBeVisible();
});

test("Extra large text: the sheet and its kinds fit the phone and every target is 44 px", async ({ page, context, baseURL }) => {
  await signUp(page, "Xena Xl");
  await context.addCookies([{ name: "lf_text", value: "xlarge", url: baseURL! }]);
  for (const path of ["/tasks", "/goals"]) {
    await stepIn(page, path);
    await expect(page.locator("html")).toHaveAttribute("data-text", "xlarge");
    const b = (await control(page).boundingBox())!;
    // in rem like the talk button, so it grows with the text and is never under 44 px
    expect(b.width).toBeGreaterThanOrEqual(43.5);
    const search = (await page.getByRole("button", { name: "Search and ask" }).boundingBox())!;
    expect(search.x - (b.x + b.width)).toBeLessThan(4);
    await openSheet(page);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over, `${path}: overflow`).toBeLessThanOrEqual(1);
    const small = await sheet(page)
      .locator("[data-add-kind], a, button")
      .evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent));
    expect(small, `${path}: targets under 44 px`).toEqual([]);
    const sheetBox = (await sheet(page).boundingBox())!;
    expect(sheetBox.x + sheetBox.width).toBeLessThanOrEqual(390.5);
    await page.keyboard.press("Escape");
  }
});

test.describe("the iPhone app's shell", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148" });
  test("with the native bridge and a Dynamic Island, the control sits below the inset, 44 px, and opens the sheet", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { Capacitor: object }).Capacitor = { isNativePlatform: () => true, PluginHeaders: [] };
    });
    await signUp(page, "Ian Island");
    await stepIn(page, "/tasks");
    await page.addStyleTag({ content: ":root{--lf-inset-top:59px;--lf-inset-right:0px;--lf-inset-left:0px}" });
    const bar = (await page.locator("[data-app-bar]").boundingBox())!;
    const b = (await control(page).boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(bar.y + 59 - 0.5);
    expect(b.y + b.height).toBeLessThanOrEqual(bar.y + 59 + 48.5);
    expect(Math.round(b.width)).toBe(44);
    expect(b.x + b.width).toBeLessThanOrEqual(390);
    await openSheet(page);
    await expect(sheet(page).getByRole("button", { name: /^Tell / })).toBeVisible();
  });
});
