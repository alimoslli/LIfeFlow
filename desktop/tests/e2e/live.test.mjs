// LifeFlow for Mac: seamless widgets, ticking and opening from them, live voice. Under a virtual display:
//   LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... xvfb-run -a node --test desktop/tests/e2e/live.test.mjs
// Needs the web app on LIFEFLOW_URL with the fake model (tests/e2e/fake-openai.mjs). Never a paid model, never a real call:
// the realtime transport is the scripted stand-in in desktop/tests/fake-realtime.js; the page, the server and the records are real.
import { _electron as electron, chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { PNG } from "pngjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(here, "../..");
const repo = path.resolve(desktopDir, "..");
const electronPath = createRequire(path.join(desktopDir, "package.json"))("electron");
const BASE = process.env.LIFEFLOW_URL ?? "http://localhost:3190";
const DB = process.env.E2E_DATABASE_URL;
const SHOTS = process.env.SHOTS_DIR ?? path.join(tmpdir(), "lifeflow-mac-shots");
mkdirSync(SHOTS, { recursive: true });
const FAKE_REALTIME = readFileSync(path.join(desktopDir, "tests/fake-realtime.js"), "utf8");

const seed = () =>
  JSON.parse(
    execFileSync("npx", ["tsx", "scripts/desktop-seed.ts"], { cwd: repo, env: { ...process.env, DESKTOP_EMAIL: `live-${Date.now()}@example.com` } })
      .toString()
      .trim()
      .split("\n")
      .pop(),
  );
let user;
// the app's rows are behind row-level security: read them as the person, the way the app does
const rows = (query) =>
  execFileSync("psql", [DB, "-At", "-c", `begin; select set_config('app.user_id', '${user.userId}', true); ${query}; commit;`])
    .toString()
    .split("\n")
    .filter((l) => l && !/^(BEGIN|COMMIT|set_config|[0-9a-f-]{36}$)/.test(l) && l !== user.userId);

const windowAt = async (a, part, ms = 30_000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const w = a.windows().find((x) => x.url().includes(part));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no window with ${part}; have ${a.windows().map((w) => w.url())}`);
};
const until = async (fn, ms = 15_000, what = "condition") => {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`timed out waiting for ${what}`);
};

let app;
let browser;
let appPage; // the person's browser, signed in to the same account

async function signIn(a, b) {
  const connect = await windowAt(a, "connect.html");
  await connect.getByTestId("connect").click();
  const url = await a.evaluate(() => globalThis.__lifeflow.auth.lastConnectUrl.value);
  const ctx = await b.newContext();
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
  await a.evaluate(
    (_, l) => globalThis.__lifeflow.onLink(l),
    links.find((l) => l.startsWith("lifeflow://auth?code=")),
  );
  await ctx.close();
}

before(async () => {
  user = seed();
  browser = await chromium.launch();
  app = await electron.launch({
    executablePath: electronPath,
    // a fake microphone device, but NOT the auto-accept flag: the shell's own permission handler is what decides
    args: [
      desktopDir,
      "--no-sandbox",
      "--force-device-scale-factor=2",
      "--use-fake-device-for-media-stream",
      `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "lf-ud-"))}`,
    ],
    env: { ...process.env, LIFEFLOW_URL: BASE, LIFEFLOW_TEST: "1" },
  });
  await signIn(app, browser);
  await windowAt(app, "/desktop/skyling");
  // the person's browser, same account
  appPage = await (await browser.newContext()).newPage();
  await appPage.goto(`${BASE}/login`);
  await appPage.getByLabel("Email").fill(user.email);
  await appPage.getByLabel("Password").fill(user.password);
  await appPage.locator("form button[type=submit]").first().click();
  await appPage.waitForURL((u) => !u.pathname.startsWith("/login"));
  // what the shell opens in the person's browser is recorded, not opened
  await app.evaluate(({ shell }) => {
    globalThis.__opened = [];
    shell.openExternal = (u) => (globalThis.__opened.push(u), Promise.resolve());
  });
});
after(async () => {
  await app?.close();
  await browser?.close();
});

const boxPage = () => windowAt(app, "/desktop/box");
const show = async () => {
  await app.evaluate(() => globalThis.__lifeflow.windows.show("box"));
  const w = await boxPage();
  await w.waitForSelector("[data-testid=day-clock][data-ready=true]", { timeout: 15_000 });
  await w.waitForTimeout(1800);
  return w;
};
const hide = async (kind = "box") => {
  await app.evaluate((_, k) => globalThis.__lifeflow.windows.hide(k), kind);
  // until the closed window is gone from the app's list, so the next show() finds the new one
  await until(() => !app.windows().some((x) => x.url().includes(`/desktop/${kind}`) && !x.isClosed()), 10_000, `${kind} closed`);
};
// the wheel pours into the line on a tap, as on Today
const openLine = async (w) => {
  await w.locator("[data-dc=hit]").click({ position: { x: 180, y: 120 } });
  await w.waitForSelector(".dc[data-state=timeline]", { timeout: 15_000 });
  await w.waitForTimeout(1500);
};
const boxBounds = () =>
  app.evaluate(
    ({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((x) => x.webContents.getURL().includes("/desktop/box"))
        ?.getBounds() ?? null,
  );
const popups = () => app.evaluate(() => globalThis.__menuPopups ?? 0);

describe("the first connection: calm by default", () => {
  it("after the first Connect only the skyling is up (no wheel, no timeline, no box), kept on top, starting at login, and it says once how to bring the box in", async () => {
    const sky = await windowAt(app, "/desktop/skyling");
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.windows.isShown("box")), false);
    assert.equal(
      app.windows().some((w) => /\/desktop\/(box|wheel|timeline)/.test(w.url())),
      false,
      "nothing but the skyling is on the screen",
    );
    const p = await app.evaluate(() => globalThis.__lifeflow.prefs.read());
    assert.equal(p.skyling, true);
    assert.equal(p.box, false);
    assert.equal(p.keepOnTop, true);
    assert.equal(p.wantLogin, true, "start at login is on for a new install");
    await sky.getByTestId("desktop-hint").waitFor({ timeout: 15_000 });
    assert.match(await sky.getByTestId("desktop-hint").innerText(), /Right-click me to bring in your day box/);
    // said once: a new load of the skyling's page has no hint
    await sky.reload();
    await sky.getByTestId("desktop-character").waitFor();
    await sky.waitForTimeout(2500);
    assert.equal(await sky.getByTestId("desktop-hint").count(), 0, "not said again");
  });

  it("a right-click on the skyling opens the same menu as the menu bar's sun, and doesn't open the bubble", async () => {
    const sky = await windowAt(app, "/desktop/skyling");
    const before = await popups();
    await sky.getByTestId("desktop-character").click({ button: "right" });
    await until(async () => (await popups()) === before + 1, 5000, "the menu");
    assert.equal(await sky.getByTestId("desktop-bubble").count(), 0, "a right-click is not a tap");
    const labels = await app.evaluate(() =>
      globalThis.__lifeflow
        .menu()
        .items.map((i) => i.label)
        .filter(Boolean),
    );
    for (const want of ["Show skyling", "Show my day box", "Open LifeFlow", "Start at login", "Sign out"])
      assert.ok(labels.includes(want), `${want} in ${labels}`);
    assert.ok(
      labels.some((l) => /^Keep .+ on top$/.test(l)),
      `"Keep <name> on top" in ${labels}`,
    );
    assert.ok(
      labels.some((l) => /^Talk to /.test(l)),
      `Talk to in ${labels}`,
    );
    assert.ok(labels.includes("Quit LifeFlow (the skyling and your day box go away until you open it again)"), `Quit says what it does: ${labels}`);
    assert.equal(labels.includes("Wheel") || labels.includes("Timeline"), false, "no separate wheel or timeline");
  });
});

describe("how the windows sit", () => {
  it('the skyling floats above other apps, the box is an ordinary window, and "Keep on top" switches the skyling both ways (remembered)', async () => {
    const w = await show();
    const level = (part) =>
      app.evaluate(
        ({ BrowserWindow }, p) =>
          BrowserWindow.getAllWindows()
            .find((x) => x.webContents.getURL().includes(p))
            .isAlwaysOnTop(),
        part,
      );
    assert.equal(await level("/desktop/skyling"), true, "the companion stays on top by default");
    assert.equal(await level("/desktop/box"), false, "the box sits like a widget: other apps cover it");
    // the right-click menu's own switch
    await app.evaluate(() =>
      globalThis.__lifeflow
        .menu()
        .items.find((i) => /^Keep .+ on top$/.test(i.label))
        .click(),
    );
    assert.equal(await level("/desktop/skyling"), false, "off: other apps cover the skyling too");
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.prefs.read().keepOnTop), false);
    // the menu's checkbox follows it
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.menu().items.find((i) => /^Keep .+ on top$/.test(i.label)).checked), false);
    // and the Settings door's link puts it back
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.applyShowLink("lifeflow://show?top=1")), true);
    assert.equal(await level("/desktop/skyling"), true);
    assert.equal(await level("/desktop/box"), false, "the box is still an ordinary window");
    void w;
    await hide("box");
  });
});

describe("finding LifeFlow without the menu bar's sun", () => {
  it("opening LifeFlow again (activate, or a second launch) brings back what is set to show, and always the skyling, and opens the menu", async () => {
    for (const how of ["activate", "second-instance"]) {
      // the box is on and both windows are gone (closed without being turned off): they come back
      await app.evaluate(() => {
        globalThis.__lifeflow.windows.show("box");
        globalThis.__lifeflow.windows.closeAll();
      });
      await until(() => !app.windows().some((x) => /\/desktop\/(skyling|box)/.test(x.url()) && !x.isClosed()), 10_000, "both closed");
      const before = await popups();
      await app.evaluate(({ app: a }, h) => (h === "activate" ? a.emit("activate") : a.emit("second-instance", {}, ["LifeFlow"], "/")), how);
      await windowAt(app, "/desktop/skyling");
      await windowAt(app, "/desktop/box");
      await until(async () => (await popups()) === before + 1, 5000, `the menu after ${how}`);
      // the person turned both off: opening LifeFlow again still brings the skyling, and not the box they put away
      await app.evaluate(() => {
        globalThis.__lifeflow.windows.hide("box");
        globalThis.__lifeflow.windows.hide("skyling");
      });
      await until(() => !app.windows().some((x) => /\/desktop\/(skyling|box)/.test(x.url()) && !x.isClosed()), 10_000, "both off");
      await app.evaluate(({ app: a }, h) => (h === "activate" ? a.emit("activate") : a.emit("second-instance", {}, ["LifeFlow"], "/")), how);
      await windowAt(app, "/desktop/skyling");
      assert.equal(await app.evaluate(() => globalThis.__lifeflow.windows.isShown("box")), false, "the box stays off when it was turned off");
    }
    await hide("box").catch(() => {});
  });

  it("closing the box hides it and says once, in plain words, how to bring it back; the Settings link, the menu and the right-click bring it back", async () => {
    const w = await show();
    const notes = () => app.evaluate(() => globalThis.__hiddenNotes ?? 0);
    const before = await notes();
    await w.getByRole("button", { name: "Hide my day box" }).click();
    await until(async () => !(await app.evaluate(() => globalThis.__lifeflow.windows.isShown("box"))), 10_000, "the box hidden");
    assert.equal(await notes(), before + 1, "told once");
    // a second close says nothing more
    const w2 = await show();
    await w2.getByRole("button", { name: "Hide my day box" }).click();
    await until(async () => !(await app.evaluate(() => globalThis.__lifeflow.windows.isShown("box"))), 10_000, "hidden again");
    assert.equal(await notes(), before + 1, "said once, not every time");
    // the Settings door's link brings it back
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.applyShowLink("lifeflow://show?box=1")), true);
    await boxPage();
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.windows.isShown("box")), true);
    // the right-click menu (the same as the sun) toggles it both ways
    const toggle = () =>
      app.evaluate(() =>
        globalThis.__lifeflow
          .menu()
          .items.find((i) => i.label === "Show my day box")
          .click(),
      );
    await toggle();
    await until(async () => !(await app.evaluate(() => globalThis.__lifeflow.windows.isShown("box"))), 10_000, "hidden from the menu");
    await toggle();
    await boxPage();
    await hide("box");
  });

  it("a show link from the Settings door shows and hides the two windows and sets keep-on-top; anything but exact known values does nothing", async () => {
    const shown = (k) => app.evaluate((_, kind) => globalThis.__lifeflow.windows.isShown(kind), k);
    const link = (u) => app.evaluate((_, l) => globalThis.__lifeflow.onLink(l), u);
    assert.equal(await link("lifeflow://show?box=1&top=0"), true);
    await boxPage();
    assert.equal(await shown("box"), true);
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.prefs.read().keepOnTop), false);
    assert.equal(await link("lifeflow://show?skyling=0&top=1"), true);
    await until(async () => !(await shown("skyling")), 10_000, "the skyling hidden by the link");
    assert.equal(await link("lifeflow://show?skyling=1"), true);
    await windowAt(app, "/desktop/skyling");
    // refused: wrong values, an unknown host, a path, a page or address smuggled in
    const urlsBefore = app
      .windows()
      .map((x) => x.url())
      .sort();
    for (const bad of ["lifeflow://show?box=2", "lifeflow://show?box=true", "lifeflow://show?box=0&box=1", "lifeflow://show/x?box=0", "lifeflow://other?box=0"])
      assert.notEqual(await link(bad), true, bad);
    assert.equal(await shown("box"), true, "none of those changed anything");
    // an unknown extra name is ignored, and no window is ever navigated by a link
    assert.equal(await link("lifeflow://show?box=1&url=https://evil.example&go=/login"), true);
    await new Promise((r) => setTimeout(r, 500));
    assert.deepEqual(
      app
        .windows()
        .map((x) => x.url())
        .sort(),
      urlsBefore,
    );
    await hide("box");
  });
});

describe("the box moves only under a press and drag", () => {
  it("a hover and a scroll over the closed wheel turn nothing; a press and drag turns it, and Back to now returns it", async () => {
    const w = await show();
    const turned = () => w.evaluate(() => !document.querySelector("[data-dc=back]").hidden);
    assert.equal(await turned(), false);
    // the pointer passes over it, and a trackpad and a mouse wheel scroll past it: nothing turns
    for (let i = 0; i <= 30; i++) await w.mouse.move(40 + i * 9, 80 + ((i * 11) % 160));
    await w.mouse.wheel(500, 0);
    await w.mouse.wheel(0, 400);
    await w.mouse.wheel(-300, 80);
    await w.waitForTimeout(900);
    assert.equal(await turned(), false, "a hover or a scroll never turns the wheel");
    // a press and drag does
    await w.mouse.move(260, 150);
    await w.mouse.down();
    await w.mouse.move(110, 150, { steps: 14 });
    await w.mouse.up();
    await w.waitForTimeout(900);
    assert.equal(await turned(), true, "a press and drag turns it");
    await w.screenshot({ path: path.join(SHOTS, "live-box-turned.png"), omitBackground: true });
    await w.getByRole("button", { name: "Back to now" }).click();
    await w.waitForFunction(() => document.querySelector("[data-dc=back]").hidden, null, { timeout: 5000 });
    await hide("box");
  });

  it("a hover and a scroll over the open line slide nothing; a press and drag slides it", async () => {
    const w = await show();
    await openLine(w);
    const at = () => w.evaluate(() => document.querySelector("[data-dc=trackWrap]").scrollLeft);
    // the tap that opened it counted as a click, which wakes the sideways swipe; it goes quiet again a few seconds after the pointer leaves
    await w.evaluate(() => document.documentElement.dispatchEvent(new MouseEvent("mouseleave")));
    await w.waitForTimeout(4600);
    const start = await at();
    for (let i = 0; i <= 30; i++) await w.mouse.move(30 + i * 10, 90 + ((i * 13) % 200));
    await w.mouse.wheel(600, 0);
    await w.mouse.wheel(0, 500);
    await w.mouse.wheel(-400, -100);
    await w.waitForTimeout(1200);
    assert.equal(await at(), start, "a hover or a scroll never slides the line");
    // press on an empty bit of the line and drag
    await w.mouse.move(300, 170);
    await w.mouse.down();
    await w.mouse.move(120, 170, { steps: 12 });
    await w.mouse.up();
    await w.waitForTimeout(1200);
    assert.notEqual(await at(), start, "a press and drag slides it");
    await hide("box");
  });
});

describe("a pin or an edit never draws a sheet inside the box", () => {
  it("there is no pin sheet in the box, Edit opens LifeFlow, and everything in the window stays inside it", async () => {
    const w = await show();
    await openLine(w);
    const sheets = () => w.evaluate(() => document.querySelectorAll('[role="dialog"], dialog, .lf-sheet, [data-sheet]').length);
    // "Pin something" is not in the box at all (its sheet would not fit): pinning is in LifeFlow
    assert.equal(await w.getByRole("button", { name: /Pin/ }).count(), 0, "no pin button in the box");
    assert.equal(await sheets(), 0, "no sheet in the box");
    // a tap on an empty spot of the line pins nothing and opens nothing (no sheet would fit)
    const opened = await app.evaluate(() => globalThis.__opened.length);
    await w.mouse.click(330, 300);
    await w.waitForTimeout(700);
    assert.equal(await sheets(), 0, "still no sheet");
    assert.equal(await app.evaluate(() => globalThis.__opened.length), opened);
    // a stop's card: its Edit goes to LifeFlow, and the card and everything else sit inside the window
    const stop = w.locator(".dc-node", { hasText: "Stats" }).first();
    await stop.click();
    await w.locator(".dc-detail .dc-d-open").first().waitFor({ timeout: 10_000 });
    await w.waitForTimeout(500);
    const outside = await w.evaluate(() => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      return [...document.querySelectorAll("main .dc-detail, main .dc-detail *, main .dc-pinbar, main .dc-pinbar *, main .dc-tiles *")]
        .filter((el) => {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return (
            r.width &&
            r.height &&
            cs.visibility !== "hidden" &&
            cs.display !== "none" &&
            (r.left < -0.5 || r.top < -0.5 || r.right > W + 0.5 || r.bottom > H + 0.5)
          );
        })
        .map((el) => el.className.toString().slice(0, 30));
    });
    assert.deepEqual(outside, [], "the card and the pin bar sit inside the window");
    await w.screenshot({ path: path.join(SHOTS, "live-box-card.png"), omitBackground: true });
    const edit = w.locator(".dc-detail .dc-d-edit");
    if (await edit.count()) {
      await edit.click();
      assert.equal(await sheets(), 0, "Edit draws no sheet in the box");
      assert.match(await until(() => app.evaluate(() => globalThis.__opened.at(-1)), 5000), /^https?:/);
    }
    await hide("box");
  });
});

describe("it costs nothing while nobody is looking", () => {
  it("no element in the box or the skyling has a backdrop-filter", async () => {
    const w = await show();
    const sky = await windowAt(app, "/desktop/skyling");
    await sky.getByTestId("desktop-character").click();
    await sky.getByTestId("desktop-bubble").waitFor();
    for (const page of [w, sky]) {
      const blurred = await page.evaluate(() =>
        [...document.querySelectorAll("*")]
          .filter((el) => {
            const cs = getComputedStyle(el);
            return (cs.backdropFilter && cs.backdropFilter !== "none") || (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== "none");
          })
          .map((el) => el.className.toString().slice(0, 40)),
      );
      assert.deepEqual(blurred, [], "no backdrop-filter in a transparent window");
    }
    await sky.getByTestId("desktop-character").click();
    await hide("box");
  });

  it("an untouched box holds every animation still and wakes when the pointer comes", async () => {
    const w = await show();
    // a window in the background has no focus (the test display has no window manager to take it away)
    await w.evaluate(() => {
      document.hasFocus = () => false;
      window.dispatchEvent(new Event("blur"));
    });
    const running = () => w.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
    // the sky is moving while it is looked at
    await w.mouse.move(100, 100);
    await w.waitForTimeout(300);
    assert.equal(await w.evaluate(() => document.documentElement.hasAttribute("data-lf-idle")), false);
    // a few seconds with nobody there
    await w.mouse.move(-5, -5).catch(() => {});
    await w.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent("pointerleave")));
    await w.waitForFunction(() => document.documentElement.hasAttribute("data-lf-idle"), null, { timeout: 15_000 });
    await w.waitForTimeout(300);
    assert.equal(await running(), 0, "every animation is paused while idle");
    // touched: it is awake again
    await w.mouse.move(120, 130);
    await w.waitForFunction(() => !document.documentElement.hasAttribute("data-lf-idle"), null, { timeout: 5000 });
    await hide("box");
  });
});

describe("the page is the widget", () => {
  it("the box: the sky fills the window edge to edge, one corner radius, no card or frame inside", async () => {
    const w = await show();
    const measure = () =>
      w.evaluate(() => {
        const W = window.innerWidth;
        const H = window.innerHeight;
        const r = (el) => {
          const b = el.getBoundingClientRect();
          return [b.left, b.top, b.right, b.bottom].map((n) => Math.round(n * 100) / 100);
        };
        const main = document.querySelector("main.lf-desk-window");
        const visible = (el) => {
          const cs = getComputedStyle(el);
          return cs.visibility !== "hidden" && Number(cs.opacity) > 0.5 && el.getBoundingClientRect().width > 0;
        };
        const surface = [...document.querySelectorAll(".dc-trackwrap, .dc-skybg")].find(visible);
        const cs = (el) => {
          const c = getComputedStyle(el);
          return { radius: c.borderTopLeftRadius, shadow: c.boxShadow };
        };
        const cards = [...main.querySelectorAll(".dc-skybg, .dc-trackwrap, .dc-dome, .dc-hit, .dc-body, .lf-desk-body")]
          .map((el) => ({ cls: el.className.toString().slice(0, 30), ...cs(el) }))
          .filter((c) => (c.radius !== "0px" && !c.cls.includes("dc-hit")) || (c.shadow !== "none" && c.shadow !== ""));
        return { W, H, main: r(main), mainRadius: cs(main).radius, surface: surface ? r(surface) : null, surfaceStyle: surface ? cs(surface) : null, cards };
      });
    for (const state of ["wheel", "line"]) {
      if (state === "line") await openLine(w);
      const m = await measure();
      assert.deepEqual(m.main, [0, 0, m.W, m.H], `${state}: the page's window fills the real window exactly`);
      assert.equal(m.mainRadius, "20px", "the one corner radius");
      assert.ok(m.surface, `${state}: there is a sky or a line`);
      assert.equal(m.surface[0], 0, "no gap at the left edge");
      assert.ok(Math.abs(m.surface[2] - m.W) < 0.02, "no gap at the right edge");
      assert.equal(m.surface[1], 0, "no gap at the top edge");
      if (state === "line") assert.equal(m.surface[3], m.H, "no gap at the bottom edge");
      assert.equal(m.surfaceStyle.radius, "0px", "the sky has no corners of its own");
      assert.equal(m.surfaceStyle.shadow, "none", "the sky has no shadow of its own");
      assert.deepEqual(m.cards, [], "no inner card or frame");
      const png = PNG.sync.read(await w.screenshot({ omitBackground: true }));
      const px = (x, y) => png.data[(y * png.width + x) * 4 + 3];
      const s = png.width / m.W;
      for (const x of [0.3, 0.5, 0.7]) {
        assert.equal(px(Math.floor(m.W * x * s), 0), 255, "top edge opaque");
        assert.equal(px(Math.floor(m.W * x * s), png.height - 1), 255, "bottom edge opaque");
      }
      for (const y of [0.3, 0.5, 0.7]) {
        assert.equal(px(0, Math.floor(m.H * y * s)), 255, "left edge opaque");
        assert.equal(px(png.width - 1, Math.floor(m.H * y * s)), 255, "right edge opaque");
      }
      assert.equal(px(0, 0), 0, "the corner is rounded off");
      assert.equal(px(Math.round(4 * s), Math.round(4 * s)), 0, "still outside the 20 pt arc at 4 pt");
      assert.equal(px(Math.round(7 * s), Math.round(7 * s)), 255, "inside the arc at 7 pt");
    }
    await hide("box");
  });
});

