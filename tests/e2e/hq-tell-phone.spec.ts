import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";
import { signInOwner } from "./hq-room-helpers";
import { clearHq, emptyPoint, hold, missions, pickScreenshot, roomNotes, SHEET } from "./hq-tell-helpers";

// HQ Track 1 step 7 on a phone (a short window, 390 x 664): the owner's long-press on empty space opens Tell the team
// from below; the timeline's drag, the side edges (the back gesture) and a moving finger never open it.
test.use({ viewport: { width: 390, height: 664 } });

test("on a phone, nobody but the owner gets it", async ({ page }) => {
  await signUp(page);
  await page.goto("/?hq=1");
  await expect(page.getByTestId("day-clock")).toBeVisible();
  await expect(page.locator('dialog[aria-label="Tell the team"]')).toHaveCount(0);
  await expect(page.getByRole("button", SHEET)).toHaveCount(0);
  await hold(page, await emptyPoint(page), 1100);
  await expect(page.getByRole("dialog", SHEET)).toHaveCount(0);
});

test("on a phone, the owner holds empty space, says it, adds a screenshot and sends it", async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ colorScheme: "dark" });
  await signInOwner(page);
  await clearHq();
  await page.goto("/");
  const clock = page.getByTestId("day-clock");
  await expect(clock).toHaveAttribute("data-ready", "true");
  const sheet = page.getByRole("dialog", SHEET);

  // the timeline keeps its drag
  const face = page.getByRole("button", { name: /^Today\. Now / });
  const box = (await face.boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(box.x + 260, box.y + 120, { steps: 10 });
  await page.waitForTimeout(900);
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Back to now" })).toBeVisible();
  await expect(sheet).toHaveCount(0);
  await page.getByRole("button", { name: "Back to now" }).click();

  // the screen's side edge is the back gesture's
  const at = await emptyPoint(page);
  await hold(page, { x: 8, y: at.y }, 1100);
  await expect(sheet).toHaveCount(0);
  await hold(page, at, 1100, 30);
  await expect(sheet).toHaveCount(0);

  await hold(page, at, 1100);
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("tell-goes-along")).toHaveText("Goes along: /, your screen 390 x 664, dark theme.");
  await sheet.getByRole("textbox").fill("The note cuts off on a small phone.");
  await pickScreenshot(page);
  // the send button is on screen in the short window
  const send = sheet.getByRole("button", { name: "Send to the team" });
  await expect(send).toBeInViewport();
  await send.click();
  await expect(page.getByText("Sent to the COO, who passes it on.")).toBeVisible();

  const [m] = await missions();
  expect(m.role).toBe("assistant");
  expect(m.detail).toContain("Screen: 390 x 664");
  expect(m.detail).toContain("Theme: dark");
  expect(m.links).toHaveLength(2);
  const [n] = await roomNotes();
  expect(n.body).toBe("You sent a change for Today from the app. The COO will pass it on. Nothing else for you.");
});
