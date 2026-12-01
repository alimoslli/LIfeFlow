import { expect, type Page } from "@playwright/test";
import { pool } from "./helpers";
import { insertPicture } from "./hq-cards-helpers";

export const QUESTION = "Quick fix or the proper one?";
export const UNDERSTOOD = "Got it. You want the sync fixed for good.";
export const BRIEF =
  "Goal: fix the sync for good.\nContext: it retries too often.\nDone means: no more retries.\nLimits: leave billing alone.\nOpen questions: none.";
export const HEADS_UP = "Heads up, I'm shortening the retry timer.";
export const DONE = "Done. The sync stops retrying.";

/** The layer's four levels in the room, as rows (an agent's own posts are proved in the integration tests). */
export async function seedLayer() {
  const picture = await insertPicture();
  const at = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  await pool.query(
    `insert into hq_room_messages (chat, from_role, kind, body, level, brief, picture_id, created_at) values
       ('room', 'developer', 'text', $1, 'understood', $2, null, $3),
       ('room', 'developer', 'text', $4, 'heads_up', null, null, $5),
       ('room', 'developer', 'text', $6, 'question', null, null, $7),
       ('room', 'qa', 'text', $8, 'done', null, $9, $10)`,
    [UNDERSTOOD, BRIEF, at(30), HEADS_UP, at(25), QUESTION, at(20), DONE, picture, at(10)],
  );
  return { picture };
}

export const openQuestionCount = async () =>
  (await pool.query("select count(*)::int as n from hq_room_messages where level = 'question' and answered_at is null and not held")).rows[0].n as number;

/** The layer on one screen: the question counts and lists, each level is marked, "Sent as" opens the brief, and a reply clears the question. */
export async function layerFlow(page: Page, opts: { phone: boolean }) {
  await page.goto("/hq");
  // One card (the seeded decision) plus one open question.
  await expect(page.getByTestId("weather-line")).toContainText("2 things need you");
  const list = page.getByTestId("open-questions");
  await expect(list.getByTestId("open-question")).toHaveCount(1);
  await expect(list.getByTestId("open-question")).toContainText(QUESTION);
  await expect(list.getByTestId("open-question")).toContainText("CTO");
  // The room (its sheet, one tap from the replies) marks each level.
  await page.getByTestId("open-room").click();
  await page.waitForURL(/\/hq\?room=1$/);
  await page.waitForTimeout(400);
  const q = page.getByTestId("bubble-question");
  await expect(q).toContainText("Needs you");
  await expect(q.getByTestId("question-reply")).toBeVisible();
  await expect(page.getByTestId("bubble-heads_up").getByTestId("level-tag")).toHaveText("Heads up");
  const done = page.getByTestId("bubble-done");
  await expect(done.getByTestId("level-tag")).toHaveText("Done");
  const thumb = done.getByTestId("done-picture");
  await expect(thumb).toHaveAttribute("href", /\/admin\/hq\/files\/[0-9a-f-]{36}$/);
  // "Sent as" opens the brief inside the bubble, plain text with its lines kept.
  const understood = page.getByTestId("bubble-understood");
  await expect(understood).toContainText(UNDERSTOOD);
  await expect(understood.getByTestId("brief")).toHaveCount(0);
  const sentAs = understood.getByTestId("sent-as");
  expect((await sentAs.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  await sentAs.click();
  const brief = understood.getByTestId("brief");
  await expect(brief).toContainText("Goal: fix the sync for good.");
  await expect(brief).toContainText("Limits: leave billing alone.");
  expect(await brief.locator(".hq-brief-text").evaluate((el) => getComputedStyle(el).whiteSpace)).toBe("pre-wrap");
  expect(await brief.locator(".hq-brief-text").evaluate((el) => el.textContent)).toBe(BRIEF);
  await sentAs.click();
  await expect(brief).toHaveCount(0);
  await page.goto("/hq");

  // Reply from the card: it pre-picks the CTO and replies to that question.
  await list.getByRole("button", { name: "Reply to CTO" }).click();
  await expect(page.getByTestId("replying")).toContainText(QUESTION);
  await expect(page.getByTestId("to-row").getByRole("button", { name: "CTO" })).toHaveAttribute("aria-pressed", "true");
  const box = page.getByLabel("Your message to the room");
  await box.fill("The proper one, please.");
  await page.getByRole("button", { name: "Send" }).click();
  await page.waitForURL(/\/hq\?done=/);
  expect(await openQuestionCount()).toBe(0);
  await expect(page.getByTestId("weather-line")).toContainText("One thing needs you");
  await expect(page.getByTestId("open-questions")).toHaveCount(0);
  await page.goto("/hq?room=1");
  const answered = page.getByTestId("bubble-question");
  await expect(answered.getByTestId("level-tag")).toHaveText("Answered");
  await expect(answered.getByTestId("question-reply")).toHaveCount(0);
  const reply = await pool.query("select reply_to, recipients from hq_room_messages where from_role = 'owner' order by created_at desc limit 1");
  expect(reply.rows[0].recipients).toEqual(["developer"]);
  if (opts.phone) expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
}