describe("the box works with the same account", () => {
  it("a stop opens as the app's own card, and its Open goes to LifeFlow in the browser", async () => {
    const w = await show();
    await openLine(w);
    await w.locator(".dc-node", { hasText: "Stats" }).first().click();
    const card = w.locator(".dc-detail");
    await card.getByText("Stats").first().waitFor({ timeout: 10_000 });
    assert.ok(await card.locator(".dc-d-open").count(), "the card has its Open button");
    await card.locator(".dc-d-open").click();
    const opened = await until(() => app.evaluate(() => globalThis.__opened.at(-1)), 5000, "the stop in the browser");
    assert.ok(opened.startsWith(BASE), opened);
    assert.doesNotMatch(opened, /desktop/);
    await w.screenshot({ path: path.join(SHOTS, "live-stop-card.png"), omitBackground: true });
    // "Open in LifeFlow" at the foot of the closed wheel opens LifeFlow in the browser
    await hide("box");
    const w2 = await show();
    await w2.getByRole("button", { name: "Open in LifeFlow" }).click();
    assert.ok((await until(() => app.evaluate(() => globalThis.__opened.at(-1)), 5000)).startsWith(BASE));
    await hide("box");
  });

  it("ticking a to-do on its card saves it (with its star), offers Undo, and the app sees it", async () => {
    const w = await show();
    await openLine(w);
    const before = rows("select status from tasks where title = 'Lab report'");
    assert.deepEqual(before, ["todo"]);
    await w.locator(".dc-node", { hasText: "Lab report" }).first().click();
    await w.locator(".dc-detail .dc-d-done").click();
    await until(() => rows("select status from tasks where title = 'Lab report'")[0] === "done", 10_000, "the to-do done on the server");
    await until(() => rows("select count(*) from sky_rewards where key like 'task:%'")[0] === "1", 10_000, "its star");
    await appPage.goto(`${BASE}/tasks`);
    await appPage.waitForLoadState("networkidle");
    assert.ok((await appPage.locator("main").innerText()).includes("Email advisor"), "the other to-do is still open in the app");
    await w.getByRole("button", { name: "Undo" }).click();
    await until(() => rows("select status from tasks where title = 'Lab report'")[0] === "todo", 10_000, "Undo");
    await until(() => rows("select count(*) from sky_rewards where key like 'task:%'")[0] === "0", 10_000, "its star taken back");
    await hide("box");
  });

  it("a change made in the app shows in the box within a few seconds", async () => {
    const w = await show();
    await openLine(w);
    const lab = w.locator(".dc-node", { hasText: "Lab report" }).first();
    await lab.waitFor();
    const doneClass = async () => (await w.locator(".dc-node", { hasText: "Lab report" }).first().getAttribute("class")) ?? "";
    assert.doesNotMatch(await doneClass(), /dc-fin/);
    await appPage.goto(`${BASE}/tasks`);
    await appPage.waitForLoadState("networkidle");
    await appPage.getByLabel('Mark "Lab report" done').first().click();
    await until(() => rows("select status from tasks where title = 'Lab report'")[0] === "done", 10_000, "done in the app");
    await until(async () => /dc-fin/.test(await doneClass()), 14_000, "done in the box");
    await hide("box");
  });
});

