import type { Page } from "@playwright/test";
import { queryAsUser } from "./helpers";

/**
 * Money's first screen and Transactions in the "no boxes" look (owner's yes, 2026-12-06): nothing lies over anything.
 * Every piece of text on the page, and every picture (the skyling on its coins, the sun, its reflection, the cloud), is
 * measured, and no two of them may overlap. A phone's short window (390 x 664) and a laptop (1440 x 900), a month where
 * pay landed and a month where nothing did, and Extra large text.
 */
export const me = `current_setting('app.user_id')::uuid`;

export async function seed(email: string) {
  const [chk] = await queryAsUser<{ id: string }>(
    email,
    `insert into financial_accounts (user_id, name, type, subtype, current_balance_cents) values (${me}, 'Everyday Checking', 'depository', 'checking', 184200) returning id`,
  );
  await queryAsUser(
    email,
    `insert into financial_accounts (user_id, name, type, subtype, current_balance_cents) values (${me}, 'Student Card', 'credit', 'credit card', 38400)`,
  );
  const today = `(now() at time zone (select timezone from users where id = ${me}))::date`;
  const spend: [string, string, number, string, number][] = [
    ["Shell", "Gas", 4117, "d", 1],
    ["Chipotle", "Restaurants", 1660, "d", 1],
    ["Trader Joe's", "Groceries", 6734, "d", 2],
    ["City Utilities", "Utilities", 7824, "d", 3],
    ["Starbucks", "Coffee", 479, "d", 3],
  ];
  for (const [name, cat, cents, , ago] of spend) {
    // this month, and the same ones a month back, so "Last month" has a list too
    for (const back of [0, 1]) {
      await queryAsUser(
        email,
        `insert into transactions (user_id, account_id, date, description, merchant_name, amount_cents, kind, category_id)
         select ${me}, $1::uuid, (${today} - ($4::int * interval '1 day') - ($5::int * interval '1 month'))::date, $2, $2, -($3::int), 'expense', c.id
         from categories c where c.user_id = ${me} and c.name = $6`,
        [chk.id, name, cents, ago, back, cat],
      );
    }
  }
  // pay landed last month only: this month shows "nothing has landed yet"
  await queryAsUser(
    email,
    `insert into transactions (user_id, account_id, date, description, merchant_name, amount_cents, kind)
     values (${me}, $1::uuid, (date_trunc('month', ${today}) - interval '10 days')::date, 'Campus Library payroll', 'Campus Library', 121583, 'income')`,
    [chk.id],
  );
}

/** Runs in the page: every text run and every picture, and which of them overlap. */
export async function overlaps(page: Page) {
  return page.evaluate(() => {
    type Box = { what: string; l: number; t: number; r: number; b: number };
    const boxes: Box[] = [];
    const main = document.querySelector("main") ?? document.body;
    const hidden = (el: Element) => {
      for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.display === "none" || s.visibility === "hidden" || (e.closest("details:not([open])") && !e.closest("summary"))) return true;
        if (e.matches("[data-no-overlap-check]")) return true;
      }
      return false;
    };
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? "").trim();
      const p = n.parentElement;
      if (!text || !p || hidden(p) || p.closest("[aria-hidden=true]")) continue;
      // fixed layers (the dock) sit over the page by design
      let layered = false;
      for (let e: Element | null = p; e && e !== document.body; e = e.parentElement) {
        const pos = getComputedStyle(e).position;
        if (pos === "fixed" || pos === "sticky") layered = true;
      }
      if (layered) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects())
        if (r.width > 1 && r.height > 1) boxes.push({ what: `text "${text.slice(0, 30)}"`, l: r.left, t: r.top + scrollY, r: r.right, b: r.bottom + scrollY });
    }
    for (const el of main.querySelectorAll<HTMLElement>(".ms-sun, .ms-reflection, .ms-cloud, .ms-top-stand")) {
      if (hidden(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 1)
        boxes.push({ what: `picture ${el.className.toString().split(" ")[0]}`, l: r.left, t: r.top + scrollY, r: r.right, b: r.bottom + scrollY });
    }
    const out: string[] = [];
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
        const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (w > 2 && h > 2) out.push(`${a.what} (${Math.round(a.l)},${Math.round(a.t)}) over ${b.what} (${Math.round(b.l)},${Math.round(b.t)})`);
      }
    const wide = document.documentElement.scrollWidth - innerWidth;
    return { out, wide, count: boxes.length };
  });
}
