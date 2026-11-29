import { expect, test } from "@playwright/test";
import { pool } from "./helpers";
import { noSideScroll, recStarts, seedRoom, signInOwner, spoken, stubDictation, stubSpeech } from "./hq-room-helpers";

// Track 1 step 3 on a laptop: a click on Talk listens hands-free (no holding with a mouse), "Done talking" stops it, and
// he sends with one tap. A reply quotes what it answers.
test.use({ viewport: { width: 1280, height: 800 } });

test("a laptop: Reply, click Talk, Done talking, Send", async ({ page }) => {
  test.setTimeout(90_000);
  await stubSpeech(page);
  await stubDictation(page, "Shouldn't take long, thanks.");
  await signInOwner(page);
  await seedRoom();
  await page.goto("/hq/room");
  await page.waitForTimeout(500);
  expect(await recStarts(page)).toBe(0);
  await page.locator(".hq-bubble", { hasText: "A new check catches it first." }).getByRole("button", { name: "Reply to CTO" }).click();
  await expect(page.getByTestId("replying")).toContainText("Replying to CTO");
  await page.getByRole("button", { name: "Talk" }).click();
  await expect(page.getByRole("button", { name: "Done talking" })).toBeVisible();
  await expect(page.getByLabel("Your message to the room")).toHaveValue("Shouldn't take long, thanks.");
  await page.getByRole("button", { name: "Done talking" }).click();
  // Nothing sends on its own when he stops talking.
  await page.waitForTimeout(500);
  expect(page.url()).not.toContain("done=");
  await page.getByRole("button", { name: "Send" }).click();
  await page.waitForURL(/\/hq\/room\?done=/);
  const mine = page.getByTestId("room-mine").last();
  await expect(mine).toContainText("Shouldn't take long, thanks.");
  await expect(mine).toContainText("A new check catches it first.");
  const r = await pool.query("select p.from_role from hq_room_messages m join hq_room_messages p on p.id = m.reply_to where m.body = $1", [
    "Shouldn't take long, thanks.",
  ]);
  expect(r.rows).toEqual([{ from_role: "developer" }]);
  expect(await noSideScroll(page)).toBe(true);
  expect(await spoken(page)).toEqual([]);
});
