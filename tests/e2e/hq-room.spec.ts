import { expect, test } from "@playwright/test";
import { ASK, bigTargets, CATCH_UP, noSideScroll, seedRoom, signInOwner, spoken, stubSpeech } from "./hq-room-helpers";

// Headquarters on a laptop (Track 1 step 2; v6 laptop-home): the rail, Home with the room beside it.
test.use({ viewport: { width: 1280, height: 800 } });

for (const scheme of ["light", "dark"] as const) {
  test(`HQ on a laptop (${scheme}): the rail, what needs him, and the room beside it`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme });
    await stubSpeech(page);
    await signInOwner(page);
    await seedRoom();
    await page.goto("/hq");
    const rail = page.getByRole("navigation", { name: "Headquarters" });
    await expect(rail.getByRole("link", { name: "Headquarters home" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("1 thing needs you");
    await expect(page.getByText(CATCH_UP)).toBeVisible();
    await expect(page.getByTestId("needs-you").getByRole("heading", { name: ASK })).toBeVisible();
    const room = page.getByRole("complementary", { name: "Lately in the room" });
    await expect(room.locator(".hq-body", { hasText: "Fixed now. Nothing for you." })).toBeVisible();
    // the room sits beside Home, not under it
    const main = (await page.getByTestId("needs-you").boundingBox())!;
    const side = (await room.boundingBox())!;
    expect(side.x).toBeGreaterThan(main.x + main.width);
    expect(await noSideScroll(page)).toBe(true);
    await bigTargets(page);
    await page.waitForTimeout(800);
    expect(await spoken(page)).toEqual([]);

    await rail.getByRole("link", { name: /Room/ }).click();
    await page.waitForURL("**/hq/room");
    await expect(page.getByRole("heading", { name: "Meeting room" })).toBeVisible();
    await expect(rail).toBeVisible();
    await page.getByRole("radio", { name: "Voice" }).click();
    await page.reload();
    await expect(page.getByRole("radio", { name: "Voice" })).toHaveAttribute("aria-checked", "true");
    expect(await spoken(page)).toEqual([]);
    await page.locator(".hq-voice").first().getByRole("button", { name: "Play voice note" }).click();
    expect(await spoken(page)).toHaveLength(1);
    expect(await noSideScroll(page)).toBe(true);
  });
}
