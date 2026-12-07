import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { middayZone, queryAsUser, setZone, signUp } from "./helpers";
import { seedBusyStudent } from "./insight-seed";

/**
 * Insight clouds on a phone (owner, 2026-11-12): the clouds say something true about the person's own week, as
 * weather (white a tip, grey a heads-up, dark with rain real trouble), each with one line of why and one button. A busy
 * student sees real ones, the Money lock removes every money one, and a new account sees a couple of calm tips, never an
 * empty sky. On a phone they live on the skyling's page, not on Today (owner, 2026-11-16, item 2 of the Today list).
 * Set INSIGHT_SHOTS=1 to also write the pictures (393x852 at 2x) under docs/design/2026-11-12-insight-clouds/.
 */
test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const DIR = "docs/design/2026-11-12-insight-clouds";
const shoot = async (page: Page, name: string) => {
  if (!process.env.INSIGHT_SHOTS) return;
  mkdirSync(DIR, { recursive: true });
  await page.screenshot({ path: `${DIR}/${name}.png` });
};
const row = (page: Page) => page.locator('[aria-label="Ideas to try"]:visible').first();
const heads = async (page: Page) => (await row(page).locator(".lf-idea-head").allInnerTexts()).map((t) => t.trim());

test("a busy student sees real insights, as weather; a tap fills the bar or does the one fix, with Undo", async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const email = await signUp(page, "Maya Torres");
  await seedBusyStudent(email);
  await page.goto("/jarvis");
  await expect(row(page).getByRole("button").first()).toBeVisible();

  const said = await heads(page);
  expect(said.length).toBeLessThanOrEqual(3);
  // rank: the shortfall first (real names, day, amounts), then the clash, never two about the same thing
  expect(said[0]).toMatch(/^Rent \$850 \w+, you have \$620$/);
  expect(said[1]).toMatch(/^Lab 4 due \w+/);
  expect(said.join(" | ")).not.toMatch(/did you know|assistant|\bAI\b|—|missed|behind|slipping/i);
  for (const t of said) expect(t.split(/\s+/).length, t).toBeLessThanOrEqual(9);
  // weather: the shortfall and the clash are storms, with rain behind the words
  const clouds = row(page).locator(".lf-idea-cloud");
  await expect(clouds.nth(0)).toHaveAttribute("data-weather", "storm");
  await expect(clouds.nth(1)).toHaveAttribute("data-weather", "storm");
  await expect(row(page).locator(".lf-idea-rain").first()).toBeAttached();
  // the cloud's whole body is one tap target, at least 44 px tall
  for (const b of await row(page).getByRole("button").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(30);
  for (const c of await clouds.all()) expect((await c.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await shoot(page, "busy-student-day");

  // the cloud sits above the message box, never on it
  const bar = page.locator('textarea[aria-label="Message Ray"]:visible').first();
  const barTop = (await bar.boundingBox())!.y;
  for (const c of await clouds.all()) {
    const box = (await c.boundingBox())!;
    if (box.x + box.width > 0 && box.x < 393) expect(box.y + box.height).toBeLessThanOrEqual(barTop + 0.5);
  }

  // a tap that asks: the grey heads-up fills the bar, nothing is sent
  const quiz = row(page).getByRole("button", { name: /Quiz 2 due/ });
  if (await quiz.count()) {
    await quiz.click();
    await expect(page.locator('textarea[aria-label="Message Ray"]:visible').first()).toHaveValue(/^Help me finish Quiz 2 before it's due/);
    await expect(page.locator(".lf-bubble-me")).toHaveCount(0);
  }

  // a tap that does the one fix: the reminder to cover the rent, with what changed and Undo
  await row(page)
    .getByRole("button", { name: /Remind me to cover it/ })
    .click();
  await expect(row(page).getByText(/Added the to-do "Cover Rent/)).toBeVisible();
  expect(await queryAsUser(email, "select title from tasks where title like 'Cover Rent%'")).toHaveLength(1);
  await shoot(page, "fix-done-with-undo");
  await row(page).getByRole("button", { name: /Undo/ }).click();
  await expect(row(page).getByText("Undone.")).toBeVisible();
  expect(await queryAsUser(email, "select title from tasks where title like 'Cover Rent%'")).toHaveLength(0);

  // the same Today at night: the dark cloud keeps its light edge, the words stay readable
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("/jarvis");
  await expect(row(page).getByRole("button").first()).toBeVisible();
  await shoot(page, "busy-student-night");
  // swipe to the grey heads-up
  await row(page).evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
  await shoot(page, "busy-student-night-grey");
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await page.goto("/jarvis");
  await row(page).evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
  await shoot(page, "busy-student-day-grey");
});

test("the Money lock on: no money insight at all, only the rest of the week", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const email = await signUp(page, "Maya Torres");
  await seedBusyStudent(email, { locked: true });
  await page.goto("/jarvis");
  await expect(row(page).getByRole("button").first()).toBeVisible();
  const text = await row(page).innerText();
  expect(text).not.toMatch(/\$|Rent|available|bill|spent|checking|savings/i);
  expect(await heads(page)).toContainEqual(expect.stringMatching(/^Lab 4 due|^Quiz 2 due/));
  await shoot(page, "money-lock-on");
});

test.describe("a new account", () => {
  // an evening tip ("What should I do with tonight?") leads the sky after 4 PM and the server reads the real clock: browser and
  // account sit where it is midday now, so this passes at any hour
  const TZ = middayZone();
  test.use({ timezoneId: TZ });

  test("a new account with nothing: a couple of calm white tips, never an empty sky; a tap fills the bar", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await setZone(await signUp(page, "Cleo Cloud"), TZ);
    await page.goto("/jarvis");
    const buttons = row(page).getByRole("button");
    await expect(buttons).toHaveCount(2);
    for (const c of await row(page).locator(".lf-idea-cloud").all()) await expect(c).toHaveAttribute("data-weather", "tip");
    await expect(row(page).locator(".lf-idea-rain")).toHaveCount(0);
    await expect(buttons.first()).toContainText("Try it");
    await shoot(page, "new-account");
    await buttons.first().click();
    await expect(page.locator('textarea[aria-label="Message Ray"]:visible').first()).not.toHaveValue("");
    await expect(page.locator(".lf-bubble-me")).toHaveCount(0);
  });
});

test("rain and lightning are CSS only: they move normally and stand still under reduced motion", async ({ page }) => {
  const email = await signUp(page, "Maya Torres");
  await seedBusyStudent(email);
  const anim = (sel: string, pseudo?: string) =>
    page
      .locator(sel)
      .first()
      .evaluate((el, p) => getComputedStyle(el, p).animationName, pseudo);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/jarvis");
  await expect(row(page).getByRole("button").first()).toBeVisible();
  expect(await anim('[aria-label="Ideas to try"]:visible .lf-idea-rain', "::before")).toBe("lf-rain");
  await expect(row(page).locator(".lf-idea-bolt").first()).toBeAttached();
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await anim('[aria-label="Ideas to try"]:visible .lf-idea-rain', "::before")).toBe("none");
  expect(await anim('[aria-label="Ideas to try"]:visible .lf-idea-bolt')).toBe("none");
});
