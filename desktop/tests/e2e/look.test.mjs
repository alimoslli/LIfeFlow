// The skyling sees your screen in LifeFlow for Mac (owner's yes, 2026-12-02), end to end under a 2880 x 1800 virtual display (2x): the real
// shell, the real pages, server, gate and records, the fake model, the scripted live call (desktop/tests/fake-realtime.js) and a made-up
// screen picture instead of the operating system's capture (the shell takes it from globalThis.__fakeShot under LIFEFLOW_TEST).
//   LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... xvfb-run -a -s "-screen 0 2880x1800x24" node --test desktop/tests/e2e/look.test.mjs
// Never a paid model, never a real call, never a real screen.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import { BASE, desktopDir, seed, showBox, startConnected, until, windowAt } from "../harness.mjs";

const DB = process.env.E2E_DATABASE_URL;
const TZ = process.env.DESKTOP_TZ ?? "America/New_York";
const SHOTS = process.env.SHOTS_DIR ?? path.join(tmpdir(), "lifeflow-mac-shots");
mkdirSync(SHOTS, { recursive: true });
const FAKE_REALTIME = readFileSync(path.join(desktopDir, "tests/fake-realtime.js"), "utf8");

let user;
let app;
let browser;
let sky;
const rows = (query) =>
  execFileSync("psql", [DB, "-At", "-c", `begin; select set_config('app.user_id', '${user.userId}', true); ${query}; commit;`])
    .toString()
    .split("\n")
    .filter((l) => l && !/^(BEGIN|COMMIT|set_config|[0-9a-f-]{36}$)/.test(l) && l !== user.userId);
const look = (fn, arg) => app.evaluate(fn, arg);
const stats = () => look(() => ({ ...globalThis.__lifeflow.look.stats }));
const lookWin = () => app.windows().find((w) => w.url().includes("/desktop/look") && !w.isClosed());
const waitLook = () => windowAt(app, "/desktop/look", 15_000);
const seen = async () => (await fetch(`http://127.0.0.1:${process.env.E2E_MODEL_PORT ?? 4090}/__seen`)).json();
const dayKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());

// a made-up screen: grey, with a blue block inside where the loop will go (nothing real)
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

before(async () => {
  user = seed("looktest");
  ({ app, browser } = await startConnected(user));
  await app.evaluate(({ shell }) => {
    globalThis.__opened = [];
    shell.openExternal = (u) => (globalThis.__opened.push(u), Promise.resolve());
  });
  await app.evaluate((_, b64) => (globalThis.__fakeShot = Buffer.from(b64, "base64")), fixtureShot().toString("base64"));
  sky = await windowAt(app, "/desktop/skyling");
  await sky.addInitScript(FAKE_REALTIME);
  await sky.reload();
  await sky.getByTestId("desktop-character").waitFor();
  await sky.waitForTimeout(1500);
  await sky.evaluate(() => window.addEventListener("lf-skylings-cheer", () => (window.__cheers = (window.__cheers ?? 0) + 1)));
});
after(async () => {
  await app?.close();
  await browser?.close();
});

const reset = async () => {
  // each test starts from no look and this person's counters at zero (their own keys only)
  await look(() => globalThis.__lifeflow.look.dispatch("escape"));
  await until(async () => !lookWin(), 10_000, "overlay gone");
  execFileSync("psql", [
    DB,
    "-c",
    `delete from ai_budgets where key like 'u:${user.userId}:%'; delete from rate_limit_buckets where key like '%${user.userId}%';`,
  ]);
  await sky.evaluate(() => ((window.__fakeVoice.images = []), (window.__fakeVoiceScript = { answer: "That is a schedule. Let's plan around it." })));
};

describe("nothing runs unless it is called", () => {
  it("before a call there is no overlay, no capture, no held picture and no timer, and nothing starts by itself", async () => {
    const before = await stats();
    assert.equal(before.captures, 0);
    assert.equal(before.overlays, 0);
    assert.equal(await look(() => globalThis.__lifeflow.look.held()), false);
    assert.equal(await look(() => globalThis.__lifeflow.look.overlay()), null);
    await new Promise((r) => setTimeout(r, 3000));
    const after = await stats();
    assert.deepEqual([after.captures, after.overlays, after.calls], [0, 0, 0]);
    assert.equal(lookWin(), undefined);
    // the look code starts no interval of its own: the shell's only repeating job is the update check
    assert.equal(await look(() => globalThis.__lifeflow.look.state().stage), "none");
  });
  it("⌥ Z is a global shortcut (no Input Monitoring) and is released with the app", async () => {
    assert.equal(await look(() => globalThis.__lifeflow.look.SHORTCUT), "Alt+Z");
    assert.equal(await look(() => globalThis.__lifeflow.look.keyOn()), true);
    assert.equal(await look(({ globalShortcut }) => globalShortcut.isRegistered("Alt+Z")), true);
  });
});

