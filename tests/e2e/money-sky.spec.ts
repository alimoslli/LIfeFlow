import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";
import { overlaps, seed } from "./money-sky-helpers";

/**
 * Money and Transactions in the "no boxes" look (owner's yes, 2026-12-06): nothing lies over anything. Every piece of text and
 * every picture on the page is measured, and no two may overlap. A month where pay landed and one where nothing did, and Extra
 * large text; sizes are the phone's short window here and a laptop in money-sky.spec.ts.
 */
for (const size of [{ name: "laptop 1440", width: 1440, height: 900 }]) {
  test(`Money and Transactions: no text or picture overlaps another (${size.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: size.width, height: size.height });
    const email = await signUp(page, "Maya Torres");
    await seed(email);
    for (const text of ["normal", "xlarge"]) {
      await page.context().addCookies([{ name: "lf_text", value: text, url: page.url() }]);
      for (const path of ["/money", "/finances/transactions", "/finances/transactions?period=last_month"]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        if (path === "/money") await page.getByTestId("money-month").locator("summary").click();
        const r = await overlaps(page);
        expect(r.count, `${path} measured something`).toBeGreaterThan(10);
        expect(r.out, `${path} at ${text} text`).toEqual([]);
        expect(r.wide, `${path} sideways scroll`).toBeLessThanOrEqual(0);
      }
    }
  });
}
