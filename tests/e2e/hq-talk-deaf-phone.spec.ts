import { expect, test } from "@playwright/test";
import { seedRoom, signInOwner } from "./hq-room-helpers";

// Talk never fails in silence (owner, 2026-11-30: "i also tried talking and nothing happened"). Where the phone refuses
// dictation (often the home-screen app), HQ says so in plain words and hands him the keyboard.
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

test("a phone that won't listen says so and opens the box", async ({ page }) => {
  await page.addInitScript(() => {
    class Rec {
      onend: (() => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      start() {
        setTimeout(() => this.onerror?.({ error: "service-not-allowed" }), 30);
      }
      stop() {}
    }
    const w = window as unknown as { SpeechRecognition: unknown; webkitSpeechRecognition: unknown };
    w.SpeechRecognition = Rec;
    w.webkitSpeechRecognition = Rec;
  });
  await seedRoom();
  await signInOwner(page);
  await page.goto("/hq");
  await page.locator(".hq-talk").tap();
  await expect(page.getByTestId("talk-deaf")).toHaveText("Your phone won't let me listen here. Tap the box, then the microphone on your keyboard.");
  await expect(page.locator(".hq-talkbar textarea")).toBeVisible();
  await expect(page.locator(".hq-talk")).not.toHaveText("Done talking");
});
