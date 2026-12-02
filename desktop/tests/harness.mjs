// Shared by the box's pictures and e2e (desktop/tests): starts the real shell under a virtual display, connects it to the
// web app on LIFEFLOW_URL (the fake model, the e2e database) as a seeded account, and offers a few waiting helpers.
import { _electron as electron, chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
export const desktopDir = path.resolve(here, "..");
export const repo = path.resolve(desktopDir, "..");
export const BASE = process.env.LIFEFLOW_URL ?? "http://localhost:3190";
const electronPath = createRequire(path.join(desktopDir, "package.json"))("electron");

export const seed = (prefix = "box") =>
  JSON.parse(
    execFileSync("npx", ["tsx", "scripts/desktop-seed.ts"], { cwd: repo, env: { ...process.env, DESKTOP_EMAIL: `${prefix}-${Date.now()}@example.com` } })
      .toString()
      .trim()
      .split("\n")
      .pop(),
  );

export const windowAt = async (a, part, ms = 30_000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const w = a.windows().find((x) => x.url().includes(part) && !x.isClosed());
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no window with ${part}; have ${a.windows().map((w) => w.url())}`);
};
export const until = async (fn, ms = 15_000, what = "condition") => {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`timed out waiting for ${what}`);
};

/** Starts the shell and connects it to `user`. Returns { app, browser }. */
export async function startConnected(user, { extraArgs = [] } = {}) {
  const browser = await chromium.launch();
  const app = await electron.launch({
    executablePath: electronPath,
    args: [
      desktopDir,
      "--no-sandbox",
      "--force-device-scale-factor=2",
      "--use-fake-device-for-media-stream",
      `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "lf-ud-"))}`,
      ...extraArgs,
    ],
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
  await windowAt(app, "/desktop/skyling");
  return { app, browser };
}

/** Shows the day box and waits until its sky is drawn. */
export async function showBox(app) {
  await app.evaluate(() => globalThis.__lifeflow.windows.show("box"));
  const w = await windowAt(app, "/desktop/box");
  await w.waitForSelector("[data-testid=day-clock][data-ready=true]", { timeout: 15_000 });
  await w.waitForTimeout(1800);
  return w;
}
export const hideBox = async (app) => {
  await app.evaluate(() => globalThis.__lifeflow.windows.hide("box"));
  await until(() => !app.windows().some((x) => x.url().includes("/desktop/box") && !x.isClosed()), 10_000, "box closed");
};
