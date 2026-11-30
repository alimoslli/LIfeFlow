import { expect, test } from "@playwright/test";
import { pool } from "./helpers";
import { ASK, bigTargets, CATCH_UP, noSideScroll, recStarts, seedRoom, signInOwner, spoken, stubDictation, stubSpeech } from "./hq-room-helpers";

// HQ is one screen on a laptop (ONE-SCREEN.md, Track 1 step 4): what needs him and the office on the left, the meeting
// room beside them with Talk at its foot; a desk opens as a card in the middle. A click on Talk listens hands-free and
// he sends with one tap. Nothing plays or listens on its own.
test.use({ viewport: { width: 1280, height: 800 } });

for (const scheme of ["light", "dark"] as const) {
  test(`one screen on a laptop (${scheme}): needs you, the office, and the room beside them`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme });
    await stubSpeech(page);
    await signInOwner(page);
    await seedRoom();
    await page.goto("/hq");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 thing needs you");
    await expect(page.getByText(CATCH_UP)).toBeVisible();
    await expect(page.getByTestId("needs-you").getByRole("heading", { name: ASK })).toBeVisible();
    const office = page.getByTestId("needs-you");
    const room = page.getByRole("region", { name: "Meeting room" });
    await expect(room.locator(".hq-body", { hasText: "Fixed now. Nothing for you." })).toBeVisible();
    // the room sits beside what needs him, in view with it
    const o = (await office.boundingBox())!;
    const r = (await room.boundingBox())!;
    expect(r.x).toBeGreaterThan(o.x + o.width);
    expect(r.y).toBeLessThan(800);
    expect(await noSideScroll(page)).toBe(true);
    await bigTargets(page);
    await page.waitForTimeout(800);
    expect(await spoken(page)).toEqual([]);

    await page.getByRole("radio", { name: "Voice" }).click();
    await page.reload();
    await expect(page.getByRole("radio", { name: "Voice" })).toHaveAttribute("aria-checked", "true");
    expect(await spoken(page)).toEqual([]);
    await page.locator(".hq-voice").first().getByRole("button", { name: "Play voice note" }).click();
    expect(await spoken(page)).toHaveLength(1);

    // Team is its own page: every desk, full width, no room and no Talk bar.
    await page.getByRole("navigation", { name: "Headquarters pages" }).getByRole("link", { name: "Team" }).click();
    await page.waitForURL(/\/hq\/team$/);
    await expect(page.getByTestId("office").getByTestId("desk-coo")).toBeVisible();
    await expect(page.getByRole("region", { name: "Meeting room" })).toHaveCount(0);
    expect(await noSideScroll(page)).toBe(true);
  });
}

test("a laptop: Reply, click Talk, Done talking, Send; and a desk opens as a card", async ({ page }) => {
  test.setTimeout(90_000);
  await stubSpeech(page);
  await stubDictation(page, "Shouldn't take long, thanks.");
  await signInOwner(page);
  await seedRoom();
  await page.goto("/hq");
  await page.waitForTimeout(500);
  expect(await recStarts(page)).toBe(0);
  await page.locator(".hq-bubble", { hasText: "A new check catches it first." }).getByRole("button", { name: "Reply to CTO" }).click();
  await expect(page.getByTestId("replying")).toContainText("Replying to CTO");
  await expect(page.getByTestId("to-row").getByRole("button", { name: "CTO" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Talk" }).click();
  await expect(page.getByRole("button", { name: "Done talking" })).toBeVisible();
  await expect(page.getByLabel("Your message to the room")).toHaveValue("Shouldn't take long, thanks.");
  await page.getByRole("button", { name: "Done talking" }).click();
  // Nothing sends on its own when he stops talking.
  await page.waitForTimeout(500);
  expect(page.url()).not.toContain("done=");
  await page.getByRole("button", { name: "Send" }).click();
  await page.waitForURL(/\/hq\?done=/);
  const mine = page.getByTestId("room-mine").last();
  await expect(mine).toContainText("Shouldn't take long, thanks.");
  await expect(mine).toContainText("A new check catches it first.");
  const saved = await pool.query("select p.from_role, m.recipients from hq_room_messages m join hq_room_messages p on p.id = m.reply_to where m.body = $1", [
    "Shouldn't take long, thanks.",
  ]);
  expect(saved.rows).toEqual([{ from_role: "developer", recipients: ["developer"] }]);

  await page.goto("/hq/team");
  await page.getByTestId("desk-cmo").click();
  await page.waitForURL(/\/hq\/team\?desk=cmo$/);
  const sheet = page.getByTestId("person-sheet");
  await expect(sheet.getByRole("heading", { name: "CMO", exact: true })).toBeVisible();
  const box = (await sheet.boundingBox())!;
  expect(box.width).toBeLessThan(700);
  expect(box.x).toBeGreaterThan(200);
  expect(await noSideScroll(page)).toBe(true);
  await page.keyboard.press("Escape");
  await page.waitForURL(/\/hq\/team$/);
  expect(await spoken(page)).toEqual([]);
});
