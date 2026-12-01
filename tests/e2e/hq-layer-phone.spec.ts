import { expect, test } from "@playwright/test";
import { pool, signUp } from "./helpers";
import { bigTargets, noOverlap, seedRoom, signInOwner } from "./hq-room-helpers";
import { HEADS_UP, layerFlow, QUESTION, seedLayer } from "./hq-layer-helpers";

// The layer between him and his agents on a phone (LAYER.md): an open question counts in Needs you and is answered by
// replying to it; each level is marked in the room; "Sent as" opens the brief; the trust switch saves.
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

test.beforeEach(async () => {
  await pool.query("delete from hq_keys");
  await pool.query("truncate hq_head_settings");
  await pool.query("delete from admin_actions where action = 'hq.trust'");
});

for (const scheme of ["light", "dark"] as const) {
  test(`a question needs him and clears when he replies (${scheme})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme });
    await signInOwner(page);
    await seedRoom();
    await seedLayer();
    await layerFlow(page, { phone: true });
  });
}

test("the layer's bubbles keep every target at 44 px and nothing overlaps", async ({ page }) => {
  test.setTimeout(120_000);
  await signInOwner(page);
  await seedRoom();
  await seedLayer();
  await page.goto("/hq");
  await expect(page.getByTestId("open-question")).toBeVisible();
  await page.waitForTimeout(400);
  await bigTargets(page);
  await page.goto("/hq?room=1");
  await expect(page.getByTestId("bubble-question")).toBeVisible();
  await page.waitForTimeout(400);
  await bigTargets(page);
  await noOverlap(page, ".hq-bubble");
});

test("the trust switch saves, hides heads-ups from the room and is logged; a non-admin can't use it", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  await signInOwner(page);
  await seedRoom();
  await seedLayer();
  await page.goto("/hq?room=1");
  await expect(page.getByText(HEADS_UP)).toBeVisible();
  await pool.query(
    `insert into hq_room_messages (chat, from_role, kind, body, level) values ('developer', 'developer', 'text', 'Heads up, private note.', 'heads_up')`,
  );
  await page.goto("/hq/team?desk=cto");
  const sheet = page.getByTestId("person-sheet");
  const everything = sheet.getByRole("radio", { name: "Tell me everything important" });
  const quiet = sheet.getByRole("radio", { name: "Just questions and the result" });
  await expect(everything).toHaveAttribute("aria-checked", "true");
  await page.waitForTimeout(400);
  expect((await quiet.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  // Catch the real request so the same call can be replayed without the owner's session.
  const sent = page.waitForRequest((r) => r.method() === "POST" && !!r.headers()["next-action"]);
  await quiet.click();
  const call = await sent;
  await page.waitForURL(/\/hq\/team\?desk=cto&ruled=/);
  await expect(page.getByTestId("person-rules")).toContainText("The CTO will only bring you questions and the result.");
  await expect(sheet.getByRole("radio", { name: "Just questions and the result" })).toHaveAttribute("aria-checked", "true");
  expect((await pool.query("select trust from hq_head_settings where role = 'developer'")).rows).toEqual([{ trust: "quiet" }]);
  expect((await pool.query("select metadata from admin_actions where action = 'hq.trust'")).rows).toEqual([
    { metadata: { role: "developer", from: "everything", to: "quiet" } },
  ]);
  // Still on the head's own sheet; gone from the room.
  await expect(sheet.getByText("Heads up, private note.")).toBeVisible();
  await page.goto("/hq?room=1");
  await expect(page.getByText(HEADS_UP)).toHaveCount(0);
  await expect(page.getByText(QUESTION).first()).toBeVisible();
  // A signed-in person who isn't the owner gets a 404 from the same call, and nothing changes.
  await pool.query("truncate hq_head_settings");
  const headers = { ...call.headers() };
  for (const h of ["cookie", "host", "content-length"]) delete headers[h];
  const body = call.postDataBuffer();
  const other = await browser.newContext({ baseURL });
  const regular = await other.newPage();
  await signUp(regular, "Regular Rhea");
  const r = await regular.request.post(call.url(), { headers, data: body ?? undefined });
  await other.close();
  expect(r.status()).toBe(404);
  expect((await pool.query("select 1 from hq_head_settings")).rowCount).toBe(0);
});
