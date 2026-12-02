import { expect, test, type Page } from "@playwright/test";
import { deflateSync } from "node:zlib";
import { queryAsUser, signUp } from "./helpers";

/**
 * The skyling sees your screen, on a phone (owner's yes, 2026-12-02): a phone can't share its screen, so the same moment runs on a
 * screenshot they attach: attach, circle with a finger, the same card. Nothing is cut off or covered, in light, in dark and at Extra large text.
 */
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b: Buffer) => {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer) => {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
};
/** A made-up schedule screenshot: white, with dark bars where the rows would be (a plain greyscale PNG written by hand). */
function screenshot(w = 780, h = 1688): Buffer {
  const rows = Buffer.alloc((w + 1) * h, 255);
  for (let y = 0; y < h; y++) {
    rows[y * (w + 1)] = 0;
    if (y % 220 > 80 && y % 220 < 130 && y > 200) rows.fill(40, y * (w + 1) + 61, y * (w + 1) + w - 59);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8; // bit depth
  head[9] = 0; // greyscale
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function fingerLoop(page: Page, over: ReturnType<Page["locator"]>) {
  const box = (await over.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + Math.min(box.height / 2, 220);
  const r = Math.min(box.width * 0.35, 120);
  await page.mouse.move(cx + r, cy);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    await page.mouse.move(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  await page.mouse.up();
}

for (const mode of [
  { name: "light", scheme: "light" as const, text: "" },
  { name: "dark with Extra large text", scheme: "dark" as const, text: "xlarge" },
]) {
  test(`phone, ${mode.name}: attach a screenshot, circle it with a finger, the card fits, put them on my sky`, async ({ page, context, baseURL }) => {
    await page.emulateMedia({ colorScheme: mode.scheme });
    // a phone's browser cannot share its screen (Chrome's phone emulation can, a real iPhone or Android phone can't)
    await page.addInitScript(() => Object.defineProperty(navigator.mediaDevices, "getDisplayMedia", { value: undefined, configurable: true }));
    if (mode.text) await context.addCookies([{ name: "lf_text", value: mode.text, url: baseURL! }]);
    const email = await signUp(page, "Jordan Lee");
    await page.goto("/jarvis");
    await page.getByTestId("screen-look-open").click();
    const sheet = page.getByTestId("screen-look");
    // a phone has no screen to share: only the attach way is offered
    await expect(page.getByTestId("screen-choose")).toHaveCount(0);
    await expect(sheet).toContainText("Attach a screenshot or a photo");
    await page.getByTestId("screen-file").setInputFiles({ name: "schedule.png", mimeType: "image/png", buffer: screenshot() });
    const picture = page.getByTestId("screen-picture");
    await expect(picture).toBeVisible();
    await page.getByTestId("screen-circle").click();
    await fingerLoop(page, picture);

    const card = page.getByTestId("pin-card");
    await expect(card).toBeVisible();
    await expect(page.getByTestId("pin-headline")).toContainText("Put them on your sky?");
    // nothing is cut off: the card, its buttons and every row are inside the screen, and the page does not scroll sideways
    const vw = page.viewportSize()!.width;
    const box = (await card.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vw + 0.5);
    for (const id of ["pin-save", "pin-not-now"]) {
      const b = await page.getByTestId(id).boundingBox();
      expect(b, id).toBeTruthy();
      expect(b!.x + b!.width, id).toBeLessThanOrEqual(vw + 0.5);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    // a row can be fixed: its fields open and still fit
    await page.getByRole("button", { name: /^Fix / }).first().click();
    const fix = page.getByTestId("pin-fix");
    await expect(fix).toBeVisible();
    const fb = (await fix.boundingBox())!;
    expect(fb.x + fb.width).toBeLessThanOrEqual(vw + 0.5);

    await page.getByTestId("pin-save").scrollIntoViewIfNeeded();
    await page.getByTestId("pin-save").click();
    await expect(page.getByTestId("pin-done")).toContainText("Added");
    expect((await queryAsUser(email, "select 1 from work_shifts")).length).toBeGreaterThan(0);
    await page.getByTestId("pin-undo").click();
    await expect(page.getByTestId("pin-done")).toContainText("Took that back.");
    expect(await queryAsUser(email, "select 1 from work_shifts")).toHaveLength(0);
  });
}