describe("the shortcut", () => {
  it("the shortcut Option-Command-L is registered, pops the same menu, and is released when the app quits", async () => {
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.shortcutOn()), true, "registered (or the keys are taken, which would need another choice)");
    const before = await popups();
    await app.evaluate(() => globalThis.__lifeflow.onShortcut());
    assert.equal(await popups(), before + 1);
    // released on quit: the handler is wired to will-quit, which unregisters every shortcut
    await app.evaluate(({ app: a, globalShortcut }) => {
      a.emit("will-quit", { preventDefault() {} });
      globalThis.__stillOn = globalShortcut.isRegistered("Alt+CommandOrControl+L");
    });
    assert.equal(await app.evaluate(() => globalThis.__stillOn), false);
    // and put back for whoever runs next in this app
    await app.evaluate(({ globalShortcut }) => globalShortcut.register("Alt+CommandOrControl+L", globalThis.__lifeflow.onShortcut));
  });
});

const record = () => {
  // every pose/frame the skyling's sprite shows, in order
  const el = document.querySelector("[data-testid=desktop-character] .lf-sprite");
  window.__poses = [];
  const note = () => {
    const k = `${el.dataset.pose}:${el.dataset.frame}`;
    if (window.__poses.at(-1) !== k) window.__poses.push(k);
  };
  note();
  new MutationObserver(note).observe(el, { attributes: true, attributeFilter: ["data-pose", "data-frame"] });
};
const poses = (w) => w.evaluate(() => window.__poses);
// a made-up screen picture (grey, one blue block) for the shell to "capture" under test: nothing real
function fixtureShot() {
  const png = new PNG({ width: 2880, height: 1800 });
  for (let y = 0; y < 1800; y++)
    for (let x = 0; x < 2880; x++) {
      const i = (y * 2880 + x) * 4;
      const blue = x > 600 && x < 1600 && y > 500 && y < 1200;
      png.data[i] = blue ? 30 : 200;
      png.data[i + 1] = blue ? 90 : 200;
      png.data[i + 2] = blue ? 200 : 200;
      png.data[i + 3] = 255;
    }
  return PNG.sync.write(png);
}
// every caption line the bubble shows, in order (who it is from, its words, how many lines tall), to prove one line at a time
const captionLog = () => {
  window.__captions = [];
  const take = () => {
    const p = document.querySelector("[data-testid=desktop-caption]");
    if (!p) return;
    const key = `${p.dataset.who}|${p.textContent}`;
    if (window.__captions.at(-1)?.key === key) return;
    const lh = parseFloat(getComputedStyle(p).lineHeight) || 20;
    window.__captions.push({
      key,
      who: p.dataset.who,
      text: p.textContent,
      lines: Math.round(p.getBoundingClientRect().height / lh),
      count: document.querySelectorAll("[data-testid=desktop-caption]").length,
    });
  };
  new MutationObserver(take).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["data-who"] });
};

