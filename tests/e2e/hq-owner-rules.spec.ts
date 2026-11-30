import { createHash, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { pool } from "./helpers";
import { ADMIN_EMAIL, bigTargets, noSideScroll, seedRoom, signInOwner, spoken, stubSpeech } from "./hq-room-helpers";

// "Say it once, it's a rule" (Track 1 step 8): his own message that reads like a correction offers "Make this a rule for
// everyone?" (plain word checks); one tap saves it, the team's inboxes carry it (scoped to the right heads), and Settings
// lists "Rules you set" with Remove. Nothing plays on its own.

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
const rulesOf = async (request: APIRequestContext, token: string) => {
  const r = await request.get("/api/hq/inbox?only=rules", { headers: { authorization: `Bearer ${token}` } });
  expect(r.status()).toBe(200);
  return ((await r.json()) as { rules: { text: string; for: string }[] }).rules.map((x) => [x.text, x.for]);
};

async function reset() {
  await pool.query("delete from hq_keys");
  await pool.query("delete from rate_limit_buckets where key like 'hq%'");
  await pool.query("truncate hq_owner_rules");
}

async function sayInRoom(page: Page, words: string) {
  await page.getByRole("button", { name: "Type" }).click();
  await page.getByLabel("Your message to the room").fill(words);
  await page.getByRole("button", { name: "Send" }).click();
  await page.waitForURL(/\/hq\?done=/);
}

async function ruleForEveryone(page: Page, request: APIRequestContext) {
  const cmo = await agentKey("marketing");
  await page.goto("/hq");
  // His seeded plain reply ("Thanks. Will it happen again?") offers nothing.
  await expect(page.getByTestId("room-mine").filter({ hasText: "Will it happen again?" }).getByTestId("rule-offer")).toHaveCount(0);
  await sayInRoom(page, "Never post before 9 AM.");
  const mine = page.getByTestId("room-mine").filter({ hasText: "Never post before 9 AM." });
  const offer = mine.getByTestId("rule-offer");
  await expect(offer.getByRole("button", { name: "Make this a rule for everyone?" })).toBeVisible();
  // From the room it's for everyone only.
  await expect(offer.getByRole("button")).toHaveCount(1);
  await offer.scrollIntoViewIfNeeded();
  expect(await noSideScroll(page)).toBe(true);
  await page.waitForTimeout(400);
  await bigTargets(page);
  expect(await rulesOf(request, cmo)).toEqual([]);
  await offer.getByRole("button", { name: "Make this a rule for everyone?" }).click();
  await page.waitForURL(/\/hq\?done=/);
  await expect(page.getByRole("status")).toHaveText("Saved as a rule for everyone. The team gets it with every inbox.");
  await expect(mine.getByTestId("rule-mark")).toHaveText("A rule for everyone");
  await expect(mine.getByTestId("rule-offer")).toHaveCount(0);
  expect(await rulesOf(request, cmo)).toEqual([["Never post before 9 AM.", "everyone"]]);
  return cmo;
}

async function removeInSettings(page: Page, request: APIRequestContext, cmo: string) {
  await page.goto("/admin/hq/settings");
  const list = page.getByTestId("hq-owner-rules");
  await expect(list).toContainText("Never post before 9 AM.");
  expect(await noSideScroll(page)).toBe(true);
  await list.locator("li", { hasText: "Never post before 9 AM." }).getByRole("button", { name: "Remove" }).click();
  await page.waitForURL(/\/admin\/hq\/settings\?done=/);
  await expect(page.getByText("Rule removed. Nobody gets it from now on.")).toBeVisible();
  await expect(page.getByText("Never post before 9 AM.")).toHaveCount(0);
  await expect(page.getByText("No rules yet.", { exact: false })).toBeVisible();
  expect(await rulesOf(request, cmo)).not.toContainEqual(["Never post before 9 AM.", "everyone"]);
  const log = await pool.query("select action from admin_actions where action like 'hq.rule%' order by created_at");
  expect(log.rows.map((r) => r.action)).toContain("hq.rule_removed");
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
  test.beforeEach(reset);

  for (const scheme of ["light", "dark"] as const) {
    test(`a correction in the room becomes a rule in one tap; Settings removes it (${scheme})`, async ({ page, request }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ colorScheme: scheme });
      await stubSpeech(page);
      await signInOwner(page);
      await seedRoom();
      const cmo = await ruleForEveryone(page, request);
      await removeInSettings(page, request, cmo);
      expect(await spoken(page)).toEqual([]);
    });
  }

  test("in a private chat it can be just for that head, and reaches only them", async ({ page, request }) => {
    test.setTimeout(120_000);
    await stubSpeech(page);
    await signInOwner(page);
    await seedRoom();
    const cto = await agentKey("developer");
    const cmo = await agentKey("marketing");
    await page.goto("/hq?desk=cto");
    const sheet = page.getByTestId("person-sheet");
    await sheet.getByRole("button", { name: "Message" }).click();
    await sheet.getByLabel("Your message to the CTO").fill("Don't touch the money screens.");
    await sheet.getByRole("button", { name: "Send" }).click();
    await page.waitForURL(/\/hq\?desk=cto&done=/);
    const mine = page.getByTestId("person-sheet").getByTestId("room-mine").filter({ hasText: "Don't touch the money screens." });
    await expect(mine.getByRole("button", { name: "Make this a rule for everyone?" })).toBeVisible();
    await mine.getByRole("button", { name: "Just for the CTO" }).click();
    await page.waitForURL(/\/hq\?desk=cto&done=/);
    await expect(page.getByTestId("person-sheet").getByTestId("room-mine").filter({ hasText: "money screens" }).getByTestId("rule-mark")).toHaveText(
      "A rule for the CTO",
    );
    expect(await rulesOf(request, cto)).toEqual([["Don't touch the money screens.", "developer"]]);
    expect(await rulesOf(request, cmo)).toEqual([]);
    await page.goto("/admin/hq/settings");
    await expect(page.getByTestId("hq-owner-rules").locator("li", { hasText: "money screens" })).toContainText("Just the CTO");
  });

  test("anyone but the owner gets a 404", async ({ request }) => {
    for (const path of ["/hq", "/admin/hq/settings"]) expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
  });
});

test.describe("on a laptop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test.beforeEach(reset);

  test("a correction in the room becomes a rule in one tap; Settings removes it", async ({ page, request }) => {
    test.setTimeout(120_000);
    await stubSpeech(page);
    await signInOwner(page);
    await seedRoom();
    const cmo = await ruleForEveryone(page, request);
    await removeInSettings(page, request, cmo);
    expect(await spoken(page)).toEqual([]);
  });
});
