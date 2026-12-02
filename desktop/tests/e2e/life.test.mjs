// LifeFlow for Mac: the skyling's life. A double-click makes it jump for joy, picking it up makes it surprised and putting it down
// a stretch, and a single click still opens the bubble at once. Under a virtual display:
//   LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... xvfb-run -a node --test desktop/tests/e2e/life.test.mjs
// Needs the web app on LIFEFLOW_URL with the fake model (tests/e2e/fake-openai.mjs). Never a paid model.
import { _electron as electron, chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(here, "../..");
const repo = path.resolve(desktopDir, "..");
const electronPath = createRequire(path.join(desktopDir, "package.json"))("electron");
const BASE = process.env.LIFEFLOW_URL ?? "http://localhost:3190";

const user = JSON.parse(
  execFileSync("npx", ["tsx", "scripts/desktop-seed.ts"], { cwd: repo, env: { ...process.env, DESKTOP_EMAIL: `life-${Date.now()}@example.com` } })
    .toString()
    .trim()
    .split("\n")
    .pop(),
);

const windowAt = async (a, part, ms = 30_000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const w = a.windows().find((x) => x.url().includes(part));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no window with ${part}; have ${a.windows().map((w) => w.url())}`);
};

let app;
let browser;
let sky;

before(async () => {
  browser = await chromium.launch();
  app = await electron.launch({
    executablePath: electronPath,
    args: [desktopDir, "--no-sandbox", "--force-device-scale-factor=2", `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "lf-ud-"))}`],
    env: { ...process.env, LIFEFLOW_URL: BASE, LIFEFLOW_TEST: "1" },
  });
  const connect = await windowAt(app, "connect.html");
  await connect.getByTestId("connect").click();
  const url = await app.evaluate(() => globalThis.__lifeflow.auth.lastConnectUrl.value);
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const links = [];
  page.on("request", (r) => r.url().startsWith("lifeflow://") && links.push(r.url()));
  await page.goto(url);
  await page.waitForURL(/\/login/);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.locator("form button[type=submit]").first().click();
  await page.waitForURL(/\/desktop\/connect/);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Connect" }).click();
  await page.getByText("Done. You can close this tab").waitFor();
  await app.evaluate(
    (_, l) => globalThis.__lifeflow.onLink(l),
    links.find((l) => l.startsWith("lifeflow://auth?code=")),
  );
  await ctx.close();
  sky = await windowAt(app, "/desktop/skyling");
  await sky.getByTestId("desktop-character").waitFor();
  await sky.waitForTimeout(1500);
});
after(async () => {
  await app?.close();
  await browser?.close();
});

// every pose the sprite shows, in order, from now on
const record = () => {
  const el = document.querySelector("[data-testid=desktop-character] .lf-sprite");
  window.__poses = [];
  const note = () => {
    if (window.__poses.at(-1) !== el.dataset.pose) window.__poses.push(el.dataset.pose);
  };
  note();
  new MutationObserver(note).observe(el, { attributes: true, attributeFilter: ["data-pose"] });
};
const poses = () => sky.evaluate(() => window.__poses);
const pose = () => sky.evaluate(() => document.querySelector("[data-testid=desktop-character] .lf-sprite").dataset.pose);
const center = async () => {
  const b = await sky.getByTestId("desktop-character").boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const until = async (fn, ms = 6000, what = "condition") => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 60));
  }
  throw new Error(`timed out waiting for ${what}`);
};

describe("the skyling's life on the desktop", () => {
  it("a single click opens the bubble right away, and a double-click makes it jump for joy without closing it again", async () => {
    await sky.evaluate(record);
    const { x, y } = await center();
    const t0 = Date.now();
    await sky.mouse.click(x, y);
    await sky.getByTestId("desktop-bubble").waitFor({ timeout: 1500 });
    assert.ok(Date.now() - t0 < 1500, "the bubble opens at once");
    assert.equal((await poses()).includes("celebrate"), false, "one click is not a jump");
    await sky.waitForTimeout(600);
    await sky.mouse.click(x, y); // closes
    await sky.getByTestId("desktop-bubble").waitFor({ state: "detached" });
    await sky.waitForTimeout(600);
    // a double-click: the first click opens, the second only plays, so the bubble stays open
    await sky.mouse.dblclick(x, y);
    await until(async () => (await poses()).includes("celebrate"), 3000, "the jump");
    assert.equal(await sky.getByTestId("desktop-bubble").count(), 1);
    // it settles back
    await until(async () => (await pose()) !== "celebrate", 4000, "back on its feet");
    await sky.waitForTimeout(600);
    await sky.mouse.click(x, y); // closes
    await sky.getByTestId("desktop-bubble").waitFor({ state: "detached" });
  });

  it("picked up it looks surprised, put down it stretches", async () => {
    await sky.evaluate(record);
    const { x, y } = await center();
    await sky.mouse.move(x, y);
    await sky.mouse.down();
    for (let i = 1; i <= 6; i++) await sky.mouse.move(x + i * 8, y - i * 4);
    assert.equal(await pose(), "surprised", "held, it is surprised");
    const before = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().includes("/desktop/skyling"))
        .getBounds(),
    );
    await sky.mouse.up();
    await until(async () => (await poses()).includes("stretch"), 3000, "the stretch when put down");
    const after = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().includes("/desktop/skyling"))
        .getBounds(),
    );
    assert.ok(after.x !== before.x || after.y !== before.y, `the window moved with it (${JSON.stringify(before)} to ${JSON.stringify(after)})`);
    assert.equal(await sky.getByTestId("desktop-bubble").count(), 0, "a drag is not a click");
  });
});