describe("live voice", () => {
  let sky;
  before(async () => {
    sky = await windowAt(app, "/desktop/skyling");
    await sky.addInitScript(FAKE_REALTIME);
    await sky.reload();
    await sky.getByTestId("desktop-character").waitFor();
    await sky.waitForTimeout(1500);
  });

  it("the microphone is refused until the mic is tapped, and then only for audio", async () => {
    const asks = (c) =>
      sky.evaluate(
        (c) =>
          navigator.mediaDevices.getUserMedia(c).then(
            (s) => (s.getTracks().forEach((t) => t.stop()), "granted"),
            (e) => e.name,
          ),
        c,
      );
    assert.equal(await asks({ audio: true }), "NotAllowedError", "no tap, no microphone");
    assert.equal(await sky.evaluate(() => Notification.requestPermission()), "denied");
    // the bridge arms it, as the mic button does; a camera is still refused, and a window that isn't the skyling's can't arm it
    assert.equal((await sky.evaluate(() => window.lifeflowDesktop.armMic())).ok, true);
    assert.equal(await asks({ audio: true, video: true }), "NotAllowedError", "never the camera");
    // (Chromium stops a camera request on the page's own policy before the shell is even asked, so the tap is still there)
    assert.equal(await asks({ audio: true }), "granted");
    assert.equal(await asks({ audio: true }), "NotAllowedError", "once per tap");
    const other = await show();
    assert.equal((await other.evaluate(() => window.lifeflowDesktop.armMic())).ok, false, "only the skyling's page can arm the microphone");
    await hide("box");
  });

  const talk = async (script, via = "mic") => {
    // testing allows 2 voice calls a day: this suite makes more, so each starts from this person's counters at zero (their own keys only)
    execFileSync("psql", [DB, "-c", `delete from ai_budgets where key like 'u:${user.userId}:%vcalls%' or key like 'u:${user.userId}:%vsecs%'`]);
    // and the app's own 4-calls-a-minute counter for this person only (the real limit is untouched)
    execFileSync("psql", [DB, "-c", `delete from rate_limit_buckets where key like 'voice:%:${user.userId}'`]);
    await sky.evaluate((s) => (window.__fakeVoiceScript = s), script);
    await sky.evaluate(record);
    await sky.evaluate(captionLog);
    if (via === "mic") {
      if (!(await sky.getByTestId("desktop-bubble").count())) await sky.getByTestId("desktop-character").click();
      await sky.getByTestId("desktop-mic").click();
    } else {
      await app.evaluate(() =>
        globalThis.__lifeflow
          .menu()
          .items.find((i) => i.label === "Talk to Ray")
          .click(),
      );
    }
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ timeout: 15_000 });
  };

  it("from the bubble's mic: it listens, thinks, talks with its mouth following the voice, shows captions, and its tool lands with Undo", async () => {
    await talk({ callId: `call_${Date.now()}`, args: { tasks: [{ title: "Call the dentist" }] } });
    // the call bar's words always fit: while Done is showing, no word is cut by an ellipsis or the window's edge, and nothing lies on the words
    await sky.getByRole("button", { name: "Done talking" }).waitFor({ timeout: 15_000 });
    const fit = await sky.evaluate(() => {
      const bar = document.querySelector('[role="group"][aria-label^="Talking with"]');
      const W = window.innerWidth;
      const words = [...bar.querySelectorAll("p")];
      const btns = [...bar.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
      const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return words.flatMap((p) => {
        const r = p.getBoundingClientRect();
        const bad = [];
        if (p.scrollWidth > p.clientWidth + 1) bad.push("cut");
        if (getComputedStyle(p).textOverflow === "ellipsis") bad.push("ellipsis");
        if (r.left < 0 || r.right > W) bad.push("edge");
        if (btns.some((b) => hit(r, b))) bad.push("under a button");
        return bad.map((x) => `${p.textContent}: ${x}`);
      });
    });
    assert.deepEqual(fit, [], "the call bar's words fit");
    // while you speak it listens; the words you said and the words it says show as captions
    await until(async () => (await sky.evaluate(() => window.__captions)).some((c) => c.who === "you"), 15_000, "what it heard shows in the bubble");
    await sky
      .getByTestId("desktop-caption")
      .getByText(/I added it to your list/)
      .waitFor({ timeout: 20_000 });
    // what the tool saved is real, on the server, and lands here with Undo
    await sky.getByTestId("desktop-saved").waitFor({ timeout: 15_000 });
    assert.deepEqual(rows("select title from tasks where title = 'Call the dentist'"), ["Call the dentist"]);
    await sky.screenshot({ path: path.join(SHOTS, "live-voice.png"), omitBackground: true });
    const seen = await poses(sky);
    const pose = (p) => seen.filter((k) => k.startsWith(`${p}:`));
    assert.ok(pose("listen").length, `it listened: ${seen}`);
    assert.ok(pose("think").length, `it thought: ${seen}`);
    const mouths = new Set(pose("talk").map((k) => k.split(":")[1]));
    assert.ok(mouths.has("0") && mouths.size >= 2, `the mouth followed the voice: ${[...mouths]}`);
    // the call is on the same gate as the app: a held minute, recorded as a voice run, nothing about what was said
    assert.ok(Number(rows("select count(*) from ai_usage where feature = 'voice'")[0]) >= 1, "the call is counted by the AI gate");
    await sky.getByTestId("desktop-saved").getByRole("button", { name: "Undo" }).click();
    await until(() => rows("select count(*) from tasks where title = 'Call the dentist'")[0] === "0", 10_000, "Undo");
    // End
    await sky.getByRole("button", { name: "End", exact: true }).click();
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ state: "detached" });
    await sky.waitForTimeout(500);
    assert.notEqual(pose("talk").length, 0);
    assert.ok(!(await poses(sky)).slice(-1)[0].startsWith("talk"), "after the call it is itself again");
    assert.equal(await sky.evaluate(() => window.__fakeVoice.said.length), 1);
  });

  it("the skyling's voice is really playing: a live element, not paused, moving, not muted, loud; with the window unfocused and click-through on", async () => {
    // the window is the real one: it never takes focus (showInactive) and passes clicks through everywhere but over the skyling
    const state = await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes("/desktop/skyling"));
      w.blur();
      return { focused: w.isFocused(), muted: w.webContents.audioMuted };
    });
    assert.equal(state.focused, false, "the skyling's window is not focused");
    assert.equal(state.muted, false, "the window's audio is not muted");
    await talk({ callId: `call_${Date.now()}`, args: { tasks: [{ title: "Hear me task" }] } });
    const probe = () =>
      sky.evaluate(() => {
        const a = document.querySelector("audio[data-testid=voice-remote]");
        return a && { inDom: a.isConnected, paused: a.paused, muted: a.muted, volume: a.volume, t: a.currentTime, stream: !!a.srcObject, ended: a.ended };
      });
    const first = await until(
      async () => {
        const p = await probe();
        return p && p.stream && !p.paused && p.t > 0 ? p : null;
      },
      15_000,
      "the voice element playing",
    );
    assert.equal(first.inDom, true, "the element is in the page, not floating loose");
    assert.equal(first.muted, false);
    assert.ok(first.volume > 0, "volume above 0");
    await sky.waitForTimeout(1200);
    const later = await probe();
    assert.equal(later.paused, false, "still playing");
    assert.ok(later.t > first.t, `time moves: ${first.t} to ${later.t}`);
    const window_ = await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes("/desktop/skyling"));
      return { focused: w.isFocused(), muted: w.webContents.audioMuted };
    });
    assert.equal(window_.muted, false);
    await sky.getByRole("button", { name: "End", exact: true }).click();
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ state: "detached" });
    assert.equal(await sky.locator("audio[data-testid=voice-remote]").count(), 0, "the element goes with the call");
  });

  it('from the menu bar\'s "Talk to Ray" it starts the same call', async () => {
    await talk({ silent: false, args: { tasks: [{ title: "Menu call task" }] }, callId: `call_${Date.now()}` }, "menu");
    await sky
      .getByTestId("desktop-caption")
      .getByText(/I added it to your list/)
      .waitFor({ timeout: 20_000 });
    assert.deepEqual(rows("select title from tasks where title = 'Menu call task'"), ["Menu call task"]);
    await sky.getByRole("button", { name: "End", exact: true }).click();
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ state: "detached" });
  });

  // One response per turn, and only a person speaking interrupts (owner, 2026-12-03: it stopped mid-sentence and restarted in other words).
  const speech = (after, ms, transcript) => [
    { after, ev: { type: "input_audio_buffer.speech_started" } },
    { after: after + ms, ev: { type: "input_audio_buffer.speech_stopped" } },
    { after: after + ms + 150, ev: { type: "conversation.item.input_audio_transcription.completed", transcript } },
  ];
  const finish = async () => {
    await sky.waitForTimeout(500);
    await sky.getByRole("button", { name: "End", exact: true }).click();
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ state: "detached" });
  };
  const voice = (key) => sky.evaluate((k) => window.__fakeVoice[k], key);
  const fresh = () =>
    sky.evaluate(() =>
      Object.assign(window.__fakeVoice, { said: [], sent: [], images: [], log: [], responses: 0, cancelled: 0, active: 0, overlap: 0, imageDuringAnswer: 0 }),
    );
  const answered = () => until(async () => (await voice("said")).length >= 1, 25_000, "the spoken answer");
  const early = () => execFileSync("psql", [DB, "-At", "-c", "select count(*) from error_reports where message like 'Voice early cancel%'"]).toString().trim();

  it("a tool call that arrives mid-answer never starts a second response while one is running", async () => {
    await fresh();
    const call = `call_${Date.now()}`;
    await talk({
      callId: call,
      args: { tasks: [{ title: "Mid answer task" }] },
      duringAnswer: [
        {
          after: 600,
          ev: {
            type: "response.function_call_arguments.done",
            call_id: `${call}_b`,
            name: "create_tasks",
            arguments: JSON.stringify({ tasks: [{ title: "Second task" }] }),
          },
        },
      ],
    });
    await answered();
    await until(async () => (await voice("said")).length >= 2, 25_000, "the answer that follows the second tool");
    assert.equal(await voice("overlap"), 0, `no response was asked for while one was running: ${(await voice("log")).join(" ")}`);
    assert.equal(await voice("cancelled"), 0);
    await finish();
  });

  it("a circled picture sent mid-answer waits until the answer is done", async () => {
    await fresh();
    await talk({ callId: `call_${Date.now()}`, args: { tasks: [{ title: "Circle task" }] } });
    await until(async () => (await voice("active")) > 0, 25_000, "an answer running");
    await sky.evaluate(() =>
      window.dispatchEvent(
        new CustomEvent("lf-look-circled", {
          detail: {
            image: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
          },
        }),
      ),
    );
    await until(async () => (await voice("images")).length === 1, 25_000, "the picture, after the answer");
    assert.equal((await voice("imageDuringAnswer")) ?? 0, 0, "never inside a running answer");
    assert.equal(await voice("overlap"), 0);
    await finish();
  });

  it("her own voice coming back through the mic, a noise burst and filler never cut her off or start a reply", async () => {
    await fresh();
    execFileSync("psql", [DB, "-c", "delete from error_reports where message like 'Voice early cancel%'"]);
    await talk({
      callId: `call_${Date.now()}`,
      args: { tasks: [{ title: "Echo task" }] },
      duringAnswer: [
        // an echo of her own words: a short clip the transcriber writes back a moment after she said them (so only words already spoken)
        ...speech(700, 200, "Done. I added"),
        // a noise burst that lasts but is turned into nothing, then into filler
        ...speech(1000, 800, ""),
        ...speech(2200, 700, "um"),
      ],
    });
    await answered();
    await sky.waitForTimeout(1500);
    assert.equal(await voice("cancelled"), 0, `she was never cut off: ${(await voice("log")).join(" ")}`);
    assert.equal(await voice("responses"), 2, "one for the tool, one answer: nothing started a reply");
    assert.equal(await voice("overlap"), 0);
    assert.equal(early(), "0");
    await finish();
  });

  it("a finished sentence followed by background noise still ends the turn and gets its reply, without pressing Done", async () => {
    await fresh();
    await talk({
      callId: `call_${Date.now()}`,
      args: { tasks: [{ title: "Noise after task" }] },
      events: speech(1700, 700, ""),
    });
    await answered();
    assert.deepEqual(rows("select title from tasks where title = 'Noise after task'"), ["Noise after task"]);
    // the burst starts while her answer is asked for but not yet a word of it spoken: that is "they are going on", so the answer is
    // taken back once (never cut off mid-word: cancelled counts only unspoken answers here) and asked for again when the burst ends
    await sky.waitForTimeout(1500);
    assert.ok((await voice("cancelled")) <= 1, (await voice("log")).join(" "));
    assert.equal((await voice("said")).length, 1, `one spoken answer, never two: ${(await voice("log")).join(" ")}`);
    assert.equal(await voice("overlap"), 0);
    assert.ok(!(await voice("log")).includes("input_audio_buffer.commit"), "Done was never pressed");
    await finish();
  });

  it("a turn the service never closes still ends after speech and a quiet mic: committed once, answered once, without pressing Done", async () => {
    await fresh();
    await talk({
      callId: `call_${Date.now()}`,
      args: { tasks: [{ title: "Quiet end task" }] },
      noStop: true,
      mic: true,
      micAt: [
        { after: 300, gain: 0.5 },
        { after: 1600, gain: 0 },
      ],
    });
    await answered();
    assert.deepEqual(rows("select title from tasks where title = 'Quiet end task'"), ["Quiet end task"]);
    assert.equal((await voice("sent")).filter((t) => t === "input_audio_buffer.commit").length, 1, "committed once");
    assert.equal(await voice("overlap"), 0);
    assert.equal(await voice("responses"), 2, "one for the tool, one answer");
    await finish();
  });

  it("an open turn with no speech on the mic is never committed by the page", async () => {
    await fresh();
    await talk({ noStop: true, mic: true, noTool: true });
    await sky.waitForTimeout(3500);
    assert.ok(!(await voice("sent")).includes("input_audio_buffer.commit"));
    assert.equal(await voice("responses"), 0);
    await finish();
  });

  it("a noise burst alone starts no reply: an answer begun at the end of it is taken back before a word is said", async () => {
    await fresh();
    await talk({ heard: null, noTool: true, events: speech(500, 800, "") });
    await until(async () => (await voice("cancelled")) === 1, 15_000, "the answer taken back");
    await sky.waitForTimeout(2500);
    assert.equal((await voice("said")).length, 0, "she said nothing");
    await finish();
  });

  it("a person who really speaks over her stops her and gets one answer, and an early cut is reported in numbers only", async () => {
    await fresh();
    execFileSync("psql", [DB, "-c", "delete from error_reports where message like 'Voice early cancel%'"]);
    await talk({
      callId: `call_${Date.now()}`,
      args: { tasks: [{ title: "Interrupt task" }] },
      duringAnswer: speech(300, 800, "Actually, make it Friday instead"),
    });
    await until(async () => (await voice("cancelled")) === 1, 25_000, "the interruption");
    await until(async () => (await voice("said")).length >= 1, 25_000, "the answer to the person");
    assert.equal(await voice("responses"), 3, "tool, the cut answer, the answer to the person");
    assert.equal(await voice("overlap"), 0);
    const line = await until(
      () => execFileSync("psql", [DB, "-At", "-c", "select message from error_reports where message like 'Voice early cancel%' limit 1"]).toString().trim(),
      10_000,
      "the early cancel line",
    );
    // (the error log scrubs any number of 4 digits or more to [n], and the cut is measured when the words arrive, so after can be 1000 or more)
    assert.match(line, /^Voice early cancel: after=(\d+|\[n\])ms speech=\d+ms mic=[\d.]+ n=1$/);
    await finish();
  });

  // What the call sent to the server to be saved, and whether the server took it (the words are only ever compared here, never kept)
  const watchSaved = () => {
    const saved = [];
    const onReq = (r) => {
      if (!r.url().endsWith("/api/jarvis/voice/event") || r.method() !== "POST") return;
      const b = JSON.parse(r.postData() ?? "{}");
      if (b.kind === "transcript") saved.push({ role: b.role, text: b.text, status: null, request: r });
    };
    const onRes = (r) => {
      const hit = saved.find((x) => x.request === r.request());
      if (hit) hit.status = r.status();
    };
    sky.on("request", onReq);
    sky.on("response", onRes);
    return { saved, stop: () => (sky.off("request", onReq), sky.off("response", onRes)) };
  };
  const sentTypes = async () => (await voice("log")).filter((x) => !x.startsWith("<"));

  it("an Arabic sentence after a normal turn is words: its answer is not taken back, and the line is saved", async () => {
    await fresh();
    const w = watchSaved();
    await talk({
      callId: `call_${Date.now()}`,
      args: { tasks: [{ title: "Before the Arabic task" }] },
      events: speech(7500, 900, "شو عندي بكرا"),
    });
    await until(async () => (await voice("said")).length >= 2, 35_000, "the answer to the Arabic sentence");
    assert.equal(await voice("cancelled"), 0, `nothing was taken back: ${(await voice("log")).join(" ")}`);
    assert.equal(await voice("responses"), 3, "tool, the first answer, the answer to the Arabic sentence");
    assert.equal(await voice("overlap"), 0);
    await until(() => w.saved.some((x) => x.role === "user" && x.text === "شو عندي بكرا" && x.status === 200), 10_000, "the Arabic line saved");
    w.stop();
    await finish();
  });

  it("speech that resumes before any of the requested answer is heard takes it back once, and one answer follows the second stop", async () => {
    await fresh();
    await talk({
      heard: null,
      noTool: true,
      // the service takes 1.5 s to start speaking, so she has said nothing when they carry on
      answerDelay: 1500,
      events: [
        { after: 500, ev: { type: "input_audio_buffer.speech_started", item_id: "a" } },
        { after: 1000, ev: { type: "input_audio_buffer.speech_stopped", item_id: "a" } },
        { after: 1400, ev: { type: "input_audio_buffer.speech_started", item_id: "b" } },
        { after: 2600, ev: { type: "input_audio_buffer.speech_stopped", item_id: "b" } },
        {
          after: 2800,
          ev: { type: "conversation.item.input_audio_transcription.completed", item_id: "a", transcript: "Remind me to call my mother tomorrow" },
        },
      ],
    });
    await answered();
    await sky.waitForTimeout(800);
    assert.equal((await sentTypes()).filter((t) => t === "response.cancel").length, 1, (await voice("log")).join(" "));
    assert.equal(await voice("responses"), 2, `the answer taken back, and the one answer after they finished: ${(await voice("log")).join(" ")}`);
    assert.equal((await voice("said")).length, 1, "she said it once");
    assert.equal(await voice("overlap"), 0);
    const log = await voice("log");
    const resumed = log.indexOf("<speech_started", log.indexOf("<speech_stopped"));
    const finished = log.indexOf("<speech_stopped", resumed);
    assert.ok(resumed > 0 && finished > resumed, log.join(" "));
    assert.ok(!log.slice(resumed, finished).includes("response.create"), `nothing was asked for while they were speaking: ${log.join(" ")}`);
    assert.equal(log.slice(finished).filter((x) => x === "response.create").length, 1, "exactly one answer after the second stop");
    await finish();
  });

  it("Done, then a transcript that is only filler, then a normal turn: the next turn is answered (the old flag stuck)", async () => {
    await fresh();
    await talk({
      heard: "um",
      noTool: true,
      noStop: true,
      events: speech(7000, 900, "Add milk to my shopping list"),
    });
    await sky.getByRole("button", { name: "Done talking" }).click();
    await until(async () => (await voice("said")).length >= 1, 25_000, "the answer after Done");
    await until(async () => (await voice("said")).length >= 2, 35_000, "the answer to the next, normal turn");
    assert.equal(await voice("overlap"), 0);
    assert.equal(await voice("cancelled"), 0, (await voice("log")).join(" "));
    assert.equal(await voice("responses"), 2, "one for each turn, none lost");
    await finish();
  });

  it("filler written down before the earlier real turn's words: the real words still get exactly one answer", async () => {
    await fresh();
    await talk({
      heard: null,
      noTool: true,
      answerDelay: 1500,
      events: [
        { after: 500, ev: { type: "input_audio_buffer.speech_started", item_id: "real" } },
        { after: 1000, ev: { type: "input_audio_buffer.speech_stopped", item_id: "real" } },
        // a noise burst begins and ends while that answer has not yet spoken; its filler is written down first
        { after: 1300, ev: { type: "input_audio_buffer.speech_started", item_id: "noise" } },
        { after: 1700, ev: { type: "input_audio_buffer.speech_stopped", item_id: "noise" } },
        { after: 1900, ev: { type: "conversation.item.input_audio_transcription.completed", item_id: "noise", transcript: "um" } },
        { after: 2300, ev: { type: "conversation.item.input_audio_transcription.completed", item_id: "real", transcript: "What is due on Friday" } },
      ],
    });
    await answered();
    await sky.waitForTimeout(1500);
    assert.equal((await voice("said")).length, 1, `one answer to the real words: ${(await voice("log")).join(" ")}`);
    assert.equal(await voice("overlap"), 0);
    const live = await voice("active");
    assert.equal(live, 0, "nothing still running");
    await finish();
  });

  it("a real interruption after the answer is done but while her voice is still playing clears the sound and gets one new answer", async () => {
    await fresh();
    await talk({
      callId: `call_${Date.now()}`,
      args: { tasks: [{ title: "Tail task" }] },
      audioTail: 4000,
      events: speech(5600, 900, "Actually, make it Friday instead"),
    });
    await until(async () => (await voice("said")).length >= 1, 25_000, "the first answer");
    // her voice is still coming out of the speakers after the service said it was done
    assert.ok(await sky.evaluate(() => window.__fakeVoice.gain.gain.value > 0), "the tail is playing");
    await until(async () => (await sentTypes()).includes("output_audio_buffer.clear"), 15_000, "the sound cleared");
    await until(async () => (await voice("said")).length >= 2, 35_000, "the one new answer");
    const types = await sentTypes();
    assert.equal(await voice("responses"), 3, "tool, first answer, the answer to the interruption");
    assert.equal(await voice("overlap"), 0);
    assert.equal(types.filter((t) => t === "output_audio_buffer.clear").length, 1, types.join(" "));
    assert.ok(types.lastIndexOf("response.create") > types.indexOf("output_audio_buffer.clear"), "the new answer is asked for after the sound is cleared");
    await finish();
  });

  it("with reduced motion the mouth uses two still frames only, and the call still works", async () => {
    await sky.emulateMedia({ reducedMotion: "reduce" });
    await talk({ callId: `call_${Date.now()}`, args: { tasks: [{ title: "Reduced motion task" }] } });
    await sky
      .getByTestId("desktop-caption")
      .getByText(/I added it to your list/)
      .waitFor({ timeout: 20_000 });
    const mouths = new Set((await poses(sky)).filter((k) => k.startsWith("talk:")).map((k) => k.split(":")[1]));
    assert.ok(
      [...mouths].every((m) => m === "0" || m === "2"),
      `still frames only: ${[...mouths]}`,
    );
    assert.ok(mouths.size >= 1);
    await sky.getByRole("button", { name: "End", exact: true }).click();
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ state: "detached" });
    await sky.emulateMedia({ reducedMotion: "no-preference" });
  });

  it("ends by itself after a silence", { timeout: 120_000 }, async () => {
    await talk({ silent: true });
    const t0 = Date.now();
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ state: "detached", timeout: 90_000 });
    assert.ok(Date.now() - t0 > 30_000, "not before the silence has lasted");
  });

  it("the call sends its own settings when it opens: spoken answers, the instructions and the small fixed tool set, so it is the skyling and never the service's defaults", async () => {
    await talk({ callId: `call_${Date.now()}`, args: { tasks: [{ title: "Settings task" }] } });
    await until(() => sky.evaluate(() => window.__fakeVoice.updates.length > 0), 10_000, "the settings message");
    const update = await sky.evaluate(() => window.__fakeVoice.updates[0]);
    assert.equal(update.type, "session.update");
    assert.equal(update.session.type, "realtime");
    assert.deepEqual(update.session.output_modalities, ["audio"]);
    assert.equal(update.session.tool_choice, "auto");
    assert.ok(update.session.instructions.length > 2000 && update.session.instructions.length < 14_000, "lean instructions");
    assert.match(update.session.instructions, /skyling/);
    // the 21 of every call, plus the one tool only a Mac call has (look now); the pointer joins only once a picture is in the call
    assert.ok(update.session.tools.length >= 8 && update.session.tools.length <= 22, `a small tool set: ${update.session.tools.length}`);
    assert.ok(update.session.tools.some((t) => t.name === "look_at_screen"));
    assert.ok(!update.session.tools.some((t) => t.name === "point_at_screen"), "no pointer before there is a picture");
    assert.ok(JSON.stringify(update.session.tools).length < 20_000, "small tool schemas");
    assert.ok(update.session.tools.every((t) => t.type === "function" && t.name && t.parameters));
    await sky.getByRole("button", { name: "End", exact: true }).click();
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ state: "detached" });
  });

  it("when the service refuses the call's settings, the call stops with the plain note and reports only codes", async () => {
    execFileSync("psql", [DB, "-c", "delete from error_reports where message like 'Voice:%'"]);
    await talk({ refuseSettings: true });
    await sky.getByText("Voice isn't available yet.").first().waitFor({ timeout: 15_000 });
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ state: "detached" });
    await until(
      () =>
        execFileSync("psql", [DB, "-At", "-c", "select message from error_reports where message like 'Voice: invalid_request_error unknown_parameter%'"])
          .toString()
          .trim(),
      10_000,
      "the error line",
    );
    const lines = execFileSync("psql", [DB, "-At", "-c", "select message from error_reports where message like 'Voice:%'"]).toString();
    assert.doesNotMatch(lines, /dentist|instructions|skyling/i, "codes only, never words");
  });

  it("a call that answers but makes no sound reports where it broke (yes or no and codes, never words)", async () => {
    execFileSync("psql", [DB, "-c", "delete from error_reports where message like 'Voice no sound%'"]);
    await talk({ noSound: true, callId: `call_${Date.now()}`, args: { tasks: [{ title: "Quiet task" }] } });
    await sky
      .getByTestId("desktop-caption")
      .getByText(/I added it to your list/)
      .waitFor({ timeout: 20_000 });
    await sky.waitForTimeout(1500);
    await sky.getByRole("button", { name: "End", exact: true }).click();
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ state: "detached" });
    const line = await until(
      () => execFileSync("psql", [DB, "-At", "-c", "select message from error_reports where message like 'Voice no sound%' limit 1"]).toString().trim(),
      10_000,
      "the sound line",
    );
    assert.match(line, /asked=audio service=audio\/tools\d+\/instry track=y bytes=0 /);
    assert.doesNotMatch(line, /dentist|Quiet task|added it/i);
  });

  // ---- live captions (owner's yes, 2026-12-03) ----
  it("captions: the newest of what was heard and what is being said, one plain line of at most two short lines, fading after the turn; a noise line is never shown", async () => {
    await fresh();
    const long = "Sure, I will add that for you right now and tell you when it is done on your list today. Anything else?";
    await talk({ noTool: true, heard: "Add a to-do called Call the dentist.", answer: long, events: speech(9500, 600, "um") });
    await answered();
    await sky.waitForTimeout(1200);
    const log = await sky.evaluate(() => window.__captions);
    assert.equal(log[0].who, "you", "what it heard comes first");
    assert.match(log[0].text, /Add a to-do called Call the dentist\./);
    assert.ok(
      log.some((c) => c.who === "her"),
      "then its own words, as it says them",
    );
    assert.ok(
      log.every((c) => c.count === 1),
      "one line at a time: a newer one replaces the older",
    );
    assert.ok(
      log.every((c) => c.lines <= 2),
      `never more than two short lines: ${log.map((c) => c.lines)}`,
    );
    // the end of a long sentence is shown (it is what is being said), kept short, plain
    const last = log.at(-1);
    assert.equal(last.who, "her");
    assert.ok(last.text.length <= 90 && last.text.startsWith("…") && last.text.endsWith("Anything else?"), last.text);
    // a noise burst turned into filler afterwards shows nothing: the last line is still hers
    assert.ok(!log.some((c) => /um/i.test(c.text) && c.who === "you" && c.text.length < 8), "a filler line is never shown");
    // it never covers the character, and uses the app's own text size units and colours
    const geo = await sky.evaluate(() => {
      const p = document.querySelector("[data-testid=desktop-caption]").getBoundingClientRect();
      const c = document.querySelector("[data-testid=desktop-character]").getBoundingClientRect();
      const el = document.querySelector("[data-testid=desktop-caption]");
      return {
        bottom: p.bottom,
        charTop: c.top,
        charBottom: c.bottom,
        top: p.top,
        fontPx: parseFloat(getComputedStyle(el).fontSize),
        rootPx: parseFloat(getComputedStyle(document.documentElement).fontSize),
      };
    });
    assert.ok(geo.bottom <= geo.charTop + 1 || geo.top >= geo.charBottom - 1, "the line never lies over the skyling");
    assert.ok(Math.abs(geo.fontPx / geo.rootPx - 0.9375) < 0.01, "its size follows Text size (rem)");
    await sky.screenshot({ path: path.join(SHOTS, "caption-said.png"), omitBackground: true });
    // a few seconds after the turn it fades and is gone
    await until(async () => (await sky.getByTestId("desktop-caption").count()) === 0, 12_000, "the caption fades away");
    await finish();
  });

  it("captions with reduced motion: no transition at all, the line just appears", async () => {
    await sky.emulateMedia({ reducedMotion: "reduce" });
    await fresh();
    await talk({ noTool: true, heard: "Hello there.", answer: "Hi, good to hear you." });
    await sky.getByTestId("desktop-caption").waitFor({ timeout: 15_000 });
    assert.equal(await sky.getByTestId("desktop-caption").evaluate((el) => getComputedStyle(el).transitionProperty), "none");
    await finish();
    await sky.emulateMedia({ reducedMotion: "no-preference" });
  });

  // ---- look now and pointing (owner's yes, 2026-12-03) ----
  const lookStats = () => app.evaluate(() => ({ ...globalThis.__lifeflow.look.stats }));
  const lookState = () => app.evaluate(() => globalThis.__lifeflow.look.state());
  const resetLook = async () => {
    await app.evaluate(() => globalThis.__lifeflow.look.dispatch("escape"));
    await until(async () => (await lookState()).stage === "none", 10_000, "no look is open");
    execFileSync("psql", [
      DB,
      "-c",
      `delete from ai_budgets where key like 'u:${user.userId}:%'; delete from rate_limit_buckets where key like '%${user.userId}%';`,
    ]);
    await app.evaluate((_, b64) => (globalThis.__fakeShot = Buffer.from(b64, "base64")), fixtureShot().toString("base64"));
    await sky.evaluate(() =>
      Object.assign(window.__fakeVoice, { images: [], items: [], outputs: [], updates: [], said: [], sent: [], log: [], responses: 0, active: 0 }),
    );
  };
  const skyBounds = () =>
    app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().includes("/desktop/skyling"))
        .getBounds(),
    );
  const displayBounds = () => app.evaluate(({ screen }) => screen.getPrimaryDisplay().bounds);
  const savedPlace = () =>
    app.evaluate(() => JSON.stringify({ bounds: globalThis.__lifeflow.prefs.read().bounds, places: globalThis.__lifeflow.prefs.read().places }));

  it("look now: asked by voice it counts one look, takes ONE fresh picture with the glow up, sends it into the call as an image, says it is there, and the answer follows", async () => {
    await resetLook();
    const before = await lookStats();
    await talk({ callId: `call_${Date.now()}`, tool: "look_at_screen", args: {}, heard: "Look at my screen", answer: "I can see your page." });
    await answered();
    const s = await lookStats();
    assert.equal(s.captures - before.captures, 1, "one picture for the look");
    assert.equal(s.glows - before.glows, 1, "the edge glow is up while it looks");
    assert.deepEqual(rows("select count(*) from ai_usage where feature = 'screen'"), ["1"], "one look counted, numbers only");
    assert.deepEqual(rows("select desktop from voice_sessions order by created_at desc limit 1"), ["t"], "the call is a Mac call that may look");
    const v = await sky.evaluate(() => ({
      images: window.__fakeVoice.images,
      items: window.__fakeVoice.items,
      outputs: window.__fakeVoice.outputs,
      updates: window.__fakeVoice.updates,
    }));
    assert.equal(v.images.length, 1, "the picture went in once");
    assert.match(v.images[0].text, /taken because I asked you to look/);
    assert.equal(v.images[0].detail, "high");
    assert.ok(v.images[0].chars > 200 && v.images[0].chars < 250_000, "one data-channel message");
    // the picture, then the tool's answer that it is there, then the spoken answer
    assert.ok(v.items.indexOf("image") >= 0 && v.items.indexOf("image") < v.items.indexOf("output"), `picture before its answer: ${v.items}`);
    assert.deepEqual(JSON.parse(v.outputs[0]), {
      ok: true,
      looked: true,
      note: "A fresh picture of their screen is now in the conversation. Answer about it.",
    });
    // coach mode and the pointer join the call with the first picture, in the server's own words
    const kit = v.updates.find((u) => u.event_id === "lf-call-look-kit");
    assert.ok(kit, "the call was updated when its first picture went in");
    assert.match(kit.session.instructions, /You are looking at their screen \(coach mode, always\)/);
    assert.ok(kit.session.tools.some((t) => t.name === "point_at_screen") && kit.session.tools.some((t) => t.name === "look_at_screen"));
    // nothing was saved as a to-do or a memory, and no picture row exists
    assert.deepEqual(rows("select count(*) from attachments"), ["0"]);
    // the look ends with the call: the glow goes, the picture is dropped
    await finish();
    await until(async () => (await lookState()).stage === "none", 10_000, "the look ended with the call");
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.look.held()), false);
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.look.glow()), null);
  });

  it("look now twice: each ask is its own fresh picture and its own counted look; nothing is looked at unless it is asked", async () => {
    await resetLook();
    // a call with no look word in it: no capture, no overlay, no glow
    const before = await lookStats();
    const counted = () => Number(rows("select count(*) from ai_usage where feature = 'screen'")[0]);
    const looks0 = counted();
    await talk({ callId: `call_${Date.now()}`, tool: "create_tasks", args: { tasks: [{ title: "Not a look" }] }, answer: "Added." });
    await answered();
    const quiet = await lookStats();
    assert.equal(quiet.captures, before.captures);
    assert.equal(quiet.overlays, before.overlays);
    assert.equal(counted(), looks0);
    await finish();
    // asking again from a page that is already in a look: one more capture, one more look, still one glow
    await resetLook();
    const b2 = await lookStats();
    await talk({ callId: `call_${Date.now()}`, tool: "look_at_screen", args: {}, heard: "What's on my screen?", answer: "Got it." });
    await answered();
    await sky.evaluate(() => window.lifeflowDesktop.lookNow());
    const s2 = await lookStats();
    assert.equal(s2.captures - b2.captures, 2, "two asks, two pictures");
    assert.equal(s2.glows - b2.glows, 1, "one glow for the one call");
    // the glow is clearly seen on every look: the first one opens it, the second (made while it is open) pulses it once
    assert.equal(s2.pulses - b2.pulses, 1, "the second look pulsed the glow once");
    await until(
      async () =>
        (await app.evaluate(() => globalThis.__lifeflow.look.glow()?.webContents.executeJavaScript("document.getElementById('glow').dataset.pulses"))) === "1",
      5000,
      "the glow page pulsed",
    );
    await finish();
  });

  // ---- "It never looks unless they tell it to" (owner, 2026-12-03): a gate in code, not only in the prompt ----
  const REFUSED =
    'They haven\'t asked you to look, so nothing was looked at. If a look would help, ask them in their own language: "Want me to look at your screen?" and only look if they say yes.';
  it("the model asking to look on its own (a to-do request, a video-like line) is refused: nothing counted, nothing captured, no glow, and it is told to ask", async () => {
    await resetLook();
    const before = await lookStats();
    const counted = () => Number(rows("select count(*) from ai_usage where feature = 'screen'")[0]);
    const looks0 = counted();
    await talk({
      callId: `call_${Date.now()}`,
      tool: "look_at_screen",
      args: {},
      heard: "Add a to-do called Call the dentist.",
      answer: "Want me to look at your screen?",
    });
    await answered();
    await sky.waitForTimeout(500);
    const after = await lookStats();
    assert.equal(after.captures, before.captures, "no capture");
    assert.equal(after.overlays, before.overlays, "no glow");
    assert.equal(counted(), looks0, "no look counted");
    const outs = await sky.evaluate(() => window.__fakeVoice.outputs);
    assert.deepEqual(JSON.parse(outs[0]), { ok: false, error: REFUSED });
    assert.equal(await sky.evaluate(() => window.__fakeVoice.images.length), 0);
    await finish();
    // a line that sounds like a video playing near the microphone, with no look word in it
    await resetLook();
    await talk({
      callId: `call_${Date.now()}`,
      tool: "look_at_screen",
      args: {},
      heard: "Welcome back to the channel, today we are reviewing three new phones.",
      answer: "Okay.",
    });
    await answered();
    assert.equal((await lookStats()).captures, before.captures);
    assert.equal(JSON.parse((await sky.evaluate(() => window.__fakeVoice.outputs))[0]).ok, false);
    await finish();
  });

  it("the skyling asks first and they say yes: exactly one look goes through, and nothing is captured before the yes", async () => {
    await resetLook();
    const before = await lookStats();
    await talk({
      toolSeq: [
        { tool: "look_at_screen", args: {} },
        { tool: "look_at_screen", args: {} },
      ],
      heard: "What is this thing here?",
      answer: "Want me to look at your screen?",
      events: speech(9000, 600, "yes"),
    });
    await until(async () => (await sky.evaluate(() => window.__fakeVoice.outputs)).length >= 1, 20_000, "the first tool answer");
    const first = JSON.parse((await sky.evaluate(() => window.__fakeVoice.outputs))[0]);
    assert.deepEqual(first, { ok: false, error: REFUSED });
    assert.equal((await lookStats()).captures, before.captures, "nothing captured before the yes");
    await until(async () => (await sky.evaluate(() => window.__fakeVoice.outputs)).length >= 2, 30_000, "the second tool answer");
    const second = JSON.parse((await sky.evaluate(() => window.__fakeVoice.outputs))[1]);
    assert.equal(second.ok, true, JSON.stringify(second));
    assert.equal((await lookStats()).captures - before.captures, 1, "exactly one look after the yes");
    assert.equal(await sky.evaluate(() => window.__fakeVoice.images.length), 1);
    await finish();
  });

  it("look now when the limit is reached: the plain words go to the skyling, nothing is captured, no picture goes in", async () => {
    await resetLook();
    const before = await lookStats();
    const words = "You've used today's 20 looks at your screen. They open up again tomorrow. Everything else keeps working.";
    await sky.evaluate((w) => {
      window.__realFetch ??= window.fetch;
      window.fetch = (input, init) =>
        String(typeof input === "string" ? input : (input.url ?? input.href)).includes("/api/jarvis/voice/tool") &&
        String(init?.body).includes("look_at_screen")
          ? Promise.resolve(new Response(JSON.stringify({ error: w }), { status: 429, headers: { "content-type": "application/json" } }))
          : window.__realFetch(input, init);
    }, words);
    await talk({ callId: `call_${Date.now()}`, tool: "look_at_screen", args: {}, heard: "Look at my screen", answer: "I can't look right now." });
    await answered();
    await sky.evaluate(() => (window.fetch = window.__realFetch));
    const s = await lookStats();
    assert.equal(s.captures, before.captures, "refused: no picture was taken");
    assert.equal(s.overlays, before.overlays, "and no glow");
    const v = await sky.evaluate(() => ({ images: window.__fakeVoice.images.length, outputs: window.__fakeVoice.outputs }));
    assert.equal(v.images, 0);
    assert.deepEqual(JSON.parse(v.outputs[0]), { ok: false, error: words });
    assert.doesNotMatch(words, /model|token|setting/i);
    await finish();
  });

  it("pointing: a ring at the mapped pixel with its words beside it, the skyling glides beside the spot and comes home, its saved place is unchanged, and nothing takes a click", async () => {
    await resetLook();
    const place = await savedPlace();
    const home = await skyBounds();
    const d = await displayBounds();
    await sky.evaluate((s) => (window.__fakeVoiceScript = s), {
      callId: `call_${Date.now()}`,
      tool: "point_at_screen",
      args: { x: 0.25, y: 0.5, label: "Submit button" },
      heard: "Where do I submit?",
      answer: "That is the Submit button.",
    });
    await sky.evaluate(record);
    await app.evaluate(() => globalThis.__lifeflow.look.pressKey());
    const overlay = await windowAt(app, "/desktop/look", 15_000);
    const ring = overlay.getByTestId("point-ring");
    await ring.waitFor({ timeout: 25_000 });
    const rb = await ring.boundingBox();
    const spot = { x: Math.round(d.width * 0.25), y: Math.round(d.height * 0.5) };
    assert.ok(
      Math.abs(rb.x + rb.width / 2 - spot.x) <= 1 && Math.abs(rb.y + rb.height / 2 - spot.y) <= 1,
      `ring at the mapped pixel ${JSON.stringify(rb)} vs ${JSON.stringify(spot)}`,
    );
    // its words beside it, never over the spot
    const label = overlay.getByTestId("point-label");
    await label.waitFor();
    await overlay.waitForTimeout(200);
    const lb = await label.boundingBox();
    assert.equal(await label.innerText(), "Submit button");
    const hit = lb.x < rb.x + rb.width && rb.x < lb.x + lb.width && lb.y < rb.y + rb.height && rb.y < lb.y + lb.height;
    assert.equal(hit, false, "the words never lie over the ring");
    // one ring only, and the ring and its words take no clicks
    assert.equal(await overlay.getByTestId("point-ring").count(), 1);
    assert.equal(await overlay.evaluate(() => getComputedStyle(document.querySelector("[data-testid=point-ring]")).pointerEvents), "none");
    // the skyling went beside the spot: its character box stands a short way to the right of it (default place: right half of the screen, bubble up)
    await until(async () => (await skyBounds()).x !== home.x || (await skyBounds()).y !== home.y, 3000, "the skyling moves");
    await sky.waitForTimeout(700);
    const at = await skyBounds();
    const o = await sky.evaluate(() => ({
      side: document.querySelector("[data-testid=desktop-skyling]").dataset.side,
      vertical: document.querySelector("[data-testid=desktop-skyling]").dataset.vertical,
    }));
    const fp = {
      x: o.side === "left" ? at.x + 12 : at.x + at.width - 124 - 12,
      y: o.vertical === "down" ? at.y + 12 : at.y + at.height - 124 - 12,
    };
    assert.ok(Math.abs(fp.x - (spot.x + 28)) <= 2 && Math.abs(fp.y + 62 - spot.y) <= 2, `beside the spot: ${JSON.stringify(fp)} vs ${JSON.stringify(spot)}`);
    assert.deepEqual([at.width, at.height], [home.width, home.height], "the window moved; it did not grow");
    // its words are never under the skyling, and it faces the spot (it stands to the right of it, so it is turned to point left)
    const under = lb.x < fp.x + 124 && fp.x < lb.x + lb.width && lb.y < fp.y + 124 && fp.y < lb.y + lb.height;
    assert.equal(under, false, `the words ${JSON.stringify(lb)} are clear of the skyling ${JSON.stringify(fp)}`);
    assert.ok(await sky.locator(".lf-sk-flip").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a < 0), "it is turned toward the spot");
    // the pointing pose, and the bubble steps aside so nothing covers the spot
    assert.ok(
      (await poses(sky)).some((k) => k.startsWith("point:")),
      `it pointed: ${await poses(sky)}`,
    );
    assert.equal(await sky.getByTestId("desktop-bubble").getAttribute("data-pointing"), "true");
    await overlay.screenshot({ path: path.join(SHOTS, "point-ring.png"), omitBackground: true });
    // for the pictures: the skyling at the spot (transparent) and where its window is, to lay them over a made-up screen
    await sky.screenshot({ path: path.join(SHOTS, "point-skyling.png"), omitBackground: true });
    writeFileSync(path.join(SHOTS, "point-meta.json"), JSON.stringify({ window: at, display: d }));
    // the look is on while it points (the glow), and the saved place was never touched
    assert.equal(await savedPlace(), place, "a point never changes where the skyling lives");
    // up to six seconds, then home, exactly where it was; the ring and the pose go
    await until(async () => (await ring.count()) === 0, 12_000, "the ring goes");
    await until(async () => JSON.stringify(await skyBounds()) === JSON.stringify(home), 3000, "the skyling is home");
    assert.equal(await sky.getByTestId("desktop-bubble").getAttribute("data-pointing"), "false");
    assert.equal(await savedPlace(), place);
    await finish();
  });

  it("a click on the skyling, a new point, Esc and the call ending all bring it home; a spot outside the picture is never drawn", async () => {
    await resetLook();
    const home = await skyBounds();
    await sky.evaluate((s) => (window.__fakeVoiceScript = s), {
      callId: `call_${Date.now()}`,
      tool: "point_at_screen",
      args: { x: 0.7, y: 0.3 },
      answer: "Right there.",
    });
    await app.evaluate(() => globalThis.__lifeflow.look.pressKey());
    const overlay = await windowAt(app, "/desktop/look", 15_000);
    await overlay.getByTestId("point-ring").waitFor({ timeout: 25_000 });
    await sky.waitForTimeout(600);
    // a new point replaces the old ring (one at a time) and home is still the real home
    const r = await sky.evaluate(() => window.lifeflowDesktop.pointAt({ x: 0.4, y: 0.4, label: "Here", reduced: false }));
    assert.equal(r.ok, true);
    await overlay.getByTestId("point-label").waitFor();
    assert.equal(await overlay.getByTestId("point-ring").count(), 1);
    // a spot outside the newest picture is dropped, in words, and nothing changes
    const out = await sky.evaluate(() => window.lifeflowDesktop.pointAt({ x: 1.3, y: 0.4, reduced: false }));
    assert.equal(out.ok, false);
    assert.match(out.reason, /isn't on the picture/);
    assert.equal(await overlay.getByTestId("point-ring").count(), 1, "the dropped point drew nothing and the earlier ring stays");
    // a click on the skyling ends it: home
    await sky.waitForTimeout(500);
    await sky.getByTestId("desktop-character").click({ force: true });
    await until(async () => JSON.stringify(await skyBounds()) === JSON.stringify(home), 4000, "home after a click");
    await until(async () => (await overlay.getByTestId("point-ring").count()) === 0, 4000, "the ring went");
    // Esc ends the whole look and takes a point with it at once
    await sky.evaluate(() => window.lifeflowDesktop.pointAt({ x: 0.5, y: 0.5, reduced: false }));
    await sky.waitForTimeout(300);
    await app.evaluate(() => globalThis.__lifeflow.look.dispatch("escape"));
    await until(async () => JSON.stringify(await skyBounds()) === JSON.stringify(home), 4000, "home after Esc");
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.look.pointer.isPointing()), false);
    await until(async () => (await sky.getByRole("group", { name: "Talking with Ray" }).count()) === 0, 10_000, "the call ended with the look");
  });

  it("pointing before there is any picture is refused in words (the tool is only used against a picture)", async () => {
    await resetLook();
    await talk({ callId: `call_${Date.now()}`, tool: "point_at_screen", args: { x: 0.5, y: 0.5 }, answer: "I can't show that yet." });
    await answered();
    const outs = await sky.evaluate(() => window.__fakeVoice.outputs);
    assert.deepEqual(JSON.parse(outs[0]), { ok: false, error: "There is no picture of their screen yet. Look first, then point." });
    await finish();
  });

  it("pointing with reduced motion: it appears at the spot and back with a fade, no glide", async () => {
    await resetLook();
    await sky.emulateMedia({ reducedMotion: "reduce" });
    const st0 = await app.evaluate(() => ({ ...globalThis.__lifeflow.look.pointer.stats }));
    const home = await skyBounds();
    await sky.evaluate((s) => (window.__fakeVoiceScript = s), {
      callId: `call_${Date.now()}`,
      tool: "point_at_screen",
      args: { x: 0.3, y: 0.4, label: "This" },
      answer: "That one.",
    });
    await app.evaluate(() => globalThis.__lifeflow.look.pressKey());
    const overlay = await windowAt(app, "/desktop/look", 15_000);
    await overlay.getByTestId("point-ring").waitFor({ timeout: 25_000 });
    await sky.waitForTimeout(600);
    const st = await app.evaluate(() => ({ ...globalThis.__lifeflow.look.pointer.stats }));
    assert.equal(st.glides, st0.glides, "no glide");
    assert.ok(st.fades > st0.fades, "a fade instead");
    await app.evaluate(() => globalThis.__lifeflow.look.dispatch("escape"));
    await until(async () => JSON.stringify(await skyBounds()) === JSON.stringify(home), 4000, "home");
    await sky.emulateMedia({ reducedMotion: "no-preference" });
  });

  it("says plainly when voice isn't there (or a limit is reached): no call, no model or setting named, the microphone closed again", async () => {
    await sky.evaluate(() => {
      const real = window.fetch;
      window.fetch = (input, init) =>
        String(typeof input === "string" ? input : (input.url ?? input.href)).includes("/api/jarvis/voice/session")
          ? Promise.resolve(
              new Response(JSON.stringify({ error: "Voice isn't available yet." }), { status: 503, headers: { "content-type": "application/json" } }),
            )
          : real(input, init);
    });
    await sky.getByRole("button", { name: "Talk to Ray" }).click();
    await sky.getByText("Voice isn't available yet.").first().waitFor({ timeout: 15_000 });
    assert.equal(await sky.getByRole("group", { name: "Talking with Ray" }).count(), 0);
    const asks = await sky.evaluate(() =>
      navigator.mediaDevices.getUserMedia({ audio: true }).then(
        () => "ok",
        (e) => e.name,
      ),
    );
    assert.equal(asks, "NotAllowedError", "the microphone only opens for a tap");
  });
});
