import { createHash, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { pool, signUp } from "./helpers";
import { ADMIN_EMAIL, ASK, bigTargets, CATCH_UP, noSideScroll, seedRoom, signInOwner, spoken, stubSpeech } from "./hq-room-helpers";

// HQ is one screen (owner, 2026-11-29; ONE-SCREEN.md, Track 1 step 4) on a phone browser's short window: what needs him,
// What's moving, the office and the meeting room with its message box docked. A desk opens that person as a sheet with the private
// chat; the To: row sends a room message only to the heads he picks (plus the COO). Speech and dictation are the
// browser's own, stubbed here; nothing plays or listens without a tap.
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

const HEADS = ["coo", "staff", "cfo", "design", "cto", "qa", "ai", "fb", "cmo", "res"];

/** An agent's HQ key tied to one head (the way HQ settings makes them), straight into the test database. */
async function agentKey(role: string) {
  const token = `lfq_${randomBytes(24).toString("base64url")}`;
  await pool.query("insert into hq_keys (name, role, token_hash, created_by_email) values ($1, $2, $3, $4)", [
    `${role} chat`,
    role,
    createHash("sha256").update(token).digest("hex"),
    ADMIN_EMAIL,
  ]);
  return token;
}
async function inbox(request: APIRequestContext, token: string) {
  const r = await request.get("/api/hq/inbox", { headers: { authorization: `Bearer ${token}` } });
  expect(r.status()).toBe(200);
  return ((await r.json()) as { messages: { id: string; type: string; chat: string; body: string }[] }).messages;
}
/** The CTO's own chat is busy right now: the only desk the office may show working. */
async function ctoAtWork() {
  await pool.query(
    `insert into hq_chats (id, role, title, is_primary, status, live_state, live_line, live_at, last_checkin_at)
     values ('session_01OneScreenCtoChat000000', 'developer', 'LF Main', true, 'working', 'busy', 'Fixing the sync', now(), now())`,
  );
  await pool.query(`insert into hq_activity (actor, role, kind, text) values ('agent', 'developer', 'note', 'Found why the sync stopped')`);
}
test.beforeEach(async () => {
  await pool.query("delete from hq_keys");
  await pool.query("delete from rate_limit_buckets where key like 'hq%'");
});

for (const scheme of ["light", "dark"] as const) {
  test(`one screen on a phone (${scheme}): needs you, the office and the room, and nothing plays without a tap`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme });
    await stubSpeech(page);
    await signInOwner(page);
    const { cardId } = await seedRoom();
    await ctoAtWork();
    await page.goto("/hq");
    await expect(page.getByTestId("weather-line")).toContainText("One thing needs you");
    // The catch-up is heard, never shown as a wall of words: Listen plays it on a tap.
    await expect(page.getByText(CATCH_UP)).toHaveCount(0);
    const card = page.getByTestId("needs-you");
    await expect(card.getByRole("heading", { name: ASK })).toBeVisible();
    // The three answers on one line, "Change something" whole.
    const tops = await Promise.all(["Go for it", "Not yet", "Change something"].map(async (a) => (await card.getByRole("button", { name: a }).boundingBox())!));
    for (const b of tops) expect(Math.abs(b.y - tops[0].y)).toBeLessThan(2);
    const change = card.getByRole("button", { name: "Change something" });
    expect(await change.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().height < 60)).toBe(true);
    await expect(page.getByTestId("whats-moving")).toBeVisible();

    // Two pages: Home and Team on the horizon line, Team one swipe (or tap) to the side.
    const pages = page.getByRole("navigation", { name: "Headquarters pages" });
    await expect(pages.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("office")).toHaveCount(0);
    await pages.getByRole("link", { name: "Team" }).click();
    await page.waitForURL(/\/hq\/team$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your team");
    // Duet works in the Claude app: a picture and one line, no controls (not a link, not a sheet).
    const duet = page.getByTestId("office").getByTestId("desk-staff");
    await expect(duet).toContainText("Duet, Chief of Staff");
    await expect(duet).toContainText("Works with you in the Claude app");
    await expect(duet.locator("a, button")).toHaveCount(0);
    // Home's tab carries what still needs him while he's on Team.
    await expect(page.getByRole("navigation", { name: "Headquarters pages" }).getByRole("link", { name: /Home/ })).toContainText("1");
    await expect(page.locator(".hq-talkbar")).toHaveCount(0);

    // The office: everyone at a desk, the CTO working from its live chat, everyone else off. No dock, a gear.
    const office = page.getByTestId("office");
    for (const key of HEADS) await expect(office.getByTestId(`desk-${key}`)).toBeVisible();
    await expect(office.getByTestId("desk-cto")).toHaveAttribute("data-working", "");
    await expect(office.getByTestId("desk-cto")).toContainText("Fixing the sync");
    for (const key of HEADS.filter((k) => k !== "cto")) await expect(office.getByTestId(`desk-${key}`)).not.toHaveAttribute("data-working", "");
    // The CFO is hired (2026-11-30): a real desk with its plate and its next run, never "Not hired yet".
    await expect(office.getByTestId("desk-cfo")).toContainText(/Next run/);
    await expect(office).not.toContainText("Not hired yet");
    // An off desk says what's on their plate (or that it's clear) and when they next run; never "Off" or "Back at".
    await expect(office.getByTestId("desk-res")).toContainText(/Next run|Runs when you message them/);
    await expect(office).not.toContainText(/Back at|Seat open/);
    await expect(page.getByRole("navigation")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
    expect(await noSideScroll(page)).toBe(true);
    await page.goto("/hq");

    // The room is a sheet one tap from the replies: titles, faces, the card, never a held message; its first message is
    // never under its heading; the last sits above its message box.
    await page.getByTestId("open-room").click();
    const sheet = page.getByTestId("room-sheet");
    const feed = sheet.getByRole("list", { name: "Meeting room" });
    await expect(feed).toBeVisible();
    await page.waitForTimeout(400);
    const head = (await sheet.getByRole("heading", { name: "Meeting room" }).boundingBox())!;
    const first = (await feed.locator("li").first().boundingBox())!;
    expect(first.y).toBeGreaterThanOrEqual(head.y + head.height - 1);
    await expect(feed.locator(".hq-body", { hasText: "Fixed now. Nothing for you." })).toBeVisible();
    await expect(sheet.getByTestId("room-card")).toContainText(ASK);
    await expect(page.getByText(/suites green/)).toHaveCount(0);
    await sheet.locator(".hq-sheet-body").evaluate((el) => (el.scrollTop = el.scrollHeight));
    const last = (await feed.locator(".hq-row").last().boundingBox())!;
    const bar = (await page.locator(".hq-talkbar").boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual(bar.y + 1);
    expect(await noSideScroll(page)).toBe(true);
    await bigTargets(page);
    await page.getByRole("button", { name: "Back to Headquarters" }).click();
    await page.waitForURL(/\/hq$/);

    // Nothing plays on its own; the catch-up plays on a tap.
    await page.waitForTimeout(800);
    expect(await spoken(page)).toEqual([]);
    await page.getByTestId("listen").click();
    expect(await spoken(page)).toEqual([CATCH_UP]);

    // His answer is recorded through the decision card.
    await card.getByRole("button", { name: "Go for it" }).click();
    await page.waitForURL(/\/hq\?done=/);
    await expect(page.getByRole("status")).toHaveText("You said: Go for it.");
    await expect(page.getByTestId("weather-line")).toContainText("Nothing needs you");
    expect((await pool.query("select status from hq_approvals where id = $1", [cardId])).rows[0].status).toBe("approved");
  });
}

