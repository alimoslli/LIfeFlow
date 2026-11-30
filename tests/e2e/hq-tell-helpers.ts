import { expect, type Page } from "@playwright/test";
import { pool } from "./helpers";

/** HQ Track 1 step 7: "Tell the team" from the real app. Shared by the laptop and phone specs. */

/** A real 1 x 1 png. */
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHzO3cQAAAABJRU5ErkJggg==";

export const SHEET = { name: "Tell the team" };

/** A point on empty space (nothing to tap, select or drag), the way the app's own rule reads it. */
export async function emptyPoint(page: Page): Promise<{ x: number; y: number }> {
  const p = await page.evaluate(() => {
    const NOT =
      "a,button,input,textarea,select,option,label,summary,details,img,picture,video,audio,svg,canvas,iframe,dialog,[contenteditable],[draggable='true'],[tabindex]:not([tabindex='-1']),[role=button],[role=link],[role=slider],[role=tab],[role=menuitem],[role=checkbox],[role=switch],[role=option],[role=textbox],[role=dialog],.dc,[data-dc],[data-no-hold]";
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let y = h - 140; y > 60; y -= 12)
      for (let x = 40; x < w - 40; x += 12) {
        const el = document.elementFromPoint(x, y);
        if (!el || el.closest(NOT)) continue;
        if (Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent?.trim())) continue;
        return { x, y };
      }
    return null;
  });
  if (!p) throw new Error("no empty space on this page");
  return p;
}

/** Presses and holds for `ms` without moving (a mouse press; the app reads pointer events either way). */
export async function hold(page: Page, at: { x: number; y: number }, ms = 1000, moveBy = 0) {
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  if (moveBy) await page.mouse.move(at.x + moveBy, at.y, { steps: 4 });
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

export async function clearHq() {
  await pool.query("truncate hq_room_messages, hq_activity, hq_missions, hq_files cascade");
}

export async function missions() {
  return (
    await pool.query<{ role: string; title: string; detail: string; links: { url: string }[] }>(
      "select role, title, detail, links from hq_missions order by created_at",
    )
  ).rows;
}

export async function roomNotes() {
  return (
    await pool.query<{ from_role: string; body: string; mission_id: string | null }>(
      "select from_role, body, mission_id from hq_room_messages where chat = 'room'",
    )
  ).rows;
}

/** His screenshot, picked from the device (a real png). */
export async function pickScreenshot(page: Page) {
  const sheet = page.getByRole("dialog", SHEET);
  await sheet.getByLabel("Add a screenshot").setInputFiles({ name: "screen.png", mimeType: "image/png", buffer: Buffer.from(PNG_B64, "base64") });
  await expect(sheet.getByRole("button", { name: "Remove it" })).toBeVisible();
}