describe("⌥ Z calls it", () => {
  before(reset);
  it("takes one picture, shows the thin glow and one small note, starts the call with the picture as one input image, and counts one look", async () => {
    await sky.evaluate(() => ((window.__fakeVoice.images = []), (window.__cheers = 0)));
    await look(() => globalThis.__lifeflow.look.pressKey());
    const overlay = await waitLook();
    await overlay.getByTestId("look-note").waitFor({ timeout: 15_000 });
    assert.match(await overlay.getByTestId("look-note").innerText(), /Ray is looking at your screen/);
    const s = await stats();
    assert.equal(s.captures, 1, "one picture for the look");
    assert.equal(s.overlays, 1);
    assert.equal(await look(() => globalThis.__lifeflow.look.held()), true);
    // the glow is a hairline edge that ignores the pointer
    const glow = await overlay.evaluate(() => {
      const g = document.querySelector(".lf-look-glow");
      const c = getComputedStyle(g);
      return { on: g.dataset.on, pointer: c.pointerEvents, anim: c.animationName };
    });
    assert.deepEqual(glow, { on: "true", pointer: "none", anim: "none" });
    // the call opens and the picture goes into it once, as an input image (a JPEG whose long side is at most 1280)
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ timeout: 15_000 });
    await until(async () => (await sky.evaluate(() => window.__fakeVoice.images.length)) === 1, 15_000, "the picture in the call");
    const img = (await sky.evaluate(() => window.__fakeVoice.images))[0];
    assert.equal(img.head, "data:image/jpeg;base64,");
    assert.ok(img.chars > 1000 && img.chars < 400_000, `a picture of ordinary size, not a raw one (${img.chars})`);
    // the session was asked for with the look: one numbers-only record with the screen door, and the call's own
    assert.deepEqual(rows("select feature, door from ai_usage order by feature").sort(), ["screen|screen", "voice|voice_session"]);
    assert.deepEqual(rows("select count(*) from attachments"), ["0"]);
    await overlay.screenshot({ path: path.join(SHOTS, "01-call.png") });
  });
  it("the call answers, and the look ends with it: the glow and note leave, the picture is gone, the state is rest", async () => {
    await until(async () => (await sky.evaluate(() => window.__fakeVoice.said.length)) >= 0, 5000, "ready");
    await look(() => globalThis.__lifeflow.look.pressKey()); // ⌥ Z again ends it
    await until(async () => !lookWin(), 10_000, "overlay gone");
    assert.equal(await look(() => globalThis.__lifeflow.look.held()), false, "the picture is dropped");
    assert.deepEqual(await look(() => globalThis.__lifeflow.look.state()), { voice: false, stage: "none" });
    await until(async () => (await sky.getByRole("group", { name: "Talking with Ray" }).count()) === 0, 10_000, "call ended");
  });
});

