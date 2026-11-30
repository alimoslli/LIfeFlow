import { createHash, randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { pool } from "./helpers";
import { insertPicture } from "./hq-cards-helpers";
import { ADMIN_EMAIL, bigTargets, noSideScroll, seedRoom, signInOwner, spoken, stubSpeech } from "./hq-room-helpers";

// Standing yeses (Track 1 step 6): the owner gives the CTO a lasting yes from the CTO's desk; a card that fits is
// answered by HQ as his standing yes and told to him in the room with "Pull it back", which ends it and marks the card.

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

async function fileCard(request: APIRequestContext, token: string, title: string) {
  const r = await request.post("/api/hq/report", {
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    data: {
      type: "approval",
      role: "developer",
      kind: "other",
      title,
      why: "The sync on Today skips a class now and then.",
      changes: ["Today's sync tries again once"],
      onYes: "I fix it tonight and tell you when it's done.",
      onNo: "It stays as it is.",
      effort: "small",
      risk: "Low, it can be undone.",
      recommendation: "Yes, it's small.",
      previews: [{ fileId: await insertPicture() }],
    },
  });
  expect(r.status()).toBe(200);
  return r.json();
}

async function reset() {
  await pool.query("delete from hq_keys");
  await pool.query("delete from rate_limit_buckets where key like 'hq%'");
  await pool.query("truncate hq_pauses, hq_consequences, hq_spend, hq_budgets");
  await pool.query("update hq_approvals set standing_yes_id = null");
  await pool.query("delete from hq_standing_yeses");
  await pool.query("delete from admin_actions where action like 'hq.standing_yes%'");
}

async function giveUseAndPullBack(page: Page, request: APIRequestContext) {
  const cto = await agentKey("developer");
  await page.goto("/hq?desk=cto");
  const sheet = page.getByTestId("person-sheet");
  const standing = sheet.getByTestId("standing");
  await expect(standing).toContainText("Your standing yeses");
  await expect(standing).not.toContainText(/approve|reject/i);
  await standing.getByText("Give a standing yes").click();
  const give = standing.getByTestId("standing-give");
  await give.getByLabel("What kind of work").selectOption("other");
  await give.getByLabel("In your words").fill("small fixes");
  await give.getByLabel("Up to how many times").fill("3");
  await give.getByTestId("standing-save").click();
  await page.waitForURL(/\/hq\?desk=cto&ruled=/);
  await expect(page.getByTestId("person-rules")).toContainText("The CTO has your yes for small fixes now.");
  const dial = page.getByTestId("standing-yes");
  await expect(dial).toContainText("small fixes");
  await expect(dial).toContainText("0 of 3 used");
  await expect(dial.getByTestId("standing-ends")).toContainText("Ends ");
  expect(await noSideScroll(page)).toBe(true);
  await page.waitForTimeout(400);
  await bigTargets(page);

  // A card that fits: answered by HQ, never waiting for him, and told to him in the room.
  const j = await fileCard(request, cto, "Can I fix the sync on Today?");
  expect(j).toMatchObject({ status: "approved", standingYes: true });
  await page.goto("/hq");
  // Only the room's own seeded ask still waits for him; the CTO's card never does.
  await expect(page.locator("#needs-title")).toHaveText("1 thing needs you");
  const note = page.getByTestId("room-message").filter({ hasText: 'Used your yes for small fixes on "Can I fix the sync on Today". Pull it back?' });
  await expect(note).toBeVisible();
  await page.goto("/hq?desk=cto");
  await expect(page.getByTestId("standing-yes")).toContainText("1 of 3 used");

  // Pull it back: one tap ends the yes and marks the card.
  await page.goto("/hq");
  await note.getByTestId("pull-back").click();
  await page.waitForURL(/\/hq\?done=/);
  await expect(page.getByText("Pulled it back. Your yes is over, and the CTO hears it on their next check.")).toBeVisible();
  await expect(page.getByTestId("pulled-back")).toHaveText("You pulled it back.");
  const c = await pool.query("select status, pulled_back_at is not null as pulled from hq_approvals where id = $1", [j.id]);
  expect(c.rows).toEqual([{ status: "declined", pulled: true }]);
  const y = await pool.query("select end_reason from hq_standing_yeses");
  expect(y.rows).toEqual([{ end_reason: "pulled_back" }]);
  const acts = await pool.query("select action from admin_actions where action like 'hq.standing_yes%' order by created_at");
  expect(acts.rows.map((r) => r.action)).toEqual(["hq.standing_yes_given", "hq.standing_yes_pulled_back"]);
  // The next card asks him again.
  const next = await fileCard(request, cto, "Can I fix the dots too?");
  expect(next.standingYes).toBeUndefined();
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
  test.beforeEach(reset);

  for (const scheme of ["light", "dark"] as const) {
    test(`a standing yes (${scheme}): give it on the desk, HQ uses it, Pull it back`, async ({ page, request }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ colorScheme: scheme });
      await stubSpeech(page);
      await signInOwner(page);
      await seedRoom();
      await giveUseAndPullBack(page, request);
      expect(await spoken(page)).toEqual([]);
    });
  }

  test("the never-list is refused on the desk", async ({ page }) => {
    test.setTimeout(120_000);
    await signInOwner(page);
    await seedRoom();
    await page.goto("/hq?desk=cto");
    const standing = page.getByTestId("standing");
    await standing.getByText("Give a standing yes").click();
    await standing.getByLabel("In your words").fill("production deploys");
    await standing.getByLabel("Up to how many times").fill("3");
    await standing.getByTestId("standing-save").click();
    await page.waitForURL(/error=/);
    await expect(page.getByTestId("person-rules")).toContainText("That's one you always decide yourself");
    expect((await pool.query("select 1 from hq_standing_yeses")).rowCount).toBe(0);
  });
});

test.describe("on a laptop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test.beforeEach(reset);

  test("a standing yes: give, use, Pull it back; change and end another", async ({ page, request }) => {
    test.setTimeout(120_000);
    await stubSpeech(page);
    await signInOwner(page);
    await seedRoom();
    await giveUseAndPullBack(page, request);
    await page.goto("/hq?desk=cto");
    const standing = page.getByTestId("standing");
    await standing.getByText("Give a standing yes").click();
    await standing.getByTestId("standing-give").getByLabel("In your words").fill("tiny fixes");
    await standing.getByTestId("standing-give").getByLabel("Up to how many times").fill("2");
    await standing.getByTestId("standing-save").click();
    await page.waitForURL(/ruled=/);
    const item = page.getByTestId("standing-yes");
    await item.getByText("Change it").click();
    await item.getByLabel("Up to how many times").fill("4");
    await item.getByRole("button", { name: "Save it" }).click();
    await page.waitForURL(/ruled=/);
    await expect(page.getByTestId("standing-yes")).toContainText("0 of 4 used");
    await page.getByTestId("standing-end").click();
    await page.waitForURL(/ruled=/);
    await expect(page.getByTestId("person-rules")).toContainText("Your yes for tiny fixes is over.");
    await expect(page.getByTestId("standing-yes")).toHaveCount(0);
  });
});
