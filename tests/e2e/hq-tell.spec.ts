import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";
import { signInOwner } from "./hq-room-helpers";
import { clearHq, emptyPoint, hold, missions, pickScreenshot, roomNotes, SHEET } from "./hq-tell-helpers";

// HQ Track 1 step 7 on a laptop: the owner long-presses empty space (or uses the ?hq=1 button) to tell the team what to
// change; it lands as a mission for the right head with a note in the room. Nobody else ever gets it.
test.use({ viewport: { width: 1280, height: 800 } });

test("a person who isn't the owner never gets Tell the team", async ({ page }) => {
  await signUp(page);
  await page.goto("/money?hq=1");
  await expect(page.getByRole("button", SHEET)).toHaveCount(0);
  await page.goto("/?hq=1");
  await expect(page.getByTestId("day-clock")).toBeVisible();
  // not even a closed sheet is in the page
  await expect(page.locator('dialog[aria-label="Tell the team"]')).toHaveCount(0);
  await hold(page, await emptyPoint(page), 1100);
  await expect(page.getByRole("dialog", SHEET)).toHaveCount(0);
});

test("the owner tells the CTO from Headquarters' admin with the button, and the CFO's note waits with the COO", async ({ page }) => {
  test.setTimeout(120_000);
  await signInOwner(page);
  await clearHq();
  await page.goto("/settings?hq=1");
  const open = page.getByRole("button", SHEET);
  await expect(open).toBeVisible();
  await open.click();
  const sheet = page.getByRole("dialog", SHEET);
  await expect(sheet.getByTestId("tell-goes-along")).toHaveText("Goes along: /settings, your screen 1280 x 800, light theme.");
  // nothing is sent without words
  await sheet.getByRole("button", { name: "Send to the team" }).click();
  await expect(sheet.getByRole("alert")).toHaveText("Say what should change first.");
  await sheet.getByRole("textbox").fill("The doors are too far apart on a laptop.");
  await pickScreenshot(page);
  await sheet.getByRole("button", { name: "Send to the team" }).click();
  await expect(page.getByText("Sent to the COO, who passes it on.")).toBeVisible();
  await expect(page.getByRole("dialog", SHEET)).toHaveCount(0);

  const [m] = await missions();
  expect(m.role).toBe("assistant");
  expect(m.title).toBe("The doors are too far apart on a laptop.");
  expect(m.detail).toContain("Page: /settings\n");
  expect(m.detail).toContain("Screen: 1280 x 800");
  expect(m.links.map((l) => l.url)).toEqual(["/settings", expect.stringMatching(/^\/admin\/hq\/files\/[0-9a-f-]{36}$/)]);
  // the button stays for the visit (the address no longer has ?hq=1)
  await page.goto("/money");
  await expect(open).toBeVisible();
  await open.click();
  await sheet.getByRole("textbox").fill("Make Available now bigger.");
  await sheet.getByRole("button", { name: "Send to the team" }).click();
  await expect(page.getByText("Sent to the COO, for the CFO.")).toBeVisible();
  const notes = await roomNotes();
  expect(notes).toHaveLength(2);
  expect(notes.every((n) => n.from_role === "system" && n.mission_id)).toBe(true);
  expect(notes.map((n) => n.body)).toContain("You sent a change for Money from the app. It's for the CFO, so the COO passes it on. Nothing else for you.");

  // it shows in the meeting room
  await page.goto("/hq");
  await expect(page.getByText("You sent a change for Money from the app.", { exact: false }).first()).toBeVisible();
});

test("the owner's long-press opens it on empty space, never on the timeline, a link or after a move", async ({ page }) => {
  test.setTimeout(120_000);
  await signInOwner(page);
  await clearHq();
  await page.goto("/");
  const clock = page.getByTestId("day-clock");
  await expect(clock).toHaveAttribute("data-ready", "true");
  const sheet = page.getByRole("dialog", SHEET);
  // a hold on the sky, and the drag that turns the wheel, stay the timeline's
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
  await hold(page, { x: box.x + 60, y: box.y + 120 }, 1100);
  await expect(sheet).toHaveCount(0);
  await page.goto("/");
  await expect(clock).toHaveAttribute("data-ready", "true");

  // a move of more than 10 px cancels it, and a short press does nothing
  const at = await emptyPoint(page);
  await hold(page, at, 1100, 30);
  await expect(sheet).toHaveCount(0);
  await hold(page, at, 300);
  await expect(sheet).toHaveCount(0);
  // a held link is still a link (no sheet)
  await page.goto("/settings");
  const link = page.locator("main a[href]").filter({ visible: true }).first();
  const lb = (await link.boundingBox())!;
  await hold(page, { x: lb.x + lb.width / 2, y: lb.y + lb.height / 2 }, 1100);
  await expect(sheet).toHaveCount(0);

  await page.goto("/");
  await expect(clock).toHaveAttribute("data-ready", "true");
  await hold(page, await emptyPoint(page), 1100);
  await expect(sheet).toBeVisible();
  await expect(sheet.getByTestId("tell-goes-along")).toHaveText("Goes along: /, your screen 1280 x 800, light theme.");
  await sheet.getByRole("textbox").fill("The note is too long.");
  await sheet.getByRole("button", { name: "Send to the team" }).click();
  await expect(page.getByText("Sent to the COO, who passes it on.")).toBeVisible();
  expect((await missions()).map((m) => m.role)).toEqual(["assistant"]);
});
