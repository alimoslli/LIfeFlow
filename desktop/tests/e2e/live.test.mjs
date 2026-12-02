// LifeFlow for Mac: seamless widgets, ticking and opening from them, live voice. Under a virtual display:
//   LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... xvfb-run -a node --test desktop/tests/e2e/live.test.mjs
// Needs the web app on LIFEFLOW_URL with the fake model (tests/e2e/fake-openai.mjs). Never a paid model, never a real call:
// the realtime transport is the scripted stand-in in desktop/tests/fake-realtime.js; the page, the server and the records are real.
import { _electron as electron, chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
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

const show = async (kind, size) => {
  await app.evaluate(
    (_, [k, sz]) => {
      globalThis.__lifeflow.windows.setSize(k, sz);
      globalThis.__lifeflow.windows.show(k);
    },
    [kind, size],
  );
  const w = await windowAt(app, `/desktop/${kind}`);
  await w.waitForFunction((sz) => document.querySelector("main")?.dataset.size === sz, size);
  await w.waitForSelector("[data-testid=day-clock]");
  await w.waitForTimeout(1800);
  return w;
};
const hide = async (kind) => {
  await app.evaluate((_, k) => globalThis.__lifeflow.windows.hide(k), kind);
  // until the closed window is gone from the app's list, so the next show() finds the new one
  await until(() => !app.windows().some((x) => x.url().includes(`/desktop/${kind}`) && !x.isClosed()), 10_000, `${kind} closed`);
};

describe("the first connection and the menu without the sun", () => {
  it("after the first Connect the skyling, the large wheel and the medium timeline are up, clear of each other, and the skyling says once where the rest is", async () => {
    const wheel = await windowAt(app, "/desktop/wheel");
    const line = await windowAt(app, "/desktop/timeline");
    await wheel.waitForFunction(() => document.querySelector("main")?.dataset.size === "large");
    await line.waitForFunction(() => document.querySelector("main")?.dataset.size === "medium");
    const b = await app.evaluate(({ BrowserWindow }) => {
      const at = (k) =>
        BrowserWindow.getAllWindows()
          .find((w) => w.webContents.getURL().includes(`/desktop/${k}`))
          .getBounds();
      const s = at("skyling");
      return { wheel: at("wheel"), line: at("timeline"), foot: { x: s.x + s.width - 136, y: s.y + s.height - 136, width: 124, height: 124 } };
    });
    const hit = (p, q) => p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height;
    assert.equal(hit(b.wheel, b.line) || hit(b.wheel, b.foot) || hit(b.line, b.foot), false, `clear of each other: ${JSON.stringify(b)}`);
    assert.equal(b.wheel.x % 8, 0, "on the grid");
    const sky = await windowAt(app, "/desktop/skyling");
    await sky.getByTestId("desktop-hint").waitFor({ timeout: 15_000 });
    assert.match(await sky.getByTestId("desktop-hint").innerText(), /Right-click me, or use the sun in your menu bar/);
    // said once: a new load of the skyling's page has no hint
    await sky.reload();
    await sky.getByTestId("desktop-character").waitFor();
    await sky.waitForTimeout(2500);
    assert.equal(await sky.getByTestId("desktop-hint").count(), 0, "not said again");
    await hide("wheel");
    await hide("timeline");
  });

  it("a right-click on the skyling opens the same menu as the menu bar's sun, and doesn't open the bubble", async () => {
    const sky = await windowAt(app, "/desktop/skyling");
    const before = await app.evaluate(() => globalThis.__menuPopups ?? 0);
    await sky.getByTestId("desktop-character").click({ button: "right" });
    await until(async () => (await app.evaluate(() => globalThis.__menuPopups ?? 0)) === before + 1, 5000, "the menu");
    assert.equal(await sky.getByTestId("desktop-bubble").count(), 0, "a right-click is not a tap");
    // the menu it opens is the tray's: widgets, talk, open, login, sign out, quit
    const labels = await app.evaluate(() =>
      globalThis.__lifeflow
        .menu()
        .items.map((i) => i.label)
        .filter(Boolean),
    );
    for (const want of ["Wheel", "Timeline", "Open LifeFlow", "Start at login", "Sign out", "Quit LifeFlow"])
      assert.ok(labels.includes(want), `${want} in ${labels}`);
    assert.ok(
      labels.some((l) => /^Talk to /.test(l)),
      `Talk to in ${labels}`,
    );
  });
});

describe("finding LifeFlow without the menu bar's sun", () => {
  const popups = () => app.evaluate(() => globalThis.__menuPopups ?? 0);
  const widgetsOff = async () => {
    for (const k of ["wheel", "timeline"]) if (await app.evaluate((_, kind) => globalThis.__lifeflow.windows.isShown(kind), k)) await hide(k);
  };

  it("opening LifeFlow again while it runs (activate, or a second launch) brings the wheel and the timeline up and opens the menu", async () => {
    for (const how of ["activate", "second-instance"]) {
      await widgetsOff();
      const before = await popups();
      await app.evaluate(({ app: a }, h) => (h === "activate" ? a.emit("activate") : a.emit("second-instance", {}, ["LifeFlow"], "/")), how);
      await windowAt(app, "/desktop/wheel");
      await windowAt(app, "/desktop/timeline");
      await until(async () => (await popups()) === before + 1, 5000, `the menu after ${how}`);
    }
    await widgetsOff();
  });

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

describe("the page is the widget", () => {
  const cases = [
    ["wheel", "small"],
    ["wheel", "large"],
    ["timeline", "medium"],
    ["timeline", "large"],
  ];
  for (const [kind, size] of cases)
    it(`${kind} ${size}: the sky fills the window edge to edge, one corner radius, no card or frame inside`, async () => {
      const w = await show(kind, size);
      const m = await w.evaluate(() => {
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
        // the sky and the line are the window's first visible surface: the line when it is open, the sky otherwise
        const surface = [...document.querySelectorAll(".dc-trackwrap, .dc-skybg")].find(visible);
        const cs = (el) => {
          const c = getComputedStyle(el);
          return { radius: c.borderTopLeftRadius, shadow: c.boxShadow };
        };
        // every box that is a card inside the window (a radius or a shadow) except the controls, the stop card and the tiles
        const cards = [...main.querySelectorAll(".dc-skybg, .dc-trackwrap, .dc-dome, .dc-hit, .dc-body, .lf-desk-body, .lf-desk-shrink")]
          .map((el) => ({ cls: el.className.toString().slice(0, 30), ...cs(el) }))
          .filter((c) => (c.radius !== "0px" && !c.cls.includes("dc-hit")) || (c.shadow !== "none" && c.shadow !== ""));
        return {
          W,
          H,
          main: r(main),
          mainRadius: cs(main).radius,
          surface: surface ? r(surface) : null,
          surfaceCls: surface?.className,
          surfaceStyle: surface ? cs(surface) : null,
          cards,
        };
      });
      assert.deepEqual(m.main, [0, 0, m.W, m.H], "the page's window fills the real window exactly");
      assert.equal(m.mainRadius, "20px", "the one corner radius");
      assert.ok(m.surface, "there is a sky or a line");
      assert.equal(m.surface[0], 0, "no gap at the left edge");
      assert.ok(Math.abs(m.surface[2] - m.W) < 0.02, "no gap at the right edge");
      assert.equal(m.surface[1], 0, "no gap at the top edge");
      // the wheel lets its water fade into the window's own solid surface (the list or the next thing sits there); the line the sky reaches the bottom too
      if (kind !== "wheel") assert.equal(m.surface[3], m.H, "no gap at the bottom edge");
      assert.equal(m.surfaceStyle.radius, "0px", "the sky has no corners of its own");
      assert.equal(m.surfaceStyle.shadow, "none", "the sky has no shadow of its own");
      assert.deepEqual(m.cards, [], "no inner card or frame");
      // and the picture itself: opaque on every edge, rounded off at the corners by exactly the radius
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
      await hide(kind);
    });
});

describe("the widgets work with the same account", () => {
  it("a stop opens on the wheel as the app's own card, and its Open goes to LifeFlow in the browser", async () => {
    const w = await show("wheel", "large");
    await w.getByTestId("desktop-list").waitFor();
    await w.locator(".lf-desk-row", { hasText: "Stats" }).click();
    const card = w.locator(".dc-detail");
    await card.getByText("Stats").first().waitFor({ timeout: 10_000 });
    assert.ok(await card.locator(".dc-d-open").count(), "the card has its Open button");
    await card.locator(".dc-d-open").click();
    const opened = await until(() => app.evaluate(() => globalThis.__opened.at(-1)), 5000, "the stop in the browser");
    assert.ok(opened.startsWith(BASE), opened);
    assert.doesNotMatch(opened, /desktop/);
    await w.screenshot({ path: path.join(SHOTS, "live-stop-card.png"), omitBackground: true });
    // "Open in LifeFlow" at the foot of the list opens the next stop, in the browser
    await hide("wheel");
    const w2 = await show("wheel", "large");
    await w2.getByRole("button", { name: "Open in LifeFlow" }).click();
    assert.match(await until(() => app.evaluate(() => globalThis.__opened.at(-1)), 5000), /\?stop=/);
    await hide("wheel");
  });

  it("ticking a to-do in the widget saves it (with its star), offers Undo, and the app sees it", async () => {
    const w = await show("wheel", "large");
    await w.getByTestId("desktop-list").waitFor();
    const before = rows("select status from tasks where title = 'Lab report'");
    assert.deepEqual(before, ["todo"]);
    await w.getByRole("button", { name: "Mark Lab report done" }).click();
    await until(() => rows("select status from tasks where title = 'Lab report'")[0] === "done", 10_000, "the to-do done on the server");
    await until(() => rows("select count(*) from sky_rewards where key like 'task:%'")[0] === "1", 10_000, "its star");
    // the app (a browser on the same account) shows it done: it is no longer among the open to-dos
    await appPage.goto(`${BASE}/tasks`);
    await appPage.waitForLoadState("networkidle");
    const open = await appPage.locator("main").innerText();
    assert.ok(open.includes("Email advisor"), "the other to-do is still open in the app");
    await w.getByRole("button", { name: "Undo" }).click();
    await until(() => rows("select status from tasks where title = 'Lab report'")[0] === "todo", 10_000, "Undo");
    await until(() => rows("select count(*) from sky_rewards where key like 'task:%'")[0] === "0", 10_000, "its star taken back");
    await hide("wheel");
  });

  it("a change made in the app shows in the widget within a few seconds", async () => {
    const w = await show("wheel", "large");
    await w.locator(".lf-desk-row", { hasText: "Lab report" }).waitFor();
    // done in the app, the way the app does it: the person's own browser ticks it on the to-dos page
    await appPage.goto(`${BASE}/tasks`);
    await appPage.waitForLoadState("networkidle");
    await appPage.getByLabel('Mark "Lab report" done').first().click();
    await until(() => rows("select status from tasks where title = 'Lab report'")[0] === "done", 10_000, "done in the app");
    const t0 = Date.now();
    await w.locator(".lf-desk-row", { hasText: "Lab report" }).waitFor({ state: "detached", timeout: 12_000 });
    assert.ok(Date.now() - t0 < 12_000);
    await hide("wheel");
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
    const other = await show("wheel", "small");
    assert.equal((await other.evaluate(() => window.lifeflowDesktop.armMic())).ok, false, "only the skyling's page can arm the microphone");
    await hide("wheel");
  });

  const talk = async (script, via = "mic") => {
    // testing allows 2 voice calls a day: this suite makes more, so each starts from this person's counters at zero (their own keys only)
    execFileSync("psql", [DB, "-c", `delete from ai_budgets where key like 'u:${user.userId}:%vcalls%'`]);
    await sky.evaluate((s) => (window.__fakeVoiceScript = s), script);
    await sky.evaluate(record);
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
    await sky.getByTestId("desktop-heard").waitFor({ timeout: 15_000 });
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
    await sky.emulateMedia({ reducedMotion: "no-preference" });
  });

  it("ends by itself after a silence", { timeout: 120_000 }, async () => {
    await talk({ silent: true });
    const t0 = Date.now();
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ state: "detached", timeout: 90_000 });
    assert.ok(Date.now() - t0 > 30_000, "not before the silence has lasted");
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
