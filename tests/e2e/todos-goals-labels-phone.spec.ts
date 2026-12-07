import { expect, test, type Locator, type Page } from "@playwright/test";
import { queryAsUser, signUp } from "./helpers";

/**
 * Nothing lies over anything on the To-dos sky and the Goals climb (owner, 2026-12-06): the stars' names, the counted stars, the
 * skyling, the goal's name, its cloud and flag are free-placed, so none may cross another or be cut by the screen's edge, on a
 * 375, 390 and 430 px phone, by day and at Extra large text.
 */
const WIDTHS = [375, 390, 430];
type Box = { l: number; t: number; r: number; b: number };

const boxes = async (loc: Locator): Promise<Box[]> =>
  loc.evaluateAll((els) =>
    els
      .filter((e) => (e as HTMLElement).offsetParent !== null)
      .map((e) => {
        const r = e.getBoundingClientRect();
        return { l: r.left, t: r.top + window.scrollY, r: r.right, b: r.bottom + window.scrollY };
      }),
  );
const apart = (a: Box, b: Box) => a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5;
async function noneCross(groups: Box[][]) {
  const all = groups.flat();
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(apart(all[i], all[j]), `box ${i} and box ${j} overlap`).toBe(true);
}
const inside = (bs: Box[], w: number) => {
  for (const b of bs) {
    expect(b.l).toBeGreaterThanOrEqual(-0.5);
    expect(b.r).toBeLessThanOrEqual(w + 0.5);
  }
};
/** a one-line or clamped name must fit its own box: never sliced sideways by it */
async function textFits(page: Page, sel: string) {
  const bad = await page
    .locator(sel)
    .evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow !== "ellipsis").length);
  expect(bad).toBe(0);
}

const at = (days: number, time: string) => `((((now() at time zone 'UTC')::date + ${days}) + time '${time}') at time zone 'UTC')`;
const todo = (email: string, title: string, days = 0) =>
  queryAsUser(
    email,
    `insert into tasks (user_id, title, due_at, due_all_day, source) values (current_setting('app.user_id')::uuid, $1, ${at(days, "12:00")}, false, 'manual')`,
    [title],
  );

for (const text of ["default", "xlarge"]) {
  test(`To-dos stars: names and stars never overlap or leave the screen (${text} text)`, async ({ page }) => {
    test.setTimeout(180_000);
    const email = await signUp(page, "Lena Labels");
    await page.context().addCookies([{ name: "lf_text", value: text, url: page.url() }]);
    const names = [
      "Lab report: Osmosis with a very long title",
      "Return library books",
      "Email Dr. Ortiz about midterm accommodations",
      "Chapter 6 reading response",
      "Book the dentist",
    ];
    for (const [i, n] of names.entries()) {
      await todo(email, n);
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: 844 });
        await page.goto("/tasks");
        const sky = page.getByTestId("todo-sky");
        await expect(sky).toHaveAttribute("data-mode", "named");
        await expect(page.locator(".td-slot")).toHaveCount(i + 1);
        const slots = await boxes(page.locator(".td-slot"));
        inside(slots, w);
        await noneCross([slots, await boxes(page.locator(".td-ray"))]);
        await textFits(page, ".td-name span");
      }
    }
    // a heavy day: counted stars and the two columns of names
    for (const n of ["Print lab sheets", "Renew parking permit", "Problem Set 7 with a long name that gets cut"]) await todo(email, n);
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: 844 });
      await page.goto("/tasks");
      await expect(page.getByTestId("todo-sky")).toHaveAttribute("data-mode", "count");
      await expect(page.locator(".td-line")).toHaveCount(8);
      const stars = await boxes(page.locator(".td-count-star"));
      inside(stars, w);
      await noneCross([stars, await boxes(page.locator(".td-ray"))]);
      await expect(page.locator(".td-line")).toHaveCount(8);
      const lines = await boxes(page.locator(".td-line"));
      inside(lines, w);
      await noneCross([lines]);
      await textFits(page, ".td-line-name b");
      // a name is never cut mid-word (owner's 5-second rule): it wraps at whole words onto a second line; only a name too long
      // for two lines ends after the second, which is a line end, so a whole word
      for (const sub of await page.locator(".td-line-name span").evaluateAll((els) => els.map((e) => getComputedStyle(e).whiteSpace)))
        expect(sub, "the line under a name wraps at words too").not.toBe("nowrap");
      const names = await page.locator(".td-line-name b").evaluateAll((els) =>
        els.map((e) => {
          const cs = getComputedStyle(e);
          return {
            text: e.textContent ?? "",
            nowrap: cs.whiteSpace === "nowrap",
            full: e.scrollHeight <= e.clientHeight + 1,
            lines: Math.round(e.clientHeight / parseFloat(cs.lineHeight)),
          };
        }),
      );
      for (const n of names) {
        expect(n.nowrap, `${n.text}: one cut line`).toBe(false);
        if (!n.full) expect(n.lines, `${n.text}: clipped before its second line`).toBe(2);
        if (n.text.length <= 26) expect(n.full, `${n.text}: a short name shows whole`).toBe(true);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
  });
}

test("Goals climb: the name, the cloud, the flag and the skyling never overlap or leave the screen", async ({ page }) => {
  test.setTimeout(180_000);
  const email = await signUp(page, "Gia Goals");
  const mine = (sql: string, p: unknown[] = []) => queryAsUser(email, sql, p);
  await mine(
    `insert into financial_goals (user_id, name, target_cents, saved_cents, celebrated_percent) values (current_setting('app.user_id')::uuid, 'Emergency fund with a rather long name', 600000, 412000, 100)`,
  );
  await mine(
    `insert into personal_goals (user_id, title, target, progress, unit) values (current_setting('app.user_id')::uuid, 'Read 12 books', 12, 7, 'books')`,
  );
  // the closest goal is the one at 99%: the skyling stands at the very end of the path beside the cloud
  const cases: [string, number, number][] = [
    ["Almost there", 100, 99],
    ["Just started", 100, 1],
    ["Not started", 100, 0],
  ];
  for (const [title, target, progress] of cases) {
    await mine(`insert into personal_goals (user_id, title, target, progress) values (current_setting('app.user_id')::uuid, $1, $2, $3)`, [
      title,
      target,
      progress,
    ]);
  }
  for (const text of ["default", "xlarge"]) {
    await page.context().addCookies([{ name: "lf_text", value: text, url: page.url() }]);
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: 844 });
      await page.goto("/goals");
      const sky = page.getByTestId("goal-climb");
      await expect(sky).toBeVisible();
      const [name, cloud, flag, ray] = [
        await boxes(page.locator(".gl-name")),
        await boxes(page.locator(".gl-cloud")),
        await boxes(page.locator(".gl-flag")),
        await boxes(page.locator(".gl-ray")),
      ];
      // the flag stands on its cloud on purpose; everything else keeps clear of everything else
      await noneCross([name, cloud, ray]);
      await noneCross([name, flag, ray]);
      const parts = [name, cloud, flag, ray];
      inside(parts.flat(), w);
      const heads = await boxes(page.locator(".gl-line-head b"));
      const asides = await boxes(page.locator(".gl-line-head > span"));
      for (let i = 0; i < heads.length; i++) expect(apart(heads[i], asides[i])).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
  }
});