test("a desk opens that person as a sheet with their private chat; Close comes back to the same place", async ({ page, request }) => {
  test.setTimeout(120_000);
  await stubSpeech(page);
  await signInOwner(page);
  await seedRoom();
  await ctoAtWork();
  const cto = await agentKey("developer");
  const coo = await agentKey("assistant");
  await page.goto("/hq/team");
  const desk = page.getByTestId("desk-cto");
  await desk.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => window.scrollY);
  await desk.click();
  await page.waitForURL(/\/hq\/team\?desk=cto$/);
  const sheet = page.getByTestId("person-sheet");
  await expect(sheet.getByRole("heading", { name: "CTO", exact: true })).toBeVisible();
  await expect(sheet).toContainText("Priya Shah");
  await expect(sheet.getByTestId("person-line")).toContainText("Fixing the sync");
  await expect(sheet.getByRole("list", { name: "Their last steps" })).toContainText("Found why the sync stopped");
  await expect(sheet.getByText("Their team")).toBeVisible();
  await expect(sheet).toContainText("Sam Ortiz");
  // The first thing in the sheet is their chat in Claude, above the private message box.
  const open = sheet.getByTestId("person-open-chat");
  await expect(open).toHaveText("Open Priya's chat");
  await expect(open).toHaveAttribute("href", "https://claude.ai/code/session_01OneScreenCtoChat000000");
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(open).toHaveAttribute("rel", /noopener/);
  const openBox = (await open.boundingBox())!;
  const nowBox = (await sheet.getByTestId("person-line").boundingBox())!;
  expect(openBox.y).toBeLessThan(nowBox.y);
  expect(openBox.height).toBeGreaterThanOrEqual(44);
  await expect(sheet.getByText("Just you two")).toBeVisible();
  await expect(sheet.getByTestId("room-empty")).toBeVisible();
  // The room's own message box steps aside while the sheet is up: one bar, the sheet's.
  await expect(page.locator(".hq-talkbar")).toHaveCount(1);
  expect(await noSideScroll(page)).toBe(true);
  // measured once the sheet has zoomed in (it opens a touch smaller)
  await page.waitForTimeout(400);
  await bigTargets(page);

  // Message: his words reach only the CTO's private line, and the sheet comes back open.
  await sheet.getByLabel("Your message to the CTO").fill("What broke earlier?");
  await sheet.getByRole("button", { name: "Send" }).click();
  await page.waitForURL(/\/hq\/team\?desk=cto&done=/);
  await expect(page.getByTestId("person-sheet").getByTestId("room-mine")).toContainText("What broke earlier?");
  expect((await pool.query("select chat, recipients from hq_room_messages where body = 'What broke earlier?'")).rows).toEqual([
    { chat: "developer", recipients: null },
  ]);
  expect((await inbox(request, cto)).map((m) => [m.body, m.type])).toContainEqual(["What broke earlier?", "private"]);
  expect((await inbox(request, coo)).map((m) => m.body)).not.toContain("What broke earlier?");

  // Close: back on the one screen where he was.
  await page.goto("/hq/team");
  await page.getByTestId("desk-cto").scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await page.getByTestId("desk-cto").click();
  await expect(page.getByTestId("person-sheet")).toBeVisible();
  await page.getByRole("button", { name: "Back to Headquarters" }).click();
  await page.waitForURL(/\/hq\/team$/);
  await expect(page.getByTestId("person-sheet")).toHaveCount(0);
  // the page puts the scroll back a moment after the sheet is gone (on a busy machine a frame or two later), so look until it has
  await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(40);
  expect(y).toBeGreaterThan(0);
  expect(await spoken(page)).toEqual([]);
});

