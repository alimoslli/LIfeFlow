import { expect, test } from "@playwright/test";
import { signUp, openQuickAdd, quickAddTodo } from "./helpers";

/**
 * A <dialog> tells the page it closed in a later task. On a busy phone that note can arrive after the person already opened Quick add
 * again, and it must not close the new sheet (it used to: the sheet vanished while they typed the second to-do).
 */
test("quick add stays open when the last sheet's close note arrives late", async ({ page }) => {
  await signUp(page, "Late Close");
  await page.goto("/tasks");
  // Hold every dialog's close note back for 1.5 s, the way a loaded phone does.
  await page.evaluate(() => {
    let late = false;
    document.addEventListener(
      "close",
      (e) => {
        if (late || !(e.target instanceof HTMLDialogElement)) return;
        e.stopImmediatePropagation();
        const dialog = e.target;
        setTimeout(() => {
          late = true;
          dialog.dispatchEvent(new Event("close"));
          late = false;
        }, 1500);
      },
      true,
    );
  });
  await quickAddTodo(page, "First errand");
  await expect(page.getByRole("status").filter({ hasText: 'I put "First errand" on your to-dos.' })).toBeVisible();
  await openQuickAdd(page);
  const sheet = page.getByRole("dialog", { name: "Quick add" });
  const box = sheet.getByLabel("What do you need to do?");
  await box.fill("Second errand");
  await page.waitForTimeout(2200); // past the late close note
  await expect(sheet).toBeVisible();
  await expect(box).toHaveValue("Second errand");
  await sheet.getByRole("button", { name: "Add to-do" }).click();
  await expect(page.getByRole("status").filter({ hasText: 'I put "Second errand" on your to-dos.' })).toBeVisible();
});
