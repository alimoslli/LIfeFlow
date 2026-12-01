import { expect, test } from "@playwright/test";
import { pool } from "./helpers";
import { seedRoom, signInOwner } from "./hq-room-helpers";
import { layerFlow, seedLayer } from "./hq-layer-helpers";

// The layer on a laptop (LAYER.md): the same question, levels, "Sent as" and reply, and the trust switch on a head's sheet.
test.use({ viewport: { width: 1280, height: 800 } });

test.beforeEach(async () => {
  await pool.query("delete from hq_keys");
  await pool.query("truncate hq_head_settings");
});

test("a question needs him and clears when he replies", async ({ page }) => {
  test.setTimeout(120_000);
  await signInOwner(page);
  await seedRoom();
  await seedLayer();
  await layerFlow(page, { phone: false });
});

test("the trust switch saves on a head's sheet", async ({ page }) => {
  test.setTimeout(120_000);
  await signInOwner(page);
  await seedRoom();
  await page.goto("/hq/team?desk=qa");
  const sheet = page.getByTestId("person-sheet");
  await sheet.getByRole("radio", { name: "Just questions and the result" }).click();
  await page.waitForURL(/ruled=/);
  await expect(sheet.getByRole("radio", { name: "Just questions and the result" })).toHaveAttribute("aria-checked", "true");
  await sheet.getByRole("radio", { name: "Tell me everything important" }).click();
  await page.waitForURL(/ruled=/);
  await expect(sheet.getByRole("radio", { name: "Tell me everything important" })).toHaveAttribute("aria-checked", "true");
  expect((await pool.query("select trust from hq_head_settings where role = 'qa'")).rows).toEqual([{ trust: "everything" }]);
});
