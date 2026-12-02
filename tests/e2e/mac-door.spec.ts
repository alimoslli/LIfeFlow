import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

/**
 * The "On your Mac" door in Settings (owner, 2026-12-02): a door among the others, with a page that sends lifeflow://show links
 * to LifeFlow for Mac and says how to get the app. The page can't see the app, so every switch is two plain actions.
 */
test("Settings has an On your Mac door; its page holds the download and exact show links, no lit switches", async ({ page }) => {
  await signUp(page);
  await page.goto("/settings");
  const door = page.getByRole("link", { name: /On your Mac/ });
  await expect(door).toBeVisible();
  await expect(door).toContainText("Your skyling and day box on your desktop");
  await door.click();
  await page.waitForURL(/\/settings\/mac$/);
  await expect(page.getByRole("heading", { name: "On your Mac", level: 1 })).toBeVisible();
  await expect(page.getByTestId("mac-skyling-on")).toHaveAttribute("href", "lifeflow://show?skyling=1");
  await expect(page.getByTestId("mac-skyling-off")).toHaveAttribute("href", "lifeflow://show?skyling=0");
  await expect(page.getByTestId("mac-box-on")).toHaveAttribute("href", "lifeflow://show?box=1");
  await expect(page.getByTestId("mac-box-off")).toHaveAttribute("href", "lifeflow://show?box=0");
  await expect(page.getByTestId("mac-top-on")).toHaveAttribute("href", "lifeflow://show?top=1");
  await expect(page.getByTestId("mac-top-off")).toHaveAttribute("href", "lifeflow://show?top=0");
  // honest: nothing here pretends to know the app's state
  await expect(page.locator(".lf-switch")).toHaveCount(0);
  await expect(page.getByRole("switch")).toHaveCount(0);
  // how to get the app when it isn't installed
  const download = page.getByTestId("mac-download");
  await expect(download).toBeVisible();
  expect(await download.getAttribute("href")).toMatch(/^(\/|https:\/\/)/);
  await expect(page.getByText("Don't have it yet?")).toBeVisible();
  // never the words the product doesn't use
  const text = (await page.locator("main").innerText()).toLowerCase();
  for (const word of ["assistant", "companion", "jarvis"]) expect(text).not.toContain(word);
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/settings-on-your-mac.png`, fullPage: true });
});
