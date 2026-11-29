import { createHash, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { pool } from "./helpers";
import { ADMIN_EMAIL, bigTargets, noSideScroll, recStarts, seedRoom, signInOwner, spoken, stubDictation, stubSpeech } from "./hq-room-helpers";

// Track 1 step 3 (v6 phone-recording and phone-dm): his typed or dictated words reach the team. Held Talk sends on
// letting go, slides left to drop, up for hands-free; replies quote what they answer; a private line reaches only its
// head's inbox; his bubble's receipt comes from records. The browser's own dictation is stubbed; nothing is paid.
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

const SAID = "Yes, post it Monday. Just cut the slow start.";

/** A real finger on Talk: press, wait, slide, let go (touch events, so the page sees a touch pointer). */
async function holdTalk(page: Page, opts: { ms?: number; dx?: number; dy?: number } = {}) {
  const b = (await page.locator(".hq-talk").boundingBox())!;
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await page.waitForTimeout(opts.ms ?? 900);
  await expect(page.getByTestId("recording")).toBeVisible();
  if (opts.dx || opts.dy) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (opts.dx ?? 0) / 2, y: y + (opts.dy ?? 0) / 2 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (opts.dx ?? 0), y: y + (opts.dy ?? 0) }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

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
  return ((await r.json()) as { messages: { id: string; type: string; chat: string; body: string; replyTo: { body: string } | null }[] }).messages;
}
async function say(request: APIRequestContext, token: string, body: Record<string, unknown>) {
  const r = await request.post("/api/hq/report", { headers: { authorization: `Bearer ${token}` }, data: { type: "say", ...body } });
  expect(r.status()).toBe(200);
  return (await r.json()) as { id: string; held: boolean };
}

test.beforeEach(async () => {
  await pool.query("delete from hq_keys");
  await pool.query("delete from rate_limit_buckets where key like 'hq%'");
});