test("the To: row: a room message to two heads lands only in their inboxes and the COO's", async ({ page, request }) => {
  test.setTimeout(120_000);
  await stubSpeech(page);
  await signInOwner(page);
  await seedRoom();
  const keys = Object.fromEntries(
    await Promise.all(["developer", "marketing", "assistant", "qa", "designer"].map(async (r) => [r, await agentKey(r)] as const)),
  );
  await page.goto("/hq?room=1");
  // Replying to the CMO pre-picks the CMO.
  await page.locator(".hq-bubble", { hasText: "I'll cut the slow start" }).getByRole("button", { name: "Reply to CMO" }).click();
  const to = page.getByTestId("to-row");
  await expect(to.getByRole("button", { name: "CMO" })).toHaveAttribute("aria-pressed", "true");
  await expect(to.getByRole("button", { name: "Everyone" })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Not a reply" }).click();
  // Pick the CTO too, and write to just the two of them.
  await to.getByRole("button", { name: "CTO" }).click();
  await expect(to.getByRole("button", { name: "CMO" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Your message to the room").fill("You two: the launch video first.");
  await page.getByRole("button", { name: "Send" }).click();
  await page.waitForURL(/\/hq\?room=1&done=/);
  await expect(page.getByRole("status")).toContainText("Sent to the CTO and CMO. The COO gets a copy.");
  const mine = page.getByTestId("room-mine").last();
  await expect(mine).toContainText("You two: the launch video first.");
  await expect(mine.getByTestId("sent-to")).toContainText("Sent to 2");
  const saved = await pool.query("select recipients from hq_room_messages where body = 'You two: the launch video first.'");
  expect(saved.rows).toEqual([{ recipients: ["developer", "marketing"] }]);

  for (const [role, key] of Object.entries(keys)) {
    const got = (await inbox(request, key)).map((m) => m.body);
    expect(got.includes("You two: the launch video first."), role).toBe(["developer", "marketing", "assistant"].includes(role));
  }
  expect(await spoken(page)).toEqual([]);
});

test("What's moving opens the work list as a sheet", async ({ page }) => {
  await signInOwner(page);
  await seedRoom();
  await pool.query(`insert into hq_missions (role, title, status, progress, source) values ('developer', 'Fix the sync', 'doing', 'Testing the fix', 'agent')`);
  await page.goto("/hq");
  await expect(page.getByTestId("whats-moving")).toContainText("1 moving");
  await page.getByTestId("whats-moving").click();
  const sheet = page.getByTestId("work-sheet");
  await expect(sheet.getByRole("heading", { name: "What's moving" })).toBeVisible();
  await expect(sheet).toContainText("Fix the sync");
  await expect(sheet).toContainText("Testing the fix");
  await page.keyboard.press("Escape");
  await page.waitForURL(/\/hq$/);
  await expect(page.getByTestId("work-sheet")).toHaveCount(0);
});

test("the old tabs land on the one screen, and HQ is the owner's only", async ({ page, request }) => {
  test.setTimeout(90_000);
  const OLD = ["/hq/room", "/hq/work", "/hq/more", "/hq/chat/developer"];
  for (const path of ["/hq", "/hq/team", ...OLD]) expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
  await signUp(page, "Regular Rhea");
  for (const path of ["/hq", "/hq/team", ...OLD]) expect((await page.goto(path))?.status(), path).toBe(404);
  await page.context().clearCookies();
  await signInOwner(page);
  for (const [from, to] of [
    ["/hq/room", /\/hq$/],
    ["/hq/more", /\/hq$/],
    ["/hq/work", /\/hq\?work=1$/],
    ["/hq/chat/developer", /\/hq\/team\?desk=cto$/],
  ] as const) {
    await page.goto(from);
    await expect(page, from).toHaveURL(to);
  }
  await expect(page.getByTestId("person-sheet")).toBeVisible();
  expect((await page.goto("/hq/chat/boss"))?.status()).toBe(404);
});

test("HQ installs as its own app", async ({ page, request }) => {
  await signInOwner(page);
  await page.goto("/hq");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/hq/manifest.webmanifest");
  const res = await request.get("/hq/manifest.webmanifest");
  expect(res.status()).toBe(200);
  const m = await res.json();
  expect(m).toMatchObject({ name: "LifeFlow HQ", short_name: "HQ", start_url: "/hq", scope: "/hq", display: "standalone" });
  for (const icon of m.icons) expect((await request.get(icon.src)).headers()["content-type"]).toContain("image/png");
});

test("a swipe goes from Home to Team and back; a swipe on the To: row stays put", async ({ page }) => {
  await signInOwner(page);
  await seedRoom();
  await page.goto("/hq");
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (fromX: number, toX: number, y: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: fromX, y }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: (fromX + toX) / 2, y }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  // the swipe is listened for once the page is live
  await page.waitForTimeout(800);
  await swipe(320, 60, 200);
  await page.waitForURL(/\/hq\/team$/);
  await expect(page.getByTestId("office")).toBeVisible();
  await page.waitForTimeout(800);
  await swipe(60, 320, 200);
  await page.waitForURL(/\/hq$/);
  await page.waitForTimeout(800);
  // The To: row scrolls sideways itself: a swipe there never changes the page.
  const row = (await page.getByTestId("to-row").boundingBox())!;
  await swipe(320, 60, row.y + row.height / 2);
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/\/hq$/);
});

test("Team's smaller desks: every desk as a short row, one tap there and back, nothing cut or too small", async ({ page }) => {
  await signInOwner(page);
  await seedRoom();
  await page.goto("/hq/team");
  const big = (await page.getByTestId("desk-res").boundingBox())!;
  await page.getByTestId("desks-switch").click();
  await page.waitForURL(/\/hq\/team\?desks=small$/);
  for (const key of HEADS) await expect(page.getByTestId(`desk-${key}`)).toBeVisible();
  const small = (await page.getByTestId("desk-res").boundingBox())!;
  // the last desk sits higher up the page: the whole team in less scrolling
  expect(small.y).toBeLessThan(big.y * 0.85);
  expect(await noSideScroll(page)).toBe(true);
  await bigTargets(page);
  await page.getByTestId("desk-cto").click();
  await expect(page.getByTestId("person-sheet")).toBeVisible();
  await page.goto("/hq/team?desks=small");
  await page.getByTestId("desks-switch").click();
  await page.waitForURL(/\/hq\/team$/);
});

test("the message box is always open, with no Talk button: he dictates with his keyboard's microphone", async ({ page }) => {
  await signInOwner(page);
  await seedRoom();
  await page.goto("/hq");
  await expect(page.getByLabel("Your message to the room")).toBeVisible();
  await expect(page.getByRole("button", { name: /Talk|Hold to talk|Type/ })).toHaveCount(0);
  await expect(page.getByTestId("to-row")).toBeVisible();
  expect(await noSideScroll(page)).toBe(true);
});

test("a desk with no chat has no chat button", async ({ page }) => {
  test.setTimeout(90_000);
  await signInOwner(page);
  await seedRoom();
  await ctoAtWork();
  await page.goto("/hq/team?desk=cmo");
  await expect(page.getByTestId("person-sheet").getByRole("heading", { name: "CMO", exact: true })).toBeVisible();
  await expect(page.getByTestId("person-open-chat")).toHaveCount(0);
  await page.goto("/hq/team?desk=cfo");
  await expect(page.getByTestId("person-open-chat")).toHaveCount(0);
});

test.describe("pictures", () => {
  test.use({ deviceScaleFactor: 2 });
  test("a desk sheet with its chat button (HQ_SHOTS saves a picture)", async ({ page }) => {
    test.skip(!process.env.HQ_SHOTS, "pictures only when HQ_SHOTS is set");
    await signInOwner(page);
    await seedRoom();
    await ctoAtWork();
    await page.goto("/hq/team?desk=cto");
    await expect(page.getByTestId("person-open-chat")).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${process.env.HQ_SHOTS}/desk-sheet.png` });
  });
});
