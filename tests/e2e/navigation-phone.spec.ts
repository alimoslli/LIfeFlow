import { expect, test, type Page } from "@playwright/test";
import { pool, queryAsUser, signUp } from "./helpers";

/**
 * One way to move (owner, 2026-12-06): the dock holds the main places and ONE life place (School, Work or none), a place's
 * sections are horizon tabs in the same spot on every page, and one top bar sits the same everywhere. Phone first.
 */
test.use({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });

const dock = (page: Page) => page.getByRole("navigation", { name: "Main" }).last();
const labels = async (page: Page) => [...(await dock(page).getByRole("link").allInnerTexts()), ...(await dock(page).getByRole("button").allInnerTexts())];

test("the dock has three forms: School for classes, Work for a job, four places for neither; never six", async ({ page }) => {
  // neither
  const none = await signUp(page, "Nia None");
  await page.goto("/money");
  expect(await labels(page)).toEqual(["Today", "Ray", "Money", "More"]);

  // a person with a job and no classes
  await queryAsUser(none, "insert into employers (user_id, name) select id, 'Corner Cafe' from users where email = $1", [none]);
  await page.goto("/money");
  expect(await labels(page)).toEqual(["Today", "Ray", "Money", "Work", "More"]);
  // Work is a place now: no way back on its page; School is a door in More
  await page.goto("/work");
  await expect(page.getByRole("button", { name: "Back" })).toHaveCount(0);
  await page.goto("/money");
  await dock(page).getByRole("button", { name: "More" }).click();
  const more = page.getByRole("dialog", { name: "Everything else" });
  await expect(more.locator('a[href="/school"]')).toBeVisible();
  await expect(more.locator('a[href="/work"]')).toHaveCount(0);
  await page.keyboard.press("Escape");

  // classes too: School wins, and Work stays a door in More
  await queryAsUser(none, "insert into courses (user_id, name) select id, 'BIO 110' from users where email = $1", [none]);
  await page.goto("/money");
  expect(await labels(page)).toEqual(["Today", "Ray", "Money", "School", "More"]);
  await dock(page).getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("dialog", { name: "Everything else" }).locator('a[href="/work"]')).toBeVisible();
  await page.keyboard.press("Escape");

  // with no records at all, the saved week decides
  await page.context().clearCookies();
  const stage = await signUp(page, "Sid Stage");
  await pool.query(`update users set preferences = preferences || '{"lifeStage":"working"}'::jsonb where email = $1`, [stage]);
  await page.goto("/money");
  expect(await labels(page)).toEqual(["Today", "Ray", "Money", "Work", "More"]);
});

for (const text of ["normal", "xlarge"]) {
  test(`${text} text: the dock fits with five and with four places, targets 44px, clear of the home bar`, async ({ page, context, baseURL }) => {
    const email = await signUp(page, "Dock Fit");
    await context.addCookies([{ name: "lf_text", value: text, url: baseURL! }]);
    for (const withClass of [true, false]) {
      if (withClass) await queryAsUser(email, "insert into courses (user_id, name) select id, 'BIO 110' from users where email = $1", [email]);
      await page.goto("/money");
      await page.waitForLoadState("networkidle");
      const items = await dock(page)
        .locator("a, button")
        .evaluateAll((els) =>
          els.map((e) => {
            const r = e.getBoundingClientRect();
            const label = e.querySelector("span.truncate") as HTMLElement | null;
            return { x: r.x, w: r.width, h: r.height, cut: !!label && label.scrollWidth > label.clientWidth + 1 };
          }),
        );
      expect(items.length).toBe(withClass ? 5 : 4);
      for (const i of items) {
        expect(i.w).toBeGreaterThanOrEqual(44);
        expect(i.h).toBeGreaterThanOrEqual(44);
        expect(i.cut, "a dock label is cut").toBe(false);
      }
      const bar = await page.locator(".lf-tabbar").boundingBox();
      // the dock clears the bottom edge (the safe-area inset adds to this on a real iPhone)
      expect(bar!.y + bar!.height).toBeLessThanOrEqual(852 - 11);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      await queryAsUser(email, "delete from courses where user_id = (select id from users where email = $1)", [email]);
    }
  });
}