test("held Talk on a phone: reply to the CMO, let go to send, and it reaches the team's inbox", async ({ page, request }) => {
  test.setTimeout(120_000);
  await stubSpeech(page);
  await stubDictation(page, SAID);
  await signInOwner(page);
  await seedRoom();
  const coo = await agentKey("assistant");
  const cmo = await agentKey("marketing");
  await page.goto("/hq/room");
  // Nothing listens or plays until he touches it.
  await page.waitForTimeout(600);
  expect(await recStarts(page)).toBe(0);
  expect(await spoken(page)).toEqual([]);
  await expect(page.getByRole("button", { name: "Hold to talk" })).toBeVisible();

  // He picks the CMO's message to answer.
  const cmoBubble = page.locator(".hq-bubble", { hasText: "I'll cut the slow start" });
  await cmoBubble.getByRole("button", { name: "Reply to CMO" }).click();
  await expect(page.getByTestId("replying")).toContainText("Replying to CMO");
  await bigTargets(page);
  expect(await noSideScroll(page)).toBe(true);

  // Slide left and let go: dropped, nothing saved.
  await holdTalk(page, { dx: -160 });
  await expect(page.getByTestId("recording")).toHaveCount(0);
  await page.waitForTimeout(400);
  expect((await pool.query("select 1 from hq_room_messages where from_role = 'owner' and body = $1", [SAID])).rowCount).toBe(0);

  // Hold, his words appear as he speaks, let go to send.
  await holdTalk(page, { ms: 1000 });
  await page.waitForURL(/\/hq\/room\?done=/);
  await expect(page.getByRole("status")).toContainText("Sent to the room");
  const mine = page.getByTestId("room-mine").last();
  await expect(mine).toContainText(SAID);
  await expect(mine).toContainText("I'll cut the slow start");
  await expect(mine.locator(".hq-receipt")).toHaveText("Sent");
  const saved = await pool.query(
    "select m.chat, m.from_role, p.from_role as answers from hq_room_messages m join hq_room_messages p on p.id = m.reply_to where m.body = $1",
    [SAID],
  );
  expect(saved.rows).toEqual([{ chat: "room", from_role: "owner", answers: "marketing" }]);
  expect(await spoken(page)).toEqual([]);

  // The team's inbox carries it, quoting what it answers; his bubble then says Seen.
  const box = await inbox(request, coo);
  const got = box.find((m) => m.body === SAID)!;
  expect(got).toMatchObject({ type: "room", chat: "room", replyTo: { body: expect.stringContaining("slow start") } });
  await page.reload();
  await expect(page.getByTestId("room-mine").last().locator(".hq-receipt")).toHaveText("Seen");

  // The CMO answers through the voice check: a report-like answer is held and never shows; a plain one does.
  expect((await say(request, cmo, { replyTo: got.id, text: "Status: cut done; PR #12 merged; see src/app/x.ts." })).held).toBe(true);
  await page.reload();
  await expect(page.getByText(/PR #12/)).toHaveCount(0);
  await expect(page.getByTestId("room-mine").last().locator(".hq-receipt")).toHaveText("Seen");
  // Held for the COO, so nobody answers twice.
  expect((await inbox(request, cmo)).map((m) => m.id)).not.toContain(got.id);
});

test("hands-free: slide up, keep talking, then Send", async ({ page }) => {
  test.setTimeout(90_000);
  await stubDictation(page, "Nice work today, all of you.");
  await signInOwner(page);
  await seedRoom();
  await page.goto("/hq/room");
  await holdTalk(page, { dy: -160 });
  const rec = page.getByTestId("recording");
  await expect(rec).toBeVisible();
  await expect(rec).toContainText("Nice work today, all of you.");
  await rec.getByRole("button", { name: "Send" }).click();
  await page.waitForURL(/\/hq\/room\?done=/);
  await expect(page.getByTestId("room-mine").last()).toContainText("Nice work today, all of you.");
});

for (const scheme of ["light", "dark"] as const) {
  test(`a private line (${scheme}): only that head's inbox carries it, and his bubble goes sent, seen, answered`, async ({ page, request }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme });
    await stubSpeech(page);
    await signInOwner(page);
    await seedRoom();
    const cto = await agentKey("developer");
    const cmo = await agentKey("marketing");
    const coo = await agentKey("assistant");
    await page.goto("/hq/more");
    await page.getByRole("link", { name: "CTO", exact: true }).click();
    await page.waitForURL("**/hq/chat/developer");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("CTO");
    await expect(page.getByText("Just you two")).toBeVisible();
    await expect(page.getByTestId("room-empty")).toBeVisible();

    await page.getByRole("button", { name: "Type" }).click();
    await page.getByLabel("Your message to the CTO").fill("What broke earlier?");
    await page.getByRole("button", { name: "Send" }).click();
    await page.waitForURL(/\/hq\/chat\/developer\?done=/);
    await expect(page.getByRole("status")).toContainText("Sent to the CTO, just you two");
    const mine = page.getByTestId("room-mine");
    await expect(mine).toContainText("What broke earlier?");
    await expect(mine.locator(".hq-receipt")).toHaveText("Sent");
    expect((await pool.query("select chat from hq_room_messages where body = 'What broke earlier?'")).rows).toEqual([{ chat: "developer" }]);
    // Not in the room.
    await page.goto("/hq/room");
    await expect(page.getByText("What broke earlier?")).toHaveCount(0);

    // Only the CTO's inbox has it: not the CMO's, not even the COO's.
    const ctoBox = await inbox(request, cto);
    const dm = ctoBox.find((m) => m.body === "What broke earlier?")!;
    expect(dm).toMatchObject({ type: "private", chat: "developer" });
    expect((await inbox(request, cmo)).map((m) => m.body)).not.toContain("What broke earlier?");
    expect((await inbox(request, coo)).map((m) => m.body)).not.toContain("What broke earlier?");

    await page.goto("/hq/chat/developer");
    await expect(page.getByTestId("room-mine").locator(".hq-receipt")).toHaveText("Seen");
    await say(request, cto, { chat: "developer", replyTo: dm.id, text: "Honestly, my fault. Undid it in 10 minutes." });
    await page.reload();
    await expect(page.getByTestId("room-mine").locator(".hq-receipt")).toHaveText("Answered");
    await expect(page.getByTestId("room-message")).toContainText("Honestly, my fault.");
    expect(await noSideScroll(page)).toBe(true);
    await bigTargets(page);
    // Nothing played on its own.
    expect(await spoken(page)).toEqual([]);
  });
}

test("an unknown head's line is a 404, and a stranger's too", async ({ page }) => {
  await signInOwner(page);
  expect((await page.goto("/hq/chat/boss"))?.status()).toBe(404);
  await page.context().clearCookies();
  expect((await page.goto("/hq/chat/developer"))?.status()).toBe(404);
});
