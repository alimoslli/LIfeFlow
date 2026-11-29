import { expect, test } from "@playwright/test";
import { pool, signUp } from "./helpers";
import { ASK, bigTargets, CATCH_UP, noOverlap, noSideScroll, seedRoom, signInOwner, spoken, stubSpeech } from "./hq-room-helpers";

// Headquarters on his phone (Track 1 step 2; v6 phone-home and phone-meeting-room), at a phone browser's short window.
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

for (const scheme of ["light", "dark"] as const) {
  test(`HQ Home on a phone (${scheme}): what needs him, the catch-up on a tap only, and his answer recorded`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme });
    await stubSpeech(page);
    await signInOwner(page);
    const { cardId } = await seedRoom();
    await page.goto("/hq");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 thing needs you");
    await expect(page.getByText(CATCH_UP)).toBeVisible();
    // the same length everywhere, from the words (12 words at 2.5 a second)
    await expect(page.getByText("COO · 0:05")).toBeVisible();
    const card = page.getByTestId("needs-you");
    await expect(card.getByRole("heading", { name: ASK })).toBeVisible();
    for (const answer of ["Go for it", "Not yet", "Change something"]) await expect(card.getByRole("button", { name: answer })).toBeVisible();
    // the dock and the Talk button
    for (const place of ["Home", "Room", "Team", "Work", "More"])
      await expect(page.getByRole("navigation", { name: "Headquarters" }).getByRole("link", { name: new RegExp(place) })).toBeVisible();
    await expect(page.getByRole("button", { name: "Talk" })).toBeVisible();
    expect(await noSideScroll(page)).toBe(true);
    await bigTargets(page);
    await noOverlap(page, ".hq-talkbar, .hq-dock");

    // Nothing plays on its own.
    await page.waitForTimeout(800);
    expect(await spoken(page)).toEqual([]);
    await page.getByRole("button", { name: "Play the catch-up" }).click();
    expect(await spoken(page)).toEqual([CATCH_UP]);

    // "Change something" asks what, then the answer is recorded through the decision card.
    await card.getByRole("button", { name: "Change something" }).click();
    await expect(card.getByLabel("What should change?")).toBeVisible();
    await card.getByRole("button", { name: "Never mind" }).click();
    await card.getByRole("button", { name: "Go for it" }).click();
    await page.waitForURL(/\/hq\?done=/);
    await expect(page.getByRole("status")).toHaveText("You said: Go for it.");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("All clear");
    const r = await pool.query("select status from hq_approvals where id = $1", [cardId]);
    expect(r.rows[0].status).toBe("approved");
    // the page that comes back plays nothing new
    await page.waitForTimeout(500);
    expect(await spoken(page)).toEqual([CATCH_UP]);
  });
}

test("HQ room on a phone: titles, his words on the right, Text and Voice, nothing plays without a tap", async ({ page }) => {
  test.setTimeout(120_000);
  await stubSpeech(page);
  await signInOwner(page);
  await seedRoom();
  await page.goto("/hq");
  await expect(page.getByRole("link", { name: /Room/ }).getByLabel(/new/)).toBeVisible();
  await page.getByRole("link", { name: /Room/ }).click();
  await page.waitForURL("**/hq/room");
  await expect(page.getByRole("heading", { name: "Meeting room" })).toBeVisible();
  const feed = page.getByRole("list", { name: "Meeting room" });
  await expect(feed.getByText("CTO", { exact: true }).first()).toBeVisible();
  await expect(feed.getByText("CMO", { exact: true }).last()).toBeVisible();
  await expect(feed.locator(".hq-body", { hasText: "Fixed now. Nothing for you." })).toBeVisible();
  // the card the CMO asked, and the held message never shows
  await expect(page.getByTestId("room-card")).toContainText(ASK);
  await expect(page.getByText(/suites green/)).toHaveCount(0);
  // his reply is on the right, quoting what it answers, with no speaker
  const mine = page.getByTestId("room-mine");
  await expect(mine).toContainText("Thanks. Will it happen again?");
  await expect(mine).toContainText("Fixed now. Nothing for you.");
  await expect(mine.getByRole("button")).toHaveCount(0);
  const box = (await mine.locator(".hq-bubble").boundingBox())!;
  expect(box.x + box.width).toBeGreaterThan(390 - 24);
  expect(box.width).toBeLessThan(390 * 0.8);
  // no dock in the room: the back button goes Home
  await expect(page.getByRole("link", { name: "Back to Home" })).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
  await bigTargets(page);
  await noOverlap(page, ".hq-bubble, .hq-talkbar");

  // Text is the default; nothing has played.
  await expect(page.getByRole("radio", { name: "Text" })).toHaveAttribute("aria-checked", "true");
  await page.waitForTimeout(800);
  expect(await spoken(page)).toEqual([]);
  await page.locator(".hq-bubble", { hasText: "Fixed now. Nothing for you." }).getByRole("button", { name: "Listen" }).click();
  expect(await spoken(page)).toEqual(["Fixed now. Nothing for you."]);

  // Voice: voice notes with a play button, a waveform and a length; "Read it" opens the words.
  await page.getByRole("radio", { name: "Voice" }).click();
  const note = page
    .locator(".hq-voice")
    .filter({ has: page.locator(".hq-len", { hasText: "0:02" }) })
    .first();
  await expect(page.locator(".hq-voice").first()).toBeVisible();
  await expect(note).toBeVisible();
  await expect(page.locator(".hq-voice .hq-wave").first()).toBeVisible();
  // The switch survives a reload, and the reload plays nothing.
  await page.reload();
  await expect(page.getByRole("radio", { name: "Voice" })).toHaveAttribute("aria-checked", "true");
  await page.waitForTimeout(800);
  expect(await spoken(page)).toEqual([]);
  const first = page.locator(".hq-voice").first();
  await expect(first.locator(".hq-body")).toHaveCount(0);
  await first.getByRole("button", { name: "Read it" }).click();
  await expect(first.locator(".hq-body")).toHaveText("My fault, the app's chat broke for 10 minutes.");
  await first.getByRole("button", { name: "Play voice note" }).click();
  expect(await spoken(page)).toEqual(["My fault, the app's chat broke for 10 minutes."]);
  await bigTargets(page);

  // He types to the room; his words land on the right.
  await page.getByRole("button", { name: "Type" }).click();
  await page.getByLabel("Your message to the room").fill("Nice work, all.");
  await page.getByRole("button", { name: "Send" }).click();
  await page.waitForURL(/\/hq\/room\?done=/);
  await expect(page.getByTestId("room-mine").last()).toContainText("Nice work, all.");
  const saved = await pool.query("select from_role, chat from hq_room_messages where body = 'Nice work, all.'");
  expect(saved.rows).toEqual([{ from_role: "owner", chat: "room" }]);
});

test("HQ is the owner's only: everyone else, signed in or out, gets a 404", async ({ page, request }) => {
  for (const path of ["/hq", "/hq/room", "/hq/more"]) expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
  await signUp(page, "Regular Rhea");
  for (const path of ["/hq", "/hq/room", "/hq/more"]) expect((await page.goto(path))?.status(), path).toBe(404);
});

test("HQ installs as its own app", async ({ page, request }) => {
  await signInOwner(page);
  await page.goto("/hq");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/hq/manifest.webmanifest");
  const res = await request.get("/hq/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const m = await res.json();
  expect(m).toMatchObject({ name: "LifeFlow HQ", short_name: "HQ", start_url: "/hq", scope: "/hq", display: "standalone" });
  for (const icon of m.icons) expect((await request.get(icon.src)).headers()["content-type"]).toContain("image/png");
});