test("the top bar is the same on four pages and the tabs are never cut, at both text sizes", async ({ page, context, baseURL }) => {
  const email = await signUp(page, "Bar Same");
  await queryAsUser(email, "insert into courses (user_id, name) select id, 'BIO 110' from users where email = $1", [email]);
  const probe = () =>
    page.evaluate(() => {
      const box = (sel: string) => {
        const r = document.querySelector(sel)?.getBoundingClientRect();
        return r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null;
      };
      const tabs = document.querySelector<HTMLElement>("[data-place-tabs]");
      const tab = tabs?.getBoundingClientRect();
      const first = tabs?.querySelector("a")?.getBoundingClientRect();
      return {
        bar: box("[data-app-bar]"),
        search: box("[data-app-bar] button[aria-label='Search and ask']"),
        settings: box("[data-app-bar] a[aria-label='Settings']"),
        tabs: tab ? { y: Math.round(tab.y), h: Math.round(tab.height), fh: Math.round(first!.height) } : null,
        sample: document.body.innerText.includes("Sample data"),
      };
    });
  for (const text of ["normal", "xlarge"]) {
    await context.addCookies([{ name: "lf_text", value: text, url: baseURL! }]);
    const seen = [];
    for (const path of ["/jarvis", "/money", "/school", "/finances/bills"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      seen.push({ path, ...(await probe()) });
    }
    const [first, ...rest] = seen;
    for (const p of rest) {
      expect(p.bar, `${p.path} bar`).toEqual(first.bar);
      expect(p.search, `${p.path} search`).toEqual(first.search);
      expect(p.settings, `${p.path} settings`).toEqual(first.settings);
      expect(p.tabs, `${p.path} tabs`).toEqual(first.tabs);
    }
    for (const p of seen) expect(p.sample).toBe(false);
    // every place's tabs: each one is fully in view, or the row scrolls sideways and fades at the edge that has more
    for (const path of ["/jarvis", "/money", "/school", "/finances/bills", "/notes"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const r = await page.locator("[data-place-tabs]").evaluate((row) => {
        const rr = row.getBoundingClientRect();
        const links = [...row.querySelectorAll("a")].map((a) => {
          const b = a.getBoundingClientRect();
          return { text: a.textContent, cut: b.left < rr.left - 1 || b.right > rr.right + 1, wrapped: a.scrollHeight > a.clientHeight + 1 };
        });
        return { links, scrolls: row.scrollWidth > row.clientWidth + 1, fades: row.hasAttribute("data-fade-end") || row.hasAttribute("data-fade-start") };
      });
      for (const l of r.links) expect(l.wrapped, `${path}: "${l.text}" breaks across lines`).toBe(false);
      if (r.scrolls) expect(r.fades, `${path}: a tab row that scrolls must fade at its edge`).toBe(true);
      else for (const l of r.links) expect(l.cut, `${path}: tab "${l.text}" is cut`).toBe(false);
    }
  }
});

test("the back button shows only deeper than a dock place; the skyling's page has no second top bar", async ({ page }) => {
  const email = await signUp(page, "Bea Back");
  await queryAsUser(email, "insert into courses (user_id, name) select id, 'BIO 110' from users where email = $1", [email]);
  for (const path of [
    "/",
    "/jarvis",
    "/jarvis/says",
    "/jarvis/profile",
    "/money",
    "/finances/bills",
    "/finances/accounts",
    "/school",
    "/school/due",
    "/notes",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("button", { name: "Back" }), path).toHaveCount(0);
  }
  for (const path of ["/tasks", "/goals", "/plan", "/habits", "/work"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("button", { name: "Back" }), path).toBeVisible();
  }
  await page.goto("/jarvis");
  await expect(page.locator("[data-app-bar]")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Earlier chats" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New chat" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Skyling profile" })).toHaveCount(0);
});

// The top bar under a Dynamic Island (59 px), a notch (47 px) and in landscape: nothing sits in the inset, and the add control's slot
// is left of search on adding pages only (owner, 2026-12-06). Playwright can't draw a notch, so the insets are the bar's own CSS
// variables, which default to env(safe-area-inset-*).
test("the top bar sits below the island or notch and inside the side insets; the add slot is left of search on adding pages", async ({ page }) => {
  const email = await signUp(page, "Ines Inset");
  await queryAsUser(email, "insert into courses (user_id, name) select id, 'BIO 110' from users where email = $1", [email]);
  for (const [top, side] of [
    [59, 0],
    [47, 0],
    [0, 0],
    [0, 47],
  ]) {
    await page.setViewportSize(side ? { width: 852, height: 393 } : { width: 393, height: 852 });
    for (const [path, slot] of [
      ["/tasks", true],
      ["/money", true],
      ["/goals", true],
      ["/finances/bills", true],
      ["/", false],
      ["/jarvis", false],
      ["/school", false],
    ] as const) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.addStyleTag({ content: `:root{--lf-inset-top:${top}px;--lf-inset-left:${side}px;--lf-inset-right:${side}px}` });
      const r = await page.evaluate(() => {
        const rect = (sel: string) => {
          const e = document.querySelector(sel);
          const b = e?.getBoundingClientRect();
          return b ? { l: b.left, r: b.right, t: b.top, b: b.bottom } : null;
        };
        return {
          w: window.innerWidth,
          bar: rect("[data-app-bar]"),
          back: rect("[data-app-bar] [data-back]"),
          title: rect("[data-bar-title]"),
          slot: rect("[data-add-slot]"),
          search: rect("[data-app-bar] button[aria-label='Search and ask']"),
          gear: rect("[data-app-bar] a[aria-label='Settings']"),
        };
      });
      expect(!!r.slot, `${path}: add slot`).toBe(slot);
      expect(r.search && r.gear, `${path}: search and settings`).toBeTruthy();
      for (const [name, b] of Object.entries({ back: r.back, title: r.title, slot: r.slot, search: r.search, gear: r.gear })) {
        if (!b || b.r === b.l) continue;
        // below the inset, in the bar's own 48 px row (centred there, not in bar-plus-inset), inside the side insets
        expect(b.t, `${path} ${name} top`).toBeGreaterThanOrEqual(r.bar!.t + top - 0.5);
        expect(b.b, `${path} ${name} bottom`).toBeLessThanOrEqual(r.bar!.t + top + 48.5);
        expect(b.l, `${path} ${name} left`).toBeGreaterThanOrEqual(side - 0.5);
        expect(b.r, `${path} ${name} right`).toBeLessThanOrEqual(r.w - side + 0.5);
      }
      if (r.slot) {
        expect(Math.abs(r.slot.b - r.slot.t - 44)).toBeLessThan(1);
        expect(r.slot.r, `${path}: slot is immediately left of search`).toBeLessThanOrEqual(r.search!.l + 0.5);
        expect(r.search!.l - r.slot.r).toBeLessThan(4);
      }
    }
  }
});
