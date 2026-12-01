import { mkdirSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { pool } from "./helpers";
import { ASK, bigTargets, CATCH_UP, noOverlap, noSideScroll, seedRoom, signInOwner, spoken, stubSpeech } from "./hq-room-helpers";

// HQ's new Home on a phone (owner, 2026-12-01, the approved picture): the logo with "Headquarters" under it, the sky
// reading the business, Needs you, replies, four business tiles, this week's goal, what went live, the team right now and
// Duet's notes, with the message box docked at the bottom. Every section shows from seeded records, the goal and Duet's
// notes are hidden until there are some, and nothing lies over the docked box. HQ_SHOTS=<dir> also saves pictures.
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

const SHOTS = process.env.HQ_SHOTS;
const CTO_CHAT = "session_01HomePhoneCtoChat0000000";
const CMO_CHAT = "session_01HomePhoneCmoChat0000000";
const url = (id: string) => `https://claude.ai/code/${id}`;

/** A chat button opens the chat's own address in a new tab, never inside HQ. */
const opensChat = async (loc: Locator, id: string) => {
  await expect(loc).toHaveAttribute("href", url(id));
  await expect(loc).toHaveAttribute("target", "_blank");
  await expect(loc).toHaveAttribute("rel", /noopener/);
};

async function seedHome() {
  await pool.query("truncate hq_goal, hq_duet_notes, error_reports");
  // The CTO's chat is busy right now; one head has never checked in.
  await pool.query(
    `insert into hq_chats (id, role, title, is_primary, status, live_state, live_line, live_at, last_checkin_at)
     values ('${CTO_CHAT}', 'developer', 'LF Main', true, 'working', 'busy', 'Moving HQ to its own address', now(), now())`,
  );
  // The CMO has a quiet main chat (the card asking him is theirs); the COO has none, so no chat button anywhere for them.
  await pool.query(
    `insert into hq_chats (id, role, title, is_primary, status, last_checkin_at) values ('${CMO_CHAT}', 'marketing', 'LF Marketing', true, 'idle', now())`,
  );
  // A reply to him from the CMO, and a question-free update from the CTO that is for him (a "done").
  const mine = await pool.query(`select id from hq_room_messages where from_role = 'owner' order by created_at limit 1`);
  await pool.query(
    `insert into hq_room_messages (chat, from_role, kind, body, reply_to, created_at) values
       ('room', 'assistant', 'reply', 'Got it: HQ moves to its own address. You will see a picture of the sign-in first.', $1, now() - interval '10 minutes')`,
    [mine.rows[0].id],
  );
  await pool.query(
    `insert into hq_room_messages (chat, from_role, kind, body, level, created_at) values
       ('room', 'developer', 'text', 'Done. The sign-in page is ready for your look.', 'done', now() - interval '4 minutes')`,
  );
  // Real sign-ups, two by invite, and two people seen in the app.
  await pool.query("delete from users where email <> 'admin-owner@example.com'");
  for (let i = 0; i < 4; i++)
    await pool.query(
      `with u as (insert into users (email, password_hash, name, timezone, created_at, invited_by)
                  values ($1, 'x', $2, 'America/New_York', now() - ($3 || ' days')::interval, $4) returning id)
       insert into sessions (id, user_id, expires_at, last_seen_at) select 'e2e-home-' || id, id, now() + interval '20 days', now() - ($5 || ' hours')::interval from u`,
      [
        `homeseed-${i}@example.com`,
        `Seed ${i}`,
        i === 0 ? "0" : String(i),
        i < 2 ? (await pool.query("select id from users where email = 'admin-owner@example.com'")).rows[0].id : null,
        i < 2 ? "1" : "60",
      ],
    );
  // A new error kind today.
  await pool.query(`insert into error_reports (fingerprint, source, route, message, count) values ('home-1', 'server', '/api/x', 'boom', 3)`);
  // Between heads: a hand-off and a blocker the room shows, and plain chatter it doesn't (the seeded CTO lines above are plain too).
  await pool.query(
    `insert into hq_room_messages (chat, from_role, kind, body, level, recipients, created_at) values
       ('room', 'developer', 'text', 'The waitlist page is live. You can film it now.', 'hand_off', '{marketing}', now() - interval '3 minutes'),
       ('room', 'designer', 'text', 'Design is waiting on Engineering for the Face ID screen.', 'blocked', '{developer}', now() - interval '2 minutes'),
       ('room', 'qa', 'text', 'QA would ship Monday. Engineering wants one more check first.', 'disagreement', '{developer}', now() - interval '110 seconds'),
       ('room', 'developer', 'text', 'First run is live. QA checked it on a phone.', 'win', null, now() - interval '100 seconds')`,
  );
  await pool.query(
    `insert into hq_room_messages (chat, from_role, kind, body, created_at) values ('room', 'qa', 'text', 'Working through the checks now.', now() - interval '1 minute')`,
  );
  // Department work: Design (no chat of its own) has a task in progress and one waiting; the CTO has one waiting (its Now is its live line); nobody else has anything.
  await pool.query(
    `insert into hq_missions (role, title, status, source, priority) values
       ('designer', 'Draw the Face ID screen', 'doing', 'agent', 'normal'),
       ('designer', 'Draw the invite screen', 'todo', 'agent', 'normal'),
       ('developer', 'Face ID sign-in', 'todo', 'agent', 'high')`,
  );
  // Something that went live without needing a yes.
  await pool.query(
    `insert into hq_missions (role, title, status, progress, source, done_at, session_id) values ('developer', 'The message box is always open', 'done', 'Shipped', 'agent', now() - interval '20 minutes', '${CTO_CHAT}')`,
  );
}

const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${SHOTS}/${name}-top.png` });
  await page.screenshot({ path: `${SHOTS}/${name}-full.png`, fullPage: true });
};

for (const scheme of ["light", "dark"] as const) {
  test(`the new Home on a phone (${scheme}): every section shows from real records and nothing lies over the docked box`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.emulateMedia({ colorScheme: scheme });
    await stubSpeech(page);
    await signInOwner(page);
    await seedRoom();
    await seedHome();
    await page.goto("/hq");

    // The logo, with "Headquarters" quietly on its own line under the wordmark.
    const brand = page.locator(".hq-brand");
    await expect(brand).toContainText("LifeFlow");
    const word = (await brand.getByText("LifeFlow").boundingBox())!;
    const sub = (await brand.getByText("Headquarters", { exact: true }).boundingBox())!;
    expect(sub.y).toBeGreaterThanOrEqual(word.y + word.height - 2);
    await expect(page.locator(".hq-brand img[src*='lifeflow-mark']")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Headquarters pages" }).getByRole("link", { name: /Team/ })).toContainText("1 working");

    // The sky reads the business: one headline and one sentence from the facts, Listen plays the catch-up on a tap.
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("A bit cloudy.");
    const line = page.getByTestId("weather-line");
    await expect(line).toContainText("1 new kind of error showed up today");
    await expect(line).toContainText("is on it");
    await expect(line).toContainText("joined the waitlist since yesterday");
    await expect(line).toContainText("One thing needs you");
    await page.waitForTimeout(500);
    expect(await spoken(page)).toEqual([]);
    await page.getByTestId("listen").click();
    expect(await spoken(page)).toEqual([CATCH_UP]);

    // Needs you: the count, the card, the three answers.
    await expect(page.locator("#needs-title")).toContainText("Needs you");
    await expect(page.getByTestId("needs-you").getByRole("heading", { name: ASK })).toBeVisible();
    for (const a of ["Go for it", "Not yet", "Change something"]) await expect(page.getByTestId("needs-you").getByRole("button", { name: a })).toBeVisible();

    // Open chat: the card's head (CMO) has a chat, so the card has its quiet button beside the three answers.
    await opensChat(page.getByTestId("ask-open-chat"), CMO_CHAT);
    await expect(page.getByTestId("ask-open-chat")).toHaveText("Open CMO's chat");

    // One card per department, below Needs you and above the numbers: Done, Now, Next, only with real records.
    const depts = page.getByTestId("departments");
    await expect(depts.locator("article")).toHaveCount(2);
    const cto = page.getByTestId("dept-cto");
    await expect(cto.locator('[data-line="done"]')).toContainText("Done. The sign-in page is ready for your look.");
    await expect(cto.locator('[data-line="done"]')).toContainText("4 min ago");
    await expect(cto.locator('[data-line="now"]')).toContainText("Moving HQ to its own address");
    await expect(cto.locator('[data-line="next"]')).toContainText("Face ID sign-in");
    const design = page.getByTestId("dept-design");
    await expect(design.locator('[data-line="now"]')).toContainText("Draw the Face ID screen");
    await expect(design.locator('[data-line="next"]')).toContainText("Draw the invite screen");
    await expect(design.locator('[data-line="done"]')).toHaveCount(0);
    await expect(page.getByTestId("dept-chat-design")).toHaveCount(0);
    await expect(page.getByTestId("dept-qa")).toHaveCount(0);
    await opensChat(page.getByTestId("dept-chat-cto"), CTO_CHAT);
    const top = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
    expect(await top("departments")).toBeGreaterThan(await top("needs-you"));
    expect(await top("tile-waitlist")).toBeGreaterThan(await top("departments"));

    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await depts.scrollIntoViewIfNeeded();
      await depts.screenshot({ path: `${SHOTS}/departments-${scheme}.png` });
    }

    // Replies to you, and the meeting room one tap away.
    const replies = page.getByTestId("replies");
    await expect(replies.getByTestId("reply")).toHaveCount(2);
    await expect(replies).toContainText("HQ moves to its own address");
    await expect(replies).toContainText("COO · 10 min ago");
    await expect(replies.getByTestId("open-room")).toBeVisible();
    // Only the CTO's reply has a chat to open; the COO has none, so that reply has no button.
    await expect(replies.getByTestId("reply-open-chat")).toHaveCount(1);
    await opensChat(replies.getByTestId("reply").filter({ hasText: "Done. The sign-in page" }).getByTestId("reply-open-chat"), CTO_CHAT);
    await expect(replies.getByTestId("reply").filter({ hasText: "HQ moves to its own address" }).getByTestId("reply-open-chat")).toHaveCount(0);

    // The business: real counts only; spend is never a made-up number.
    const waitlist = page.getByTestId("tile-waitlist");
    await expect(waitlist).toContainText("by invite");
    await expect(waitlist).toContainText("+1 today");
    await expect(waitlist.locator(".hq-spark i")).toHaveCount(7);
    await expect(page.getByTestId("tile-using")).toContainText("2 today");
    await expect(page.getByTestId("tile-using")).toContainText("4 this week");
    await expect(page.getByTestId("tile-using").locator(".hq-spark")).toHaveCount(0);
    await expect(page.getByTestId("tile-health")).toContainText("Check errors");
    await expect(page.getByTestId("tile-health").locator(".hq-spark, .uptime")).toHaveCount(0);
    await expect(page.getByTestId("tile-ai")).toContainText("Not measured");
    await expect(page.getByTestId("tile-ai")).not.toContainText("$");

    // What went live since he last looked (a reload below is a new visit, which starts from now).
    await expect(page.getByTestId("live-since")).toContainText("The message box is always open");
    await expect(page.getByTestId("live-since").getByRole("link", { name: "See all" })).toBeVisible();
    await opensChat(page.getByTestId("live-since").getByTestId("since-open-chat"), CTO_CHAT);

    // This week's goal and Duet's notes are hidden until there is something real.
    await expect(page.getByTestId("goal")).toHaveCount(0);
    await expect(page.getByTestId("duet")).toHaveCount(0);
    await pool.query(
      `insert into hq_goal (id, title, target, done, next_step) values ('goal', '10 students using it every day', 10, 4, 'Invites go out Thursday')`,
    );
    await pool.query(
      `insert into hq_duet_notes (said, source, status, created_at) values
         ('Show today''s waitlist sign-ups on Home.', 'ali', 'built', now() - interval '3 hours'),
         ('Reminder: the CFO''s question about AI prices.', 'duet', 'waiting', now() - interval '1 hour')`,
    );
    await page.reload();
    await expect(page.getByTestId("goal")).toContainText("4 of 10");
    await expect(page.getByTestId("goal").locator(".hq-steps i[data-done]")).toHaveCount(4);
    await expect(page.getByTestId("goal")).toContainText("Invites go out Thursday");
    const duet = page.getByTestId("duet");
    await expect(duet.getByTestId("duet-note")).toHaveCount(2);
    await expect(duet).toContainText("waiting on you");
    await expect(duet).toContainText("built");

    // What went live, and the team right now.
    await expect(page.getByTestId("mate-cto")).toHaveAttribute("data-working", "");
    await expect(page.getByTestId("mate-cmo")).not.toHaveAttribute("data-working", "");
    await expect(page.getByTestId("team-now-line")).toContainText("Moving HQ to its own address");
    await expect(page.getByTestId("team-now").getByRole("link", { name: /Team/ })).toHaveAttribute("href", "/hq/team");
    // A working face and its live line open the working chat; a face that isn't working opens its desk.
    await opensChat(page.getByTestId("mate-chat-cto"), CTO_CHAT);
    await opensChat(page.getByTestId("now-chat-cto"), CTO_CHAT);
    await expect(page.getByTestId("mate-desk-cmo")).toHaveAttribute("href", "/hq/team?desk=cmo");
    await expect(page.getByTestId("mate-chat-cmo")).toHaveCount(0);

    // Phone fit: no side scroll, 44 px targets, nothing overlapping, and the last words sit above the docked box.
    expect(await noSideScroll(page)).toBe(true);
    await bigTargets(page);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await noOverlap(page, ".hq-home > *, .hq-talkbar");
    await noOverlap(page, ".hq-tile");
    await noOverlap(page, ".hq-card");
    await noOverlap(page, ".hq-bub, .hq-note, .hq-ship, .hq-mate, .hq-talkbar");
    const bar = (await page.locator(".hq-talkbar").boundingBox())!;
    const lastCard = (await page.getByTestId("duet").boundingBox())!;
    expect(lastCard.y + lastCard.height).toBeLessThanOrEqual(bar.y + 1);
    await shot(page, `home-${scheme}`);

    // The room is one tap from the replies, with its own message box; Back comes home.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByTestId("open-room").click();
    await expect(page.getByTestId("room-sheet")).toBeVisible();
    // Each agent's name above a bubble opens that head's chat (CTO and CMO have one, the COO does not).
    await opensChat(page.getByTestId("room-who-chat").filter({ hasText: "CTO" }).first(), CTO_CHAT);
    await expect(page.getByTestId("room-who-chat").filter({ hasText: "COO" })).toHaveCount(0);
    // The room shows only what changes something: the hand-off and the blocker with who they are for, never plain chatter.
    const room = page.getByTestId("room-sheet");
    await expect(room.getByTestId("bubble-disagreement")).toContainText("QA would ship Monday");
    await expect(room.getByTestId("bubble-win").filter({ hasText: "First run is live" })).toBeVisible();
    // Nothing lies over anything: once it has settled, the sheet is solid and Home's words don't show through it.
    await page.waitForTimeout(600);
    const solid = await room.evaluate((el) => {
      const cs = getComputedStyle(el);
      const m = cs.backgroundColor.match(/[\d.]+/g)!.map(Number);
      return { opacity: Number(cs.opacity), alpha: m.length > 3 ? m[3] : 1 };
    });
    expect(solid).toEqual({ opacity: 1, alpha: 1 });
    // Every point inside the sheet lands on the sheet itself, never on Home's headline or cards behind it.
    const leaks = await page.evaluate(() => {
      const sheet = document.querySelector("[data-testid='room-sheet']")!;
      const r = sheet.getBoundingClientRect();
      const out: string[] = [];
      for (let i = 1; i < 8; i++)
        for (let j = 1; j < 12; j++) {
          const x = r.left + (r.width * i) / 8;
          const y = r.top + (r.height * j) / 12;
          const hit = document.elementFromPoint(x, y);
          if (!hit || !sheet.contains(hit)) out.push(`${Math.round(x)},${Math.round(y)}: ${hit?.className}`);
        }
      return out;
    });
    expect(leaks).toEqual([]);
    await expect(room.getByTestId("bubble-hand_off")).toContainText("The waitlist page is live");
    await expect(room.getByTestId("bubble-hand_off").getByTestId("level-to")).toContainText("CTO → CMO");
    await expect(room.getByTestId("bubble-blocked").getByTestId("level-to")).toContainText("→ CTO");
    await expect(room).not.toContainText("Working through the checks now");
    await expect(page.locator(".hq-talkbar")).toHaveCount(1);
    await room.locator(".hq-sheet-body").evaluate((el) => (el.scrollTop = el.scrollHeight));
    await page.waitForTimeout(300);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/room-${scheme}-top.png` });
    await page.getByRole("button", { name: "Back to Headquarters" }).click();
    await page.waitForURL(/\/hq$/);
    await expect(page.locator(".hq-talkbar")).toHaveCount(1);
    expect(await spoken(page)).toEqual([]);
  });
}

test("the sky turns to a storm when the AI has stopped at its limit, and says who is on it", async ({ page }) => {
  test.setTimeout(90_000);
  await signInOwner(page);
  await seedRoom();
  await pool.query("truncate hq_goal, hq_duet_notes, error_reports");
  const key = `g:${new Date().toISOString().slice(0, 7)}:micros`;
  await pool.query(`insert into ai_budgets (key, used, held) values ($1, 999999999999, 0) on conflict (key) do update set used = 999999999999`, [key]);
  try {
    await page.goto("/hq");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Storm.");
    await expect(page.getByTestId("weather-line")).toContainText("stopped at its spending limit");
    await expect(page.getByTestId("weather-line")).toContainText("Nobody is on it yet");
  } finally {
    await pool.query("delete from ai_budgets where key = $1", [key]);
  }
});