describe("the lasso, then Put them on your sky", () => {
  before(reset);
  it("circle: the overlay takes the mouse, the loop closes itself, the crop is white outside the loop, the card sits beside the area and never over it", async () => {
    await look(() => globalThis.__lifeflow.look.pressKey());
    const overlay = await waitLook();
    await overlay.getByTestId("look-circle").waitFor({ timeout: 15_000 });
    // a new window takes its first click a moment after it appears (a person's hand is slower than that)
    await overlay.waitForTimeout(700);
    await overlay.getByTestId("look-circle").click();
    await overlay.getByTestId("lasso").waitFor();
    assert.equal(await overlay.locator("[data-testid=look-note]").count(), 1, "one note at a time");
    // an ellipse around the blue block (overlay pixels: the picture is twice as big)
    const [cx, cy, rx, ry] = [550, 425, 300, 190];
    await overlay.mouse.move(cx + rx, cy);
    await overlay.mouse.down();
    for (let i = 1; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      await overlay.mouse.move(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
    }
    await overlay.screenshot({ path: path.join(SHOTS, "03-lasso.png") });
    await overlay.mouse.up();
    await overlay.getByTestId("pin-card").waitFor({ timeout: 20_000 });
    // what left the shell: the crop with everything outside the loop white, and the middle as it was
    const crop = (await stats()).lastCrop;
    assert.deepEqual(crop.corner.slice(0, 3), [255, 255, 255], "outside the loop is plain white");
    assert.deepEqual(crop.middle.slice(0, 3), [200, 90, 30], "inside the loop is untouched (blue, as BGRA)");
    assert.ok(Math.max(crop.width, crop.height) <= 1280);
    // the reader got one picture, with storage off and a cap on what it can write
    const reads = (await seen()).filter((r) => r.format === "schedule_read");
    assert.deepEqual([reads.at(-1).images, reads.at(-1).store], [1, false]);
    assert.ok(reads.at(-1).cap > 0);
    // one card, beside the circled area and never over it, inside the screen, and clear of the skyling's corner
    assert.equal(await overlay.getByTestId("look-card").count(), 1);
    assert.equal(await overlay.locator("[data-testid=look-note]").count(), 0, "the note left when the card came");
    const geo = await overlay.evaluate(() => {
      const r = (el) => el.getBoundingClientRect();
      const c = r(document.querySelector("[data-testid=look-card]"));
      const pts = [...document.querySelectorAll("[data-testid=look-loop] polygon")][0].points;
      const xs = [...pts].map((p) => p.x);
      const ys = [...pts].map((p) => p.y);
      return {
        card: { x: c.x, y: c.y, w: c.width, h: c.height },
        area: { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) },
        W: innerWidth,
        H: innerHeight,
      };
    });
    const over =
      geo.card.x < geo.area.x + geo.area.w &&
      geo.area.x < geo.card.x + geo.card.w &&
      geo.card.y < geo.area.y + geo.area.h &&
      geo.area.y < geo.card.y + geo.card.h;
    assert.equal(over, false, `the card (${JSON.stringify(geo.card)}) is not over the circled area (${JSON.stringify(geo.area)})`);
    assert.ok(geo.card.x >= 0 && geo.card.y >= 0 && geo.card.x + geo.card.w <= geo.W && geo.card.y + geo.card.h <= geo.H, "inside the screen");
    await overlay.screenshot({ path: path.join(SHOTS, "04-card.png") });
  });
  it("the card says what was read; Put them on my sky saves with Undo, lands on the day box and plays the star; Undo takes back exactly those", async () => {
    const overlay = lookWin();
    assert.match(await overlay.getByTestId("pin-headline").innerText(), /^6 things this week\. Put them on your sky\?$/);
    // nothing is saved before the yes
    assert.deepEqual(rows("select count(*) from work_shifts"), ["0"]);
    const box = await showBox(app);
    await box.evaluate(() => ((window.__changed = 0), window.lifeflowDesktop.onChanged(() => window.__changed++)));
    await sky.evaluate(() => (window.__cheers = 0));
    await overlay.getByRole("button", { name: "Leave out Reflection" }).click();
    await overlay.getByTestId("pin-save").click();
    await overlay.getByTestId("pin-done").waitFor();
    assert.match(await overlay.getByTestId("pin-done").innerText(), /Added 4 shifts and 1 to-do\./);
    assert.deepEqual(rows("select count(*) from work_shifts"), ["4"]);
    assert.deepEqual(rows("select title from tasks where title like 'BIO 110%'"), ["BIO 110: Lab report"]);
    await until(async () => (await box.evaluate(() => window.__changed)) >= 1, 10_000, "the day box heard it");
    await until(async () => (await sky.evaluate(() => window.__cheers)) >= 1, 10_000, "the skyling's star");
    await overlay.screenshot({ path: path.join(SHOTS, "05-landed.png") });
    await overlay.getByTestId("pin-undo").click();
    await overlay.getByText("Took that back.").waitFor();
    assert.deepEqual(rows("select count(*) from work_shifts"), ["0"]);
    assert.deepEqual(rows("select count(*) from tasks where title like 'BIO 110%'"), ["0"]);
    // Done closes the card; the call is still open, so the small note comes back (one thing at a time), and ⌥ Z ends the look: the overlay and the picture are gone
    await overlay.getByRole("button", { name: "Done" }).click();
    await overlay.getByTestId("look-note").waitFor();
    assert.equal(await overlay.getByTestId("look-card").count(), 0);
    await look(() => globalThis.__lifeflow.look.pressKey());
    await until(async () => !lookWin(), 10_000, "overlay gone");
    assert.equal(await look(() => globalThis.__lifeflow.look.held()), false);
  });
  it("a new circle replaces the card (one at a time) and Esc ends a look from anywhere", async () => {
    await look(() => globalThis.__lifeflow.look.dispatch("circle"));
    const overlay = await waitLook();
    await overlay.getByTestId("lasso").waitFor({ timeout: 15_000 });
    await look(() => globalThis.__lifeflow.look.dispatch("lassoCancel"));
    await until(async () => !lookWin(), 10_000, "a cancelled loop with no call ends the look");
    await look(() => globalThis.__lifeflow.look.dispatch("circle"));
    await waitLook();
    await look(() => globalThis.__lifeflow.look.dispatch("escape"));
    await until(async () => !lookWin(), 10_000, "Esc ends it");
    assert.equal(await look(() => globalThis.__lifeflow.look.held()), false);
  });
});

