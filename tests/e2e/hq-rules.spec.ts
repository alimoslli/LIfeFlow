import { createHash, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { pool } from "./helpers";
import { ADMIN_EMAIL, bigTargets, noSideScroll, seedRoom, signInOwner, spoken, stubSpeech } from "./hq-room-helpers";

// The rulebook on Headquarters (Track 1 step 5): "Hold on, <title>" and "Carry on" in one tap on a head's sheet, with the
// slips line from the consequence log; "Pause everything" in settings and "Everyone carry on" on the one screen. While
// held, the head's writes answer 423 and nothing is saved.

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
const newMission = (request: APIRequestContext, token: string) =>
  request.post("/api/hq/report", {
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    data: { type: "mission", title: "Fix the sync", role: "developer" },
  });

async function reset() {
  await pool.query("delete from hq_keys");
  await pool.query("delete from rate_limit_buckets where key like 'hq%'");
  await pool.query("truncate hq_pauses, hq_consequences, hq_spend, hq_budgets");
}

async function holdAndCarryOn(page: Page, request: APIRequestContext) {
  const cto = await agentKey("developer");
  await page.goto("/hq/team?desk=cto");
  const sheet = page.getByTestId("person-sheet");
  await expect(sheet.getByTestId("person-slips")).toHaveText("No slips this month");
  await sheet.getByRole("button", { name: "Hold on, CTO" }).click();
  await page.waitForURL(/\/hq\/team\?desk=cto&ruled=/);
  await expect(page.getByTestId("person-rules")).toContainText("Holding the CTO.");
  await expect(page.getByTestId("person-line")).toContainText("Holding");
  // Held in the server: the CTO's next write is refused and nothing is saved.
  const r = await newMission(request, cto);
  expect(r.status()).toBe(423);
  expect((await pool.query("select 1 from hq_missions where title = 'Fix the sync'")).rowCount).toBe(0);
  // The refusal is on the log, and the sheet says so.
  await page.goto("/hq/team?desk=cto");
  await expect(page.getByTestId("person-slips")).toHaveText("1 slip this month");
  await expect(page.getByTestId("person-rules")).toContainText("Tried to work while paused.");
  expect(await noSideScroll(page)).toBe(true);
  await page.waitForTimeout(400);
  await bigTargets(page);
  await page.getByTestId("person-sheet").getByRole("button", { name: "Carry on" }).click();
  await page.waitForURL(/ruled=/);
  await expect(page.getByTestId("person-rules")).toContainText("The CTO carries on.");
  expect((await newMission(request, cto)).status()).toBe(200);
  const log = await pool.query("select by_email, resumed_by_email, resumed_at is not null as resumed from hq_pauses where role = 'developer'");
  expect(log.rows).toEqual([{ by_email: ADMIN_EMAIL, resumed_by_email: ADMIN_EMAIL, resumed: true }]);
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
  test.beforeEach(reset);

  for (const scheme of ["light", "dark"] as const) {
    test(`a head's sheet (${scheme}): Hold on, the slips line and Carry on`, async ({ page, request }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ colorScheme: scheme });
      await stubSpeech(page);
      await signInOwner(page);
      await seedRoom();
      await holdAndCarryOn(page, request);
      expect(await spoken(page)).toEqual([]);
    });
  }

  test("Pause everything in settings; Everyone carry on on the one screen", async ({ page, request }) => {
    test.setTimeout(120_000);
    await signInOwner(page);
    await seedRoom();
    const coo = await agentKey("assistant");
    await page.goto("/admin/hq/settings");
    await page.getByRole("button", { name: "Pause everything" }).click();
    await page.waitForURL(/\/admin\/hq\/settings\?ruled=/);
    await expect(page.getByText("Everyone's holding. They stop at their next check.")).toBeVisible();
    const r = await request.post("/api/hq/report", {
      headers: { authorization: `Bearer ${coo}`, "content-type": "application/json" },
      data: { type: "brief", body: "Quiet night." },
    });
    expect(r.status()).toBe(423);
    await page.goto("/hq");
    const banner = page.getByTestId("everyone-holding");
    await expect(banner).toContainText("Everyone's holding");
    expect(await noSideScroll(page)).toBe(true);
    await banner.getByRole("button", { name: "Everyone carry on" }).click();
    await page.waitForURL(/\/hq\?ruled=/);
    await expect(page.getByTestId("everyone-holding")).toHaveCount(0);
    await expect(page.getByText("Everyone carries on.")).toBeVisible();
  });
});

test.describe("on a laptop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test.beforeEach(reset);

  test("a head's sheet: Hold on, the slips line and Carry on; a budget is set in settings", async ({ page, request }) => {
    test.setTimeout(120_000);
    await stubSpeech(page);
    await signInOwner(page);
    await seedRoom();
    await holdAndCarryOn(page, request);
    await page.goto("/admin/hq/settings");
    await page.getByLabel("A month, in dollars").nth(1).fill("25");
    await page.getByRole("button", { name: "Save" }).nth(1).click();
    await page.waitForURL(/\/admin\/hq\/settings\?done=/);
    await expect(page.getByText("has $25 a month now.")).toBeVisible();
    expect((await pool.query("select role, monthly_cents from hq_budgets")).rows).toEqual([{ role: "developer", monthly_cents: 2500 }]);
    // Spent to the cap: the CTO's sheet says so beside Carry on (carrying on won't refill it).
    await page.goto("/hq/team?desk=cto");
    await expect(page.getByTestId("person-over-budget")).toHaveCount(0);
    await pool.query(
      "insert into hq_spend (role, month, key, cents, state, expires_at, settled_at) values ('developer', $1, 'run-1', 2500, 'settled', now(), now())",
      [new Date().toISOString().slice(0, 7)],
    );
    await page.goto("/hq/team?desk=cto");
    await expect(page.getByTestId("person-over-budget")).toContainText("Over this month's budget.");
  });
});
