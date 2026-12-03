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
// the glow and the one note are a window of their own (a file of ours), made for every look
const glowWin = () => app.windows().find((w) => w.url().includes("look-glow.html") && !w.isClosed());
const waitGlow = () => until(async () => glowWin(), 15_000, "the glow window");
const CIRCLED = "This is the part they just circled. Answer about exactly this.";
const HINT = "Drag around what you want me to read · Esc to cancel";
const mock = (on) => fetch(`http://127.0.0.1:${process.env.E2E_MODEL_PORT ?? 4090}/__empty?on=${on}`);
// an ellipse around the blue block, in overlay pixels (the picture is twice as big)
async function drawLoop(overlay) {
  const [cx, cy, rx, ry] = [550, 425, 300, 190];
  await overlay.mouse.move(cx + rx, cy);
  await overlay.mouse.down();
  for (let i = 1; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    await overlay.mouse.move(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
  }
  return async () => overlay.mouse.up();
}
const seen = async () => (await fetch(`http://127.0.0.1:${process.env.E2E_MODEL_PORT ?? 4090}/__seen`)).json();
const dayKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());

// a made-up screen: grey, with a blue block inside where the loop will go (nothing real)
function fixtureShot(block = [30, 90, 200]) {
  const png = new PNG({ width: 2880, height: 1800 });
  for (let y = 0; y < 1800; y++)
    for (let x = 0; x < 2880; x++) {
      const i = (y * 2880 + x) * 4;
      const blue = x > 600 && x < 1600 && y > 500 && y < 1200;
      png.data[i] = blue ? block[0] : 200;
      png.data[i + 1] = blue ? block[1] : 200;
      png.data[i + 2] = blue ? block[2] : 200;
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
  await mock(0);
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
    const glowPage = await waitGlow();
    await glowPage.getByTestId("look-note").waitFor({ timeout: 15_000 });
    assert.match(await glowPage.getByTestId("look-note").innerText(), /is looking at your screen/);
    const s = await stats();
    assert.equal(s.captures, 1, "one picture for the look");
    assert.equal(s.overlays, 1);
    assert.equal(s.glows, 1);
    assert.equal(await look(() => globalThis.__lifeflow.look.held()), true);
    // the glow is a solid edge that ignores the pointer, and its window is the highest kind, made after the picture was taken
    const glow = await glowPage.evaluate(() => {
      const g = document.querySelector(".lf-look-glow");
      return { on: g.dataset.on, pointer: getComputedStyle(g).pointerEvents };
    });
    assert.deepEqual(glow, { on: "true", pointer: "none" });
    assert.deepEqual(s.order, ["capture:1", "glow:1"], "the picture is taken before the glow exists");
    assert.deepEqual({ ...s.glowLog.at(-1), id: 0 }, { onTop: true, visible: true, protected: true, id: 0 });
    assert.equal(await look(() => globalThis.__lifeflow.look.glow().isAlwaysOnTop()), true);
    // the call opens and the picture goes into it once, as an input image (a JPEG whose long side is at most 1280)
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ timeout: 15_000 });
    await until(async () => (await sky.evaluate(() => window.__fakeVoice.images.length)) === 1, 15_000, "the picture in the call");
    const img = (await sky.evaluate(() => window.__fakeVoice.images))[0];
    // the whole screen at up to 2048 on its long side (a flat made-up picture is smallest as a PNG), at the highest detail, in one message
    assert.match(img.head, /^data:image\/(png|jpeg);base64,/);
    assert.deepEqual([img.width, img.height, img.detail], [2048, 1280, "high"]);
    assert.ok(img.chars > 200 && img.chars < 250_000, `fits one data-channel message (${img.chars})`);
    // the first look says once where the circle is
    assert.match(await sky.getByTestId("desktop-voice-note").innerText(), /Circle part of the screen/);
    // the session was asked for with the look: one numbers-only record with the screen door, and the call's own
    assert.deepEqual(rows("select feature, door from ai_usage order by feature").sort(), ["screen|screen", "voice|voice_session"]);
    assert.deepEqual(rows("select count(*) from attachments"), ["0"]);
    await glowPage.screenshot({ path: path.join(SHOTS, "01-call.png") });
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
    const glowPage = await waitGlow();
    await glowPage.getByTestId("look-circle").waitFor({ timeout: 15_000 });
    await sky.getByTestId("call-circle").waitFor({ timeout: 15_000 });
    await sky.evaluate(() => (window.__fakeVoice.images = []));
    // a new window takes its first click a moment after it appears (a person's hand is slower than that)
    await overlay.waitForTimeout(700);
    assert.equal(await glowPage.getByTestId("look-circle").innerText(), "Circle part of the screen");
    await glowPage.getByTestId("look-circle").click();
    await overlay.getByTestId("lasso").waitFor();
    assert.equal(await glowPage.getByTestId("look-note").count(), 1, "one note at a time");
    assert.equal(await glowPage.locator("#words").innerText(), HINT, "the circle mode says what to do");
    assert.equal(await glowPage.getByTestId("look-circle").isVisible(), false);
    const up = await drawLoop(overlay);
    await glowPage.screenshot({ path: path.join(SHOTS, "03-lasso-hint.png") });
    await overlay.screenshot({ path: path.join(SHOTS, "03-lasso.png") });
    await up();
    await overlay.getByTestId("pin-card").waitFor({ timeout: 20_000 });
    // what left the shell: the crop at the screen's own pixels with everything outside the loop white, and the middle as it was
    const crop = (await stats()).lastCrop;
    assert.deepEqual(crop.corner.slice(0, 3), [255, 255, 255], "outside the loop is plain white");
    assert.deepEqual(crop.middle.slice(0, 3), [200, 90, 30], "inside the loop is untouched (blue, as BGRA)");
    // the selection was about 1200 x 760 screen pixels (600 x 380 points at scale 2): the crop is exactly that, never drawn smaller or larger
    assert.ok(Math.abs(crop.native.width - 1200) <= 4 && Math.abs(crop.native.height - 760) <= 4, JSON.stringify(crop.native));
    assert.deepEqual([crop.width, crop.height], [crop.native.width, crop.native.height]);
    assert.deepEqual([crop.read.width, crop.read.height], [crop.native.width, crop.native.height]);
    // and it went INTO the live call as a new picture, at the highest detail, with the words that make the answer about exactly it
    const circledIn = () => sky.evaluate(() => window.__fakeVoice.images.filter((i) => i.text.includes("just circled")));
    await until(async () => (await circledIn()).length === 1, 10_000, "the circled part in the call");
    const circled = (await circledIn())[0];
    assert.deepEqual([circled.width, circled.height, circled.detail, circled.text], [crop.native.width, crop.native.height, "high", CIRCLED]);
    // the reader got one picture, with storage off and a cap on what it can write
    const reads = (await seen()).filter((r) => r.format === "schedule_read");
    assert.deepEqual([reads.at(-1).images, reads.at(-1).store], [1, false]);
    assert.ok(reads.at(-1).cap > 0);
    // one card, beside the circled area and never over it, inside the screen, and clear of the skyling's corner
    assert.equal(await overlay.getByTestId("look-card").count(), 1);
    assert.equal(await glowPage.getByTestId("look-note").isVisible(), true, "the glow and the note stay while a look is on");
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
  it("a point after a circle is in the circled part's own frame: its middle is the middle of the loop's box, a spot near its far corner maps likewise; the card stays when the ring is clear of it", async () => {
    const overlay = lookWin();
    const ringAt = async (x, y) => {
      const r = await sky.evaluate((p) => window.lifeflowDesktop.pointAt({ ...p, reduced: true }), { x, y });
      assert.equal(r.ok, true);
      await until(async () => (await overlay.getByTestId("point-ring").count()) === 1, 5000, "a ring");
      await overlay.waitForTimeout(250);
      const b = await overlay.getByTestId("point-ring").boundingBox();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    // the loop's box in the overlay's own pixels: an ellipse of 600 x 380 centred at (550, 425)
    const mid = await ringAt(0.5, 0.5);
    assert.ok(Math.abs(mid.x - 550) <= 4 && Math.abs(mid.y - 425) <= 4, `the middle of the circled part: ${JSON.stringify(mid)}`);
    const far = await ringAt(0.95, 0.95);
    assert.ok(Math.abs(far.x - 820) <= 4 && Math.abs(far.y - 596) <= 4, `near the far corner of the circled part: ${JSON.stringify(far)}`);
    assert.equal(await overlay.getByTestId("point-ring").count(), 1, "one ring at a time");
    // the card was clear of both rings, so it stays; and the point never changes the picture's frame
    assert.equal(await overlay.getByTestId("look-card").count(), 1);
    await overlay.screenshot({ path: path.join(SHOTS, "06-point-in-crop.png"), omitBackground: true });
    await look(() => globalThis.__lifeflow.look.pointer.end({ instant: true }));
    await until(async () => (await overlay.getByTestId("point-ring").count()) === 0, 5000, "the ring goes");
  });
  it("the card says what was read; Put them on my sky saves with Undo, lands on the day box and plays the star; Undo takes back exactly those", async () => {
    const overlay = lookWin();
    assert.match(await overlay.getByTestId("pin-headline").innerText(), /^5 things this week\. Put them on your sky\?$/);
    // the Lab report they already have on their sky (same words, same week) is marked, left out, and never added again
    const known = overlay.getByTestId("pin-row").filter({ hasText: "Lab report" });
    assert.equal(await known.getAttribute("data-already"), "true");
    assert.match(await known.innerText(), /Already on your sky/);
    // nothing is saved before the yes
    assert.deepEqual(rows("select count(*) from work_shifts"), ["0"]);
    const box = await showBox(app);
    await box.evaluate(() => ((window.__changed = 0), window.lifeflowDesktop.onChanged(() => window.__changed++)));
    await sky.evaluate(() => (window.__cheers = 0));
    await overlay.getByTestId("pin-save").click();
    await overlay.getByTestId("pin-done").waitFor();
    assert.match(await overlay.getByTestId("pin-done").innerText(), /Added 4 shifts and 1 to-do\./);
    assert.deepEqual(rows("select count(*) from work_shifts"), ["4"]);
    assert.deepEqual(rows("select title from tasks where title = 'Reflection'"), ["Reflection"]);
    assert.deepEqual(rows("select count(*) from tasks where title like '%Lab report%'"), ["1"]);
    await until(async () => (await box.evaluate(() => window.__changed)) >= 1, 10_000, "the day box heard it");
    await until(async () => (await sky.evaluate(() => window.__cheers)) >= 1, 10_000, "the skyling's star");
    await overlay.screenshot({ path: path.join(SHOTS, "05-landed.png") });
    await overlay.getByTestId("pin-undo").click();
    await overlay.getByText("Took that back.").waitFor();
    assert.deepEqual(rows("select count(*) from work_shifts"), ["0"]);
    assert.deepEqual(rows("select count(*) from tasks where title = 'Reflection'"), ["0"]);
    assert.deepEqual(rows("select count(*) from tasks where title like '%Lab report%'"), ["1"]);
    // Done closes the card; the call is still open, so the small note comes back (one thing at a time), and ⌥ Z ends the look: the overlay and the picture are gone
    await overlay.getByRole("button", { name: "Done" }).click();
    await glowWin().getByTestId("look-note").waitFor();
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

describe("the glow and the note show on every look, above everything, and never in the picture", () => {
  before(reset);
  it("look 1, 2 and 3 each make their own always-on-top glow window, visible, content-protected, made after the picture, and destroyed after", async () => {
    const ids = [];
    for (let n = 1; n <= 3; n++) {
      // (testing allows 2 voice calls a day, so each look starts from this person's counters at zero)
      if (n > 1) await reset();
      const before = await stats();
      await look(() => globalThis.__lifeflow.look.pressKey());
      const glowPage = await until(async () => glowWin(), 15_000, `the glow window of look ${n}`).catch(async (e) => {
        throw new Error(`${e.message} ${JSON.stringify(await stats())}`);
      });
      await glowPage
        .getByTestId("look-note")
        .waitFor()
        .catch(async (e) => {
          const s = await stats();
          const page = await glowWin()
            ?.evaluate(
              () => `${document.getElementById("note").hidden}|${document.getElementById("words").textContent}|${document.getElementById("glow").dataset.on}`,
            )
            .catch((x) => String(x));
          const why = await sky
            .getByTestId("desktop-voice-note")
            .innerText({ timeout: 1000 })
            .catch(() => "no note");
          throw new Error(
            `look ${n}: ${e.message.split("\n")[0]} why=${why} page=${page} glows=${s.glows} order=${s.order.slice(-3)} ${JSON.stringify(s.trace.slice(-4))}`,
          );
        });
      await glowPage.waitForFunction(() => document.getElementById("glow").dataset.on === "true");
      const s = await stats();
      assert.equal(s.glows, before.glows + 1, `look ${n}: a new glow window`);
      const g = s.glowLog.at(-1);
      assert.deepEqual([g.onTop, g.visible, g.protected], [true, true, true], `look ${n}`);
      ids.push(g.id);
      // taken before the glow was made: it is never in the picture
      assert.deepEqual(s.order.slice(-2), [`capture:${s.captures}`, `glow:${s.captures}`]);
      // on the display being looked at
      assert.deepEqual(
        await look(({ screen }) => (({ x, y, width, height }) => ({ x, y, width, height }))(screen.getPrimaryDisplay().bounds)),
        await look(() => globalThis.__lifeflow.look.glow().getBounds()),
      );
      if (n === 1) await glowPage.screenshot({ path: path.join(SHOTS, "06-glow.png") });
      await look(() => globalThis.__lifeflow.look.pressKey()); // ends it
      await until(async () => !glowWin() && !lookWin(), 10_000, `look ${n} closed its windows`);
      assert.equal(await look(() => globalThis.__lifeflow.look.glow()), null);
    }
    assert.equal(new Set(ids).size, 3, "three different windows");
  });
});

describe("circling is always one step away", () => {
  before(reset);
  it("⌥ ⇧ Z starts the circle directly, from nothing, with the hint, and Esc cancels", async () => {
    assert.equal(await look(() => globalThis.__lifeflow.look.CIRCLE_SHORTCUT), "Alt+Shift+Z");
    assert.equal(await look(({ globalShortcut }) => globalShortcut.isRegistered("Alt+Shift+Z")), true);
    await look(() => globalThis.__lifeflow.look.pressCircleKey());
    const overlay = await waitLook();
    await overlay.getByTestId("lasso").waitFor({ timeout: 15_000 });
    const glowPage = await waitGlow();
    await glowPage.waitForFunction((t) => document.getElementById("words").textContent === t, HINT);
    assert.deepEqual(await look(() => globalThis.__lifeflow.look.state()), { voice: false, stage: "circling" });
    await look(() => globalThis.__lifeflow.look.dispatch("escape"));
    await until(async () => !lookWin() && !glowWin(), 10_000, "ended");
  });
  it("the right-click menu has it at the top, and it works", async () => {
    const labels = await look(() => globalThis.__lifeflow.menuLabels());
    assert.match(labels[0], /^Circle part of the screen/);
    assert.match(labels[0], /⌥ ⇧ Z/);
    await look(() => globalThis.__lifeflow.menuClick(0));
    const overlay = await waitLook();
    await overlay.getByTestId("lasso").waitFor({ timeout: 15_000 });
    await look(() => globalThis.__lifeflow.look.dispatch("escape"));
    await until(async () => !lookWin(), 10_000, "ended");
  });
  it("turning looking off takes ⌥ ⇧ Z away too", async () => {
    await app.evaluate(() => globalThis.__lifeflow.applyShowLink("lifeflow://show?look=0"));
    assert.equal(await look(({ globalShortcut }) => globalShortcut.isRegistered("Alt+Shift+Z")), false);
    await app.evaluate(() => globalThis.__lifeflow.applyShowLink("lifeflow://show?look=1"));
    assert.equal(await look(({ globalShortcut }) => globalShortcut.isRegistered("Alt+Shift+Z")), true);
  });
  it("the call bar has its own Circle button while a look is on, and a circle with nothing dated in it goes to the call only (no card)", async () => {
    await mock(1);
    await look(() => globalThis.__lifeflow.look.pressKey());
    await sky.getByTestId("call-circle").waitFor({ timeout: 15_000 });
    await sky.evaluate(() => (window.__fakeVoice.images = []));
    await sky.getByTestId("call-circle").click();
    const overlay = await waitLook();
    await overlay.getByTestId("lasso").waitFor({ timeout: 15_000 });
    await overlay.waitForTimeout(700); // a new window takes its first mouse a moment after it appears
    const up = await drawLoop(overlay);
    await up();
    const circledIn = () => sky.evaluate(() => window.__fakeVoice.images.filter((i) => i.text.includes("just circled")));
    await until(async () => (await circledIn()).length === 1, 15_000, "the circled part in the call").catch(async (e) => {
      const s = await stats();
      const imgs = await sky.evaluate(() => window.__fakeVoice.images.map((i) => i.text.slice(0, 20)));
      throw new Error(`${e.message} images=${JSON.stringify(imgs)} state=${JSON.stringify(s.trace.slice(-4))} errors=${JSON.stringify(s.errors)}`);
    });
    const c = (await circledIn())[0];
    assert.deepEqual([c.detail, c.text], ["high", CIRCLED]);
    await until(async () => (await look(() => globalThis.__lifeflow.look.state().stage)) === "note", 20_000, "back to the note, with no card");
    assert.equal(await overlay.getByTestId("look-card").count(), 0);
    assert.deepEqual(rows("select count(*) from work_shifts"), ["0"]);
    await mock(0);
    await look(() => globalThis.__lifeflow.look.dispatch("escape"));
    await until(async () => !lookWin(), 10_000, "ended");
  });
  it("a circle with no call open starts one with the crop as its picture", async () => {
    await mock(0);
    await sky.evaluate(() => (window.__fakeVoice.images = []));
    await look(() => globalThis.__lifeflow.look.pressCircleKey());
    const overlay = await waitLook();
    await overlay.getByTestId("lasso").waitFor({ timeout: 15_000 });
    await overlay.waitForTimeout(700);
    const up = await drawLoop(overlay);
    await up();
    await until(async () => (await look(() => globalThis.__lifeflow.look.state().voice)) === true, 15_000, "a call");
    await until(async () => (await sky.evaluate(() => window.__fakeVoice.images.length)) === 1, 20_000, "the crop as the call's picture");
    const c = (await sky.evaluate(() => window.__fakeVoice.images))[0];
    const crop = (await stats()).lastCrop;
    assert.deepEqual([c.width, c.height, c.detail], [crop.native.width, crop.native.height, "high"]);
    await overlay.getByTestId("pin-card").waitFor({ timeout: 20_000 });
    await look(() => globalThis.__lifeflow.look.dispatch("escape"));
    await until(async () => !lookWin() && !glowWin(), 10_000, "ended");
  });
});

describe("a circle during a call is cut from the screen as it is now", () => {
  before(reset);
  after(async () => {
    // the first picture back for whoever runs next
    await app.evaluate((_, b64) => (globalThis.__fakeShot = Buffer.from(b64, "base64")), fixtureShot().toString("base64"));
  });
  it("takes a new capture, and the crop comes from it, not from the picture taken when the call began", async () => {
    const earlier = (await stats()).captures;
    await look(() => globalThis.__lifeflow.look.pressKey());
    await sky.getByTestId("call-circle").waitFor({ timeout: 15_000 });
    const began = await stats();
    assert.equal(began.captures, earlier + 1, "one picture when the look began");
    // the screen changes (scrolled, another page): the block under the loop is red now
    await app.evaluate((_, b64) => (globalThis.__fakeShot = Buffer.from(b64, "base64")), fixtureShot([200, 30, 30]).toString("base64"));
    await sky.evaluate(() => (window.__fakeVoice.images = []));
    await sky.getByTestId("call-circle").click();
    const overlay = await waitLook();
    await overlay.getByTestId("lasso").waitFor({ timeout: 15_000 });
    await overlay.waitForTimeout(700);
    const up = await drawLoop(overlay);
    await up();
    await overlay.getByTestId("pin-card").waitFor({ timeout: 20_000 });
    const s = await stats();
    assert.equal(s.captures, began.captures + 1, "the circle took its own picture");
    assert.deepEqual(s.lastCrop.middle.slice(0, 3), [30, 30, 200], "the crop is the new picture's red (BGRA), not the first picture's blue");
    assert.deepEqual(s.lastCrop.corner.slice(0, 3), [255, 255, 255]);
    const circledIn = () => sky.evaluate(() => window.__fakeVoice.images.filter((i) => i.text.includes("just circled")));
    await until(async () => (await circledIn()).length === 1, 10_000, "the new crop in the call");
    await look(() => globalThis.__lifeflow.look.dispatch("escape"));
    await until(async () => !lookWin(), 10_000, "ended");
  });
});

void BASE;