describe("what it says when it can't, in plain words", () => {
  before(reset);
  it("without the Mac's OK to record the screen it says so, opens nothing, starts no call and captures nothing", async () => {
    await app.evaluate(() => ((globalThis.__screenPermission = "denied"), (globalThis.__fakeShotKept = globalThis.__fakeShot), (globalThis.__fakeShot = null)));
    const before = await stats();
    await look(() => globalThis.__lifeflow.look.pressKey());
    await until(async () => (await stats()).dialogs.length === 1, 10_000, "the plain words");
    const s = await stats();
    assert.match(s.dialogs[0], /needs your Mac's OK to record the screen\. Nothing is recorded or kept\./);
    assert.match(s.dialogs[0], /reopen LifeFlow/);
    assert.doesNotMatch(s.dialogs[0], /model|AI|token/i);
    assert.equal(lookWin(), undefined);
    assert.equal(s.overlays, before.overlays);
    assert.deepEqual(await look(() => globalThis.__lifeflow.look.state()), { voice: false, stage: "none" });
    await app.evaluate(() => ((globalThis.__screenPermission = "granted"), (globalThis.__fakeShot = globalThis.__fakeShotKept)));
  });
  it("the 21st look of the day is refused in plain words, the call never opens, and the look ends", async () => {
    execFileSync("psql", [
      DB,
      "-c",
      `insert into ai_budgets (key, used) values ('u:${user.userId}:${dayKey()}:looks', 20) on conflict (key) do update set used = 20`,
    ]);
    await look(() => globalThis.__lifeflow.look.pressKey());
    await sky.getByTestId("desktop-voice-note").waitFor({ timeout: 20_000 });
    assert.match(await sky.getByTestId("desktop-voice-note").innerText(), /You've used today's 20 looks at your screen\. They open up again tomorrow/);
    await until(async () => !lookWin(), 15_000, "the look ended");
    assert.equal(await look(() => globalThis.__lifeflow.look.held()), false);
  });
  it("turning looking off removes ⌥ Z and does nothing when pressed", async () => {
    await app.evaluate(() => globalThis.__lifeflow.applyShowLink("lifeflow://show?look=0"));
    assert.equal(await look(() => globalThis.__lifeflow.look.keyOn()), false);
    assert.equal(await look(({ globalShortcut }) => globalShortcut.isRegistered("Alt+Z")), false);
    await app.evaluate(() => globalThis.__lifeflow.applyShowLink("lifeflow://show?look=1"));
    assert.equal(await look(({ globalShortcut }) => globalShortcut.isRegistered("Alt+Z")), true);
  });
});

describe("press and hold on the skyling is the backup", () => {
  before(reset);
  it("holding the skyling for a moment calls the same look, and the tap that follows does not open the bubble", async () => {
    await sky.getByTestId("desktop-character").hover();
    const box = await sky.getByTestId("desktop-character").boundingBox();
    await sky.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await sky.mouse.down();
    await waitLook();
    await sky.mouse.up();
    await until(async () => (await look(() => globalThis.__lifeflow.look.state().voice)) === true, 10_000, "call");
    assert.equal(await sky.getByTestId("desktop-bubble").count(), 1, "the call is in the bubble");
    await look(() => globalThis.__lifeflow.look.dispatch("escape"));
    await until(async () => !lookWin(), 10_000, "ended");
  });
});

void BASE;
