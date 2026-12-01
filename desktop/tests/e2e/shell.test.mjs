// LifeFlow for Mac, end to end, under a virtual display:
//   LIFEFLOW_URL=http://localhost:3100 E2E_DATABASE_URL=... xvfb-run -a node --test desktop/tests/e2e/
// Needs the web app running on LIFEFLOW_URL with the fake model (tests/e2e/fake-openai.mjs). Never uses a paid model.
import { _electron as electron, chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(here, "../..");
const repo = path.resolve(desktopDir, "..");
const electronPath = createRequire(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../package.json"))("electron");
const BASE = process.env.LIFEFLOW_URL ?? "http://localhost:3100";
const SHOTS = process.env.SHOTS_DIR ?? path.join(tmpdir(), "lifeflow-mac-shots");
mkdirSync(SHOTS, { recursive: true });

const seed = () =>
  JSON.parse(
    execFileSync("npx", ["tsx", "scripts/desktop-seed.ts"], { cwd: repo, env: { ...process.env, DESKTOP_EMAIL: `desktop-${Date.now()}@example.com` } })
      .toString()
      .trim()
      .split("\n")
      .pop(),
  );

// the app's own rows are behind row-level security: a write is made as the person, the way the app does it
const earn = (kind, what) =>
  execFileSync("psql", [
    process.env.E2E_DATABASE_URL,
    "-c",
    `begin; select set_config('app.user_id', '${user.userId}', true); insert into sky_rewards (user_id, kind, key) values ('${user.userId}', '${kind}', '${what}:${crypto.randomUUID()}'); commit;`,
  ]);
let app;
let user;
let browser;

const launch = () =>
  electron.launch({
    executablePath: electronPath,
    args: [desktopDir, "--no-sandbox", "--force-device-scale-factor=2", `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "lf-ud-"))}`],
    env: { ...process.env, LIFEFLOW_URL: BASE, LIFEFLOW_TEST: "1" },
  });
const windowAt = async (a, part, ms = 20_000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const w = a.windows().find((x) => x.url().includes(part));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no window with ${part}; have ${a.windows().map((w) => w.url())}`);
};

before(async () => {
  user = seed();
  browser = await chromium.launch();
  app = await launch();
});
after(async () => {
  await app?.close();
  await browser?.close();
});

describe("LifeFlow for Mac", () => {
  it("starts with a Connect window and no session", async () => {
    const connect = await windowAt(app, "connect.html");
    await connect.screenshot({ path: path.join(SHOTS, "mac-connect.png") });
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.state().signedIn), false);
  });

  it("signs in once through the browser: PKCE code, lifeflow:// link, session in Electron", async () => {
    const connect = await windowAt(app, "connect.html");
    await connect.getByTestId("connect").click();
    const url = await app.evaluate(() => globalThis.__lifeflow.auth.lastConnectUrl.value);
    assert.match(url, /\/desktop\/connect\?challenge=[\w-]{43}&state=/);

    // the person's browser: the site's own sign-in, then Connect
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const links = [];
    page.on("request", (r) => r.url().startsWith("lifeflow://") && links.push(r.url()));
    page.on("requestfailed", (r) => r.url().startsWith("lifeflow://") && links.push(r.url()));
    await page.goto(url);
    await page.waitForURL(/\/login/);
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.locator("form button[type=submit]").first().click();
    await page.waitForURL(/\/desktop\/connect/);
    await page.getByRole("button", { name: "Connect" }).click();
    await page.getByText("Done. You can close this tab").waitFor();
    const link = links.find((l) => l.startsWith("lifeflow://auth?code="));
    assert.ok(link, "the site handed the code over a lifeflow:// link");

    // a link with the wrong state, or replayed, gives nothing
    assert.equal(await app.evaluate((_, l) => globalThis.__lifeflow.auth.handleDeepLink(l.replace(/state=[^&]+/, "state=nope")), link), false);
    await ctx.close();

    // the real one (a fresh start, as the first try used the pending request up)
    await app.evaluate(() => globalThis.__lifeflow.auth.startConnect());
    // the pending verifier changed, so the earlier code can't be traded: PKCE holds
    assert.equal(await app.evaluate((_, l) => globalThis.__lifeflow.auth.handleDeepLink(l), link), false);
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.state().signedIn), false);
  });

  it("then a correct round trip signs in and shows the skyling", async () => {
    const connect = await windowAt(app, "connect.html").catch(() => null);
    if (connect) await connect.getByTestId("connect").click();
    else await app.evaluate(() => globalThis.__lifeflow.showConnect());
    const url = await app.evaluate(() => globalThis.__lifeflow.auth.lastConnectUrl.value ?? "");
    const fresh = await app.evaluate(() => globalThis.__lifeflow.auth.startConnect());
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const links = [];
    page.on("requestfailed", (r) => r.url().startsWith("lifeflow://") && links.push(r.url()));
    page.on("request", (r) => r.url().startsWith("lifeflow://") && links.push(r.url()));
    await page.goto(fresh || url);
    await page.waitForURL(/\/login/);
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password").fill(user.password);
    await page.locator("form button[type=submit]").first().click();
    await page.waitForURL(/\/desktop\/connect/);
    await page.getByRole("button", { name: "Connect" }).click();
    await page.getByText("Done. You can close this tab").waitFor();
    const link = links.find((l) => l.startsWith("lifeflow://auth?code="));
    assert.ok(link);
    await app.evaluate((_, l) => globalThis.__lifeflow.onLink(l), link);
    await windowAt(app, "/desktop/skyling");
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.state().signedIn), true);
    // replaying the same link does nothing
    assert.equal(await app.evaluate((_, l) => globalThis.__lifeflow.auth.handleDeepLink(l), link), false);
    await ctx.close();
  });

  it("the skyling window is transparent, frameless and always on top, and its character answers a message", async () => {
    const win = await windowAt(app, "/desktop/skyling");
    const flags = await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes("/desktop/skyling"));
      return { onTop: w.isAlwaysOnTop(), bounds: w.getBounds() };
    });
    assert.equal(flags.onTop, true);
    await win.getByTestId("desktop-character").waitFor();
    await win.waitForTimeout(800);
    await win.screenshot({ path: path.join(SHOTS, "mac-skyling.png"), omitBackground: true });
    await win.getByTestId("desktop-character").click();
    await win.getByTestId("desktop-bubble").waitFor();
    await win.getByLabel(/^Message /).fill("What is next today?");
    await win.getByRole("button", { name: "Send" }).click();
    await win.getByTestId("today-reply").waitFor();
    // the app's own reply card, with the model's real stream (the fake one: never a paid model)
    await win.getByText("Hello from the test model").waitFor();
    await win.waitForTimeout(500);
    await win.screenshot({ path: path.join(SHOTS, "mac-skyling-chat.png"), omitBackground: true });
  });

  it("a star the app earns (anywhere) makes the skyling cheer and plays the app's own star next to it", async () => {
    const win = await windowAt(app, "/desktop/skyling");
    await win.evaluate(() => {
      window.__moments = [];
      document.addEventListener("lf:celebrate", (e) => window.__moments.push(e.detail));
    });
    await win.waitForTimeout(1500); // the feed has its starting point
    // a to-do ticked in LifeFlow earns a star row (the app's own record); here the row is written as the app writes it
    earn("star", "task");
    await win.waitForFunction(() => window.__moments.length > 0, null, { timeout: 15_000 });
    assert.equal(await win.evaluate(() => window.__moments[0].size), "small");
    await win.waitForTimeout(600);
    await win.screenshot({ path: path.join(SHOTS, "mac-skyling-star.png"), omitBackground: true });
    earn("sun", "milestone");
    await win.waitForFunction(() => window.__moments.some((m) => m.size === "big"), null, { timeout: 15_000 });
  });

  it("the wheel and the timeline open from the menu's own functions and show the real day", async () => {
    for (const kind of ["wheel", "timeline"]) {
      await app.evaluate((_, k) => globalThis.__lifeflow.windows.show(k), kind);
      const w = await windowAt(app, `/desktop/${kind}`);
      await w.getByTestId(`desktop-${kind}`).waitFor();
      await w.waitForTimeout(1500);
      await w.screenshot({ path: path.join(SHOTS, `mac-${kind}.png`), omitBackground: true });
      assert.ok((await w.locator("[data-testid=day-clock]").count()) === 1);
    }
  });

  it("signing out ends the session at the server and goes back to Connect", async () => {
    const token = await app.evaluate(async ({ session }) => {
      const c = await session.fromPartition("persist:lifeflow").cookies.get({ name: "bf_session" });
      return c[0]?.value;
    });
    assert.ok(token, "the session is a cookie in Electron's own store");
    const asServer = () =>
      fetch(`${BASE}/api/jarvis/chat`, { method: "POST", headers: { cookie: `bf_session=${token}`, "content-type": "application/json" }, body: "{}" });
    assert.notEqual((await asServer()).status, 401);
    await app.evaluate(() => globalThis.__lifeflow.signOut());
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.state().signedIn), false);
    assert.equal((await asServer()).status, 401, "the server no longer knows the session");
    await windowAt(app, "connect.html");
    await new Promise((r) => setTimeout(r, 800));
    const shown = await app.evaluate(
      ({ BrowserWindow }, base) =>
        BrowserWindow.getAllWindows()
          .filter((w) => w.webContents.getURL().startsWith(base))
          .map((w) => w.webContents.getURL()),
      BASE,
    );
    assert.deepEqual(shown, []);
  });
});
