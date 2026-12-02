import { expect, test, type Page } from "@playwright/test";
import { pool, queryAsUser, signUp } from "./helpers";

/**
 * The skyling sees your screen, in a laptop browser (owner's yes, 2026-12-02). The browser's own picker is stood in for by a stream of a
 * made-up schedule drawn on a canvas (nothing real is ever shared); everything else is the real page, routes, gate and records, with the fake model.
 */
const MODEL = `http://127.0.0.1:${process.env.E2E_MODEL_PORT ?? 4010}`;

async function standInForThePicker(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __share: { asked: number; stopped: number } };
    w.__share = { asked: 0, stopped: 0 };
    navigator.mediaDevices.getDisplayMedia = async () => {
      w.__share.asked++;
      const c = document.createElement("canvas");
      c.width = 2000;
      c.height = 1125;
      const g = c.getContext("2d")!;
      const stream = c.captureStream(10);
      const draw = () => {
        g.fillStyle = "#ffffff";
        g.fillRect(0, 0, 2000, 1125);
        g.fillStyle = "#1c2238";
        g.font = "48px sans-serif";
        g.fillText("Campus Coffee (made-up sample)", 80, 120);
        g.font = "36px sans-serif";
        ["Thu 4:00 PM to 9:00 PM", "Fri 9:00 AM to 3:00 PM", "Sat 4:00 PM to 9:00 PM", "Sun 9:00 AM to 3:00 PM"].forEach((t, i) =>
          g.fillText(t, 80, 230 + i * 90),
        );
      };
      draw();
      setInterval(draw, 100);
      stream.getTracks().forEach((t) => {
        const stop = t.stop.bind(t);
        t.stop = () => (w.__share.stopped++, stop());
      });
      return stream;
    };
  });
}

const seen = async () =>
  (await (await fetch(`${MODEL}/__seen`)).json()) as {
    format: string | null;
    images: number;
    store?: boolean;
    cap?: number;
    coach: boolean;
    effort: string | null;
  }[];

async function drawLoop(page: Page, over: ReturnType<Page["locator"]>) {
  const box = (await over.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const rx = box.width * 0.35;
  const ry = box.height * 0.35;
  await page.mouse.move(cx + rx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    await page.mouse.move(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
  }
  await page.mouse.up();
}

test("laptop browser: the person picks, one frame is taken and the share stops, the question is answered about it in coach mode, and nothing is stored", async ({
  page,
}) => {
  await standInForThePicker(page);
  const email = await signUp(page, "Jordan Lee");
  await page.goto("/jarvis");
  await page.getByTestId("screen-look-open").click();
  const sheet = page.getByTestId("screen-look");
  await expect(sheet).toContainText("Your browser will ask which screen or window to share. You pick, every time.");
  await expect(sheet).not.toContainText(/assistant|AI|model/);
  // nothing has been asked of the browser yet
  expect(await page.evaluate(() => (window as unknown as { __share: { asked: number } }).__share.asked)).toBe(0);

  await page.getByTestId("screen-choose").click();
  await expect(page.getByTestId("screen-picture")).toBeVisible();
  // one frame, then the share is stopped at once (the browser's sharing light goes out)
  expect(await page.evaluate(() => (window as unknown as { __share: { stopped: number } }).__share.stopped)).toBe(1);

  await sheet.getByLabel(/Ask .* about it/).fill("what is on my screen?");
  await page.getByTestId("screen-ask").click();
  await expect(page.getByTestId("screen-answer")).toContainText("I can see a picture of your screen.");
  if (process.env.SHOTS_DIR) await page.getByTestId("screen-look").screenshot({ path: `${process.env.SHOTS_DIR}/02-answer.png` });
  // the picture is dropped once the answer is in
  await expect(page.getByTestId("screen-picture")).toHaveCount(0);

  const last = (await seen()).filter((r) => r.format === null).at(-1)!;
  expect(last).toMatchObject({ images: 1, store: false, coach: true });
  expect(last.effort).not.toBe("low");
  expect(last.cap).toBeGreaterThan(0);

  // what was kept: the words and one plain line; never a picture; one numbers-only record with the screen door
  const msgs = await queryAsUser<{ content: string }>(email, "select content from messages where role = 'user' order by created_at");
  expect(msgs.at(-1)!.content).toBe("what is on my screen?\n(looked at your screen)");
  expect(JSON.stringify(msgs)).not.toContain("base64");
  expect(await queryAsUser(email, "select 1 from attachments")).toHaveLength(0);
  const usage = await queryAsUser<{ door: string; feature: string; input_tokens: number | null }>(email, "select door, feature, input_tokens from ai_usage");
  expect(usage.length).toBeGreaterThan(0);
  expect(usage.every((u) => u.door === "screen")).toBe(true);
});

test("laptop browser: circle a part, see the card, drop a row, put them on my sky, see them land, and Undo takes back exactly those", async ({ page }) => {
  await standInForThePicker(page);
  const email = await signUp(page, "Jordan Lee");
  await page.goto("/jarvis");
  await page.getByTestId("screen-look-open").click();
  await page.getByTestId("screen-choose").click();
  const picture = page.getByTestId("screen-picture");
  await expect(picture).toBeVisible();
  await page.getByTestId("screen-circle").click();
  await drawLoop(page, picture);

  const card = page.getByTestId("pin-card");
  await expect(card).toBeVisible();
  // 4 shifts and 2 due dates were read; nothing is saved yet
  await expect(page.getByTestId("pin-headline")).toHaveText("6 things this week. Put them on your sky?");
  await expect(page.getByTestId("pin-row")).toHaveCount(6);
  expect(await queryAsUser(email, "select 1 from work_shifts")).toHaveLength(0);
  // the picture is gone once it was read
  await expect(picture).toHaveCount(0);

  // drop the one with no course (kept as a to-do otherwise)
  await page.getByRole("button", { name: "Leave out Reflection" }).click();
  await expect(page.getByTestId("pin-headline")).toHaveText("5 things this week. Put them on your sky?");
  await page.getByTestId("pin-save").click();
  await expect(page.getByTestId("pin-done")).toContainText("Added 4 shifts and 1 to-do.");
  expect(await queryAsUser(email, "select 1 from work_shifts")).toHaveLength(4);
  // BIO 110 isn't a course they have, so it is never guessed: a to-do with the course in its title
  expect((await queryAsUser<{ title: string }>(email, "select title from tasks")).map((t) => t.title)).toEqual(["BIO 110: Lab report"]);
  // never a pay rate
  expect(
    (await queryAsUser<{ hourly_rate_cents: number | null }>(email, "select hourly_rate_cents from employers")).every((e) => e.hourly_rate_cents == null),
  ).toBe(true);
  // it counts as one look, and the reading as one document, both through the gate and numbers only
  const rows = await queryAsUser<{ door: string; feature: string }>(email, "select door, feature from ai_usage");
  expect(rows).toEqual([{ door: "screen", feature: "document" }]);

  await page.getByTestId("pin-undo").click();
  await expect(page.getByTestId("pin-done")).toContainText("Took that back.");
  expect(await queryAsUser(email, "select 1 from work_shifts")).toHaveLength(0);
  expect(await queryAsUser(email, "select 1 from tasks")).toHaveLength(0);
});

test("a person who has not allowed AI is not offered a look", async ({ page }) => {
  await signUp(page, "Jordan Lee", { ai: false });
  await page.goto("/jarvis");
  await expect(page.getByTestId("screen-look-open")).toBeDisabled();
});

test.afterAll(async () => {
  await pool.query("select 1");
});
