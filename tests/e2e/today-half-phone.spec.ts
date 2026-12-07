import { expect, test, type Page } from "@playwright/test";
import { signUp } from "./helpers";

// Owner's yes on pictures 9a to 9d (2026-12-06): on a phone the sky is about half the screen and runs behind the status area, the
// wheel is wider, the water holds what is on now, the skyling's note sits at the bar, and the bar and the tabs are one base.
// The status area and the home bar are drawn with the safe-area insets, as shell-app-phone.spec.ts does.
const insets = (top: number, bottom: number) => `:root{--lf-inset-top:${top}px !important;--lf-inset-bottom:${bottom}px !important}`;
const SIZES = [
  { name: "iPhone SE", width: 375, height: 667, top: 20, bottom: 0 },
  { name: "iPhone 13", width: 390, height: 844, top: 47, bottom: 34 },
  { name: "iPhone Pro Max", width: 430, height: 932, top: 59, bottom: 34 },
];

const rect = (page: Page, sel: string) =>
  page.evaluate((q) => {
    const e = [...document.querySelectorAll(q)].find((x) => x.getBoundingClientRect().height > 0);
    if (!e) return null;
    const b = e.getBoundingClientRect();
    return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, height: b.height, width: b.width };
  }, sel);

for (const ph of SIZES)
  for (const xl of [false, true])
    test(`Today on ${ph.name}${xl ? " at Extra large text" : ""}: half sky behind the status area, wide wheel, note at the bar, one base, no scrolling`, async ({
      browser,
    }) => {
      const ctx = await browser.newContext({ viewport: { width: ph.width, height: ph.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      if (xl) await ctx.addCookies([{ name: "lf_text", value: "xlarge", url: `http://localhost:${process.env.E2E_PORT ?? 3100}` }]);
      const page = await ctx.newPage();
      await signUp(page, "Tia Today");
      await page.goto("/");
      await page.addStyleTag({ content: insets(ph.top, ph.bottom) });
      const clock = page.getByTestId("day-clock");
      await expect(clock).toHaveAttribute("data-ready", "true");
      await expect(page.locator('[data-testid="assistant-line"]:visible')).toBeVisible();
      await page.waitForTimeout(800);
      const sky = (await rect(page, "[data-dc=skybg]"))!;
      const title = (await rect(page, ".dc-todaybtn"))!;
      const note = (await rect(page, "[data-today-note]"))!;
      const form = (await rect(page, ".dc-dock form"))!;
      const tabs = (await rect(page, ".lf-tabbar"))!;
      const m = await page.evaluate(() => ({
        doc: document.documentElement.scrollHeight,
        inner: innerHeight,
        R: Number(document.querySelector(".dc")!.getAttribute("data-wheel-r")),
      }));
      // the sky runs up behind the status area, and "Today" sits below it
      expect(sky.top).toBeLessThanOrEqual(0);
      expect(title.top).toBeGreaterThanOrEqual(ph.top);
      // the horizon (the water is 170 px deep) is about half the screen
      const horizon = sky.bottom - 170;
      expect(horizon / ph.height, `${ph.name}: horizon at ${Math.round(horizon)} of ${ph.height}`).toBeGreaterThan(xl && ph.height < 700 ? 0.2 : 0.34);
      expect(horizon / ph.height).toBeLessThan(0.53);
      // a wider wheel: 28 px of sky each side on a 390 phone (it was 298 across), the height decides on the shortest
      if (ph.height >= 800) expect(m.R * 2).toBeGreaterThanOrEqual(ph.width - 60);
      // no blank band: the note is at the bar, the bar and the tabs are one base (touching, not overlapping), nothing scrolls
      expect(note.bottom).toBeLessThanOrEqual(form.top + 1);
      expect(form.top - note.bottom, "the note sits at the bar").toBeLessThanOrEqual(xl ? 40 : 32);
      expect(sky.bottom).toBeLessThanOrEqual(note.top + 1);
      expect(tabs.top - form.bottom, "bar and tabs are one base").toBeGreaterThanOrEqual(0);
      // (the tab bar's own spacing grows a little with the text size)
      expect(tabs.top - form.bottom).toBeLessThanOrEqual(xl ? 24 : 16);
      expect(m.doc).toBeLessThanOrEqual(m.inner + 1);
      await ctx.close();
    });

// Setup has no top bar, so the sky's title and the day strip must clear the status area by themselves (audit, 2026-12-07), and at
// Extra large text the first button's words and the birthday's three picks fit.
for (const xl of [false, true])
  test(`setup on Today at 390 x 844 with safe areas${xl ? " at Extra large text" : ""}: the title clears the status area, the words fit`, async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    if (xl) await ctx.addCookies([{ name: "lf_text", value: "xlarge", url: `http://localhost:${process.env.E2E_PORT ?? 3100}` }]);
    const page = await ctx.newPage();
    await signUp(page, "Maya Chen", { onboarding: "stay", ai: false });
    await page.goto("/");
    await page.addStyleTag({ content: insets(47, 34) });
    const clock = page.getByTestId("day-clock");
    await expect(clock).toHaveAttribute("data-ready", "true");
    await page.waitForTimeout(800);
    expect((await rect(page, ".dc-todaybtn"))!.top).toBeGreaterThanOrEqual(47);
    const meet = page.getByTestId("setup-note").getByRole("button", { name: "Meet the skylings" });
    await expect(meet).toBeVisible();
    // the label is whole: its box is no narrower than its words
    expect(await meet.evaluate((b) => [...b.querySelectorAll("span")].every((s) => s.scrollWidth <= s.clientWidth + 1))).toBe(true);
    await page.getByTestId("setup-note").getByRole("button", { name: "Pick later" }).click();
    await page.getByTestId("setup-note").getByRole("button", { name: "About you" }).click();
    const sheet = page.getByRole("dialog", { name: "About you" });
    await expect(sheet).toBeVisible();
    for (const label of ["Birthday month", "Birthday day", "Birthday year"]) {
      const select = sheet.getByLabel(label);
      // the widest thing a pick says (September, 31, 2000) with its arrow and padding: no pick is cut to a stub
      const w = (await select.boundingBox())!.width;
      expect(w, `${label} is ${w}px wide`).toBeGreaterThanOrEqual(xl ? (label.endsWith("month") ? 300 : 140) : label.endsWith("month") ? 120 : 90);
    }
    await ctx.close();
  });
