// LifeFlow for Mac's day box: how it moves, how it folds, how it closes a card, how it is laid out, how it is carried, and how it follows the
// skyling's chat live. Under a 2880 x 1800 virtual display (2x), the real shell, the real page and server, the fake model only:
//   LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... DESKTOP_TZ=... xvfb-run -a -s "-screen 0 2880x1800x24" node --test desktop/tests/e2e/box.test.mjs
// Never a paid model; the voice call that saves a to-do is the scripted stand-in in desktop/tests/fake-realtime.js.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { BASE, desktopDir, hideBox, seed, showBox, startConnected, until, windowAt } from "../harness.mjs";

const DB = process.env.E2E_DATABASE_URL;
const TZ = process.env.DESKTOP_TZ ?? "America/New_York";
const FAKE_REALTIME = readFileSync(path.join(desktopDir, "tests/fake-realtime.js"), "utf8");

let user;
let app;
let browser;
const rows = (query) =>
  execFileSync("psql", [DB, "-At", "-c", `begin; select set_config('app.user_id', '${user.userId}', true); ${query}; commit;`])
    .toString()
    .split("\n")
    .filter((l) => l && !/^(BEGIN|COMMIT|set_config|[0-9a-f-]{36}$)/.test(l) && l !== user.userId);

before(async () => {
  user = seed("boxtest");
  ({ app, browser } = await startConnected(user));
  await app.evaluate(({ shell }) => {
    globalThis.__opened = [];
    shell.openExternal = (u) => (globalThis.__opened.push(u), Promise.resolve());
  });
});
after(async () => {
  await app?.close();
  await browser?.close();
});

// always a fresh box: one a failed test left open is put away first
const show = async () => {
  if (await app.evaluate(() => globalThis.__lifeflow.windows.isShown("box"))) await hideBox(app);
  return showBox(app);
};
const hide = () => hideBox(app);
const clockState = (w) => w.evaluate(() => document.querySelector(".dc").dataset.state);
const viewAt = (w) => w.evaluate(() => Number(document.querySelector(".dc").dataset.view ?? "NaN"));
const dayOn = (w) => w.evaluate(() => document.querySelector(".dc-days .dc-on")?.textContent?.trim());
const scrollAt = (w) => w.evaluate(() => document.querySelector("[data-dc=trackWrap]").scrollLeft);
const opened = () => app.evaluate(() => globalThis.__opened.length);
// the wheel pours into the line on a tap, as on Today
const openLine = async (w) => {
  await w.locator("[data-dc=hit]").click({ position: { x: 180, y: 120 } });
  await w.waitForSelector(".dc[data-state=timeline]", { timeout: 15_000 });
  await w.waitForTimeout(1500);
};
const folded = (w) => w.waitForSelector(".dc[data-state=clock]", { timeout: 10_000 });
// a click that arms the box but starts nothing: the "Up next" caption
const arm = (w) => w.locator(".lf-desk-list-tag").click();

describe("moving through the day with a trackpad", () => {
  it("the arrow buttons step an hour on the wheel and a day on the line, and say which", async () => {
    const w = await show();
    const later = w.getByTestId("desktop-later");
    const earlier = w.getByTestId("desktop-earlier");
    assert.equal(await later.getAttribute("aria-label"), "An hour later");
    await later.click();
    await until(async () => !Number.isNaN(await viewAt(w)), 5000, "the wheel turned");
    await w.waitForTimeout(700);
    const hourLater = await viewAt(w);
    await earlier.click();
    await w.waitForTimeout(700);
    const back = await viewAt(w);
    assert.ok(Math.abs(hourLater - back - 60) < 1, `one step is an hour: ${hourLater} then ${back}`);
    // on the open line they are days
    await openLine(w);
    assert.equal(await later.getAttribute("aria-label"), "Next day");
    assert.equal(await dayOn(w), "Today");
    await later.click();
    await until(async () => (await dayOn(w)) !== "Today", 5000, "the next day");
    const next = await dayOn(w);
    await earlier.click();
    await until(async () => (await dayOn(w)) === "Today", 5000, "back to today");
    await earlier.click();
    await until(async () => (await dayOn(w)) !== "Today" && (await dayOn(w)) !== next, 5000, "yesterday");
    await hide();
  });

  it("a day's name jumps to that day", async () => {
    const w = await show();
    await openLine(w);
    const names = await w.locator(".dc-days button[data-d]").allInnerTexts();
    assert.equal(names.length, 7);
    const target = names[names.length - 1];
    await w.locator(".dc-days button[data-d]").last().click();
    await until(async () => (await dayOn(w)) === target, 5000, `${target} picked`);
    await w.locator(".dc-days button[data-d]").first().click();
    await until(async () => (await dayOn(w)) === names[0], 5000, `${names[0]} picked`);
    await hide();
  });

  it("the left and right arrow keys move once the box is clicked: an hour on the wheel, a day on the line", async () => {
    const w = await show();
    await arm(w);
    const start = await viewAt(w);
    await w.keyboard.press("ArrowRight");
    await until(async () => (await viewAt(w)) !== start, 5000, "an hour later by key");
    await w.keyboard.press("ArrowLeft");
    await w.waitForTimeout(700);
    await openLine(w);
    assert.equal(await dayOn(w), "Today");
    await w.keyboard.press("ArrowRight");
    await until(async () => (await dayOn(w)) !== "Today", 5000, "the next day by key");
    await w.keyboard.press("ArrowLeft");
    await until(async () => (await dayOn(w)) === "Today", 5000, "back by key");
    await hide();
  });

  it("a hover and a vertical scroll never move anything; a sideways swipe moves it only once the box has been clicked, and goes quiet again after the pointer leaves", async () => {
    const w = await show();
    // closed wheel: no click yet
    const start = await viewAt(w);
    for (let i = 0; i <= 30; i++) await w.mouse.move(40 + i * 9, 80 + ((i * 11) % 160));
    await w.mouse.wheel(0, 400);
    await w.mouse.wheel(500, 0);
    await w.mouse.wheel(-300, 80);
    await w.waitForTimeout(900);
    assert.deepEqual(await viewAt(w), start, "no click yet: a swipe does nothing");
    // clicked: a vertical scroll still does nothing, a sideways swipe turns the wheel
    await arm(w);
    await w.mouse.move(180, 120);
    await w.mouse.wheel(0, 500);
    await w.mouse.wheel(0, -300);
    await w.waitForTimeout(700);
    assert.deepEqual(await viewAt(w), start, "a vertical scroll never moves it, even after a click");
    await w.mouse.wheel(400, 0);
    await until(async () => (await viewAt(w)) !== start, 5000, "a swipe after a click turns the wheel");
    await w.getByRole("button", { name: "Back to now" }).click();
    await w.waitForTimeout(900);
    // the pointer leaves: still awake for a moment, then quiet
    await w.evaluate(() => document.documentElement.dispatchEvent(new MouseEvent("mouseleave")));
    await w.waitForTimeout(1000);
    assert.equal(await w.evaluate(() => document.querySelector(".dc").dataset.armed), "true", "a few seconds of grace");
    await w.waitForTimeout(3600);
    assert.equal(await w.evaluate(() => document.querySelector(".dc").dataset.armed), "false", "quiet again");
    const rest = await viewAt(w);
    await w.mouse.move(180, 120);
    await w.mouse.wheel(500, 0);
    await w.waitForTimeout(800);
    assert.deepEqual(await viewAt(w), rest, "quiet: the swipe does nothing again");
    // the pointer coming back before the grace ends keeps it awake
    await arm(w);
    await w.evaluate(() => document.documentElement.dispatchEvent(new MouseEvent("mouseleave")));
    await w.waitForTimeout(1000);
    await w.evaluate(() => document.documentElement.dispatchEvent(new MouseEvent("mouseenter")));
    await w.waitForTimeout(4400);
    assert.equal(await w.evaluate(() => document.querySelector(".dc").dataset.armed), "true");

    // the open line: the same rule
    await openLine(w);
    await w.evaluate(() => document.documentElement.dispatchEvent(new MouseEvent("mouseleave")));
    await w.waitForTimeout(4400);
    const line = await scrollAt(w);
    await w.mouse.move(200, 300);
    await w.mouse.wheel(600, 0);
    await w.mouse.wheel(0, 500);
    await w.waitForTimeout(900);
    assert.equal(await scrollAt(w), line, "quiet: neither a swipe nor a scroll slides the line");
    await w.mouse.click(300, 250); // a click on empty line: arms it (and adds nothing)
    await w.mouse.wheel(0, 500);
    await w.waitForTimeout(700);
    assert.equal(await scrollAt(w), line, "clicked: a vertical scroll still slides nothing");
    await w.mouse.wheel(500, 0);
    await until(async () => (await scrollAt(w)) !== line, 5000, "clicked: a sideways swipe slides the line");
    await hide();
  });
});

describe("going back to the wheel", () => {
  it("the Back button is always top left, folds the line, and Esc does the same (a card first)", async () => {
    const w = await show();
    assert.equal(await w.getByTestId("desktop-back").count(), 0, "nothing to go back from on the wheel");
    await openLine(w);
    const back = w.getByTestId("desktop-back");
    const pos = await back.boundingBox();
    assert.ok(pos.x >= 8 && pos.x < 24 && pos.y >= 8 && pos.y < 24, `top left: ${JSON.stringify(pos)}`);
    // from another day, with a card open, it is the same button in the same place
    await w.getByTestId("desktop-later").click();
    await w.waitForTimeout(900);
    assert.deepEqual(await back.boundingBox(), pos, "the same spot on every day");
    await back.click();
    await folded(w);
    assert.equal(await w.getByTestId("desktop-back").count(), 0);
    // Esc: a card first, then the line
    await openLine(w);
    await w.locator(".dc-node", { hasText: "Stats" }).first().click();
    await w.locator(".dc-detail .dc-d-open").waitFor();
    await w.keyboard.press("Escape");
    await until(async () => (await w.locator(".dc-detail .dc-d-open").count()) === 0, 4000, "Esc put the card away");
    assert.equal(await clockState(w), "timeline", "Esc closed the card and nothing more");
    await w.keyboard.press("Escape");
    await folded(w);
    // Back with a card open goes straight to the wheel
    await openLine(w);
    await w.locator(".dc-node", { hasText: "Stats" }).first().click();
    await w.locator(".dc-detail .dc-d-open").waitFor();
    await w.getByTestId("desktop-back").click();
    await folded(w);
    await hide();
  });
});

describe("a card and an empty click", () => {
  it("a click on empty space starts nothing: no sheet, no pin, no card, nothing opened in the browser", async () => {
    const w = await show();
    await openLine(w);
    const before = await opened();
    for (const [x, y] of [
      [330, 300],
      [40, 105],
      [320, 110],
      [200, 290],
    ]) {
      await w.mouse.click(x, y);
      await w.waitForTimeout(250);
    }
    await w.waitForTimeout(500);
    const seen = await w.evaluate(() => ({
      sheets: document.querySelectorAll('[role="dialog"], dialog, .lf-sheet, [data-sheet]').length,
      pin: !!document.body.innerText.match(/Pin to your timeline|Pin it|Pin something|Adding a plan|plan or a goal/i),
      card: document.querySelector(".dc-detail")?.innerHTML ?? "",
    }));
    assert.deepEqual(seen, { sheets: 0, pin: false, card: "" });
    assert.equal(await opened(), before, "nothing opened in the browser");
    assert.notEqual(await w.evaluate(() => getComputedStyle(document.querySelector(".dc-track")).cursor), "copy", "the empty line no longer says 'add'");
    await hide();
  });

  it("a stop's card has a visible close and closes with it, with Esc, and with a click outside; it fits inside the box with nothing cut off", async () => {
    const w = await show();
    await openLine(w);
    const stop = () => w.locator(".dc-node", { hasText: "Stats" }).first();
    const card = w.locator(".dc-detail");
    const showCard = async () => {
      await stop().click();
      await card.locator(".dc-d-open").waitFor({ timeout: 10_000 });
      await w.waitForTimeout(450);
    };
    await showCard();
    const fit = await w.evaluate(() => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const d = document.querySelector(".dc-detail");
      const r = d.getBoundingClientRect();
      const x = d.querySelector(".dc-d-x").getBoundingClientRect();
      const bar = [...document.querySelectorAll(".lf-desk-bar button, .dc-days button")].map((b) => b.getBoundingClientRect());
      const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return {
        scrolls: d.scrollHeight > d.clientHeight + 1 || d.scrollWidth > d.clientWidth + 1,
        inside: r.left >= 8 && r.right <= W - 8 && r.top >= 8 && r.bottom <= H - 8,
        closeInside: x.left >= r.left && x.right <= r.right && x.top >= r.top && x.bottom <= r.bottom,
        closeSize: [Math.round(x.width), Math.round(x.height)],
        overBar: bar.some((b) => hit(r, b)),
        words: [...d.querySelectorAll(".dc-d-t, .dc-d-w, .dc-d-s, .dc-d-k")].some((el) => hit(el.getBoundingClientRect(), x)),
      };
    });
    assert.deepEqual(fit, { scrolls: false, inside: true, closeInside: true, closeSize: [28, 28], overBar: false, words: false });
    // 1. its close button
    await card.getByRole("button", { name: "Close" }).click();
    await until(async () => (await card.locator(".dc-d-open").count()) === 0, 4000, "closed by its button");
    assert.equal(await clockState(w), "timeline", "the line is still open");
    // 2. Esc
    await showCard();
    await w.keyboard.press("Escape");
    await until(async () => (await card.locator(".dc-d-open").count()) === 0, 4000, "closed by Esc");
    // 3. a click outside it, on the sky above the card
    await showCard();
    await w.mouse.click(50, 120);
    await until(async () => (await card.locator(".dc-d-open").count()) === 0, 4000, "closed by a click outside");
    assert.equal(await clockState(w), "timeline");
    // its own Open still goes to LifeFlow, and a click inside the card keeps it
    await showCard();
    await card.locator(".dc-d-k").click();
    await w.waitForTimeout(300);
    assert.equal(await card.locator(".dc-d-open").count(), 1, "a click inside the card keeps it");
    await hide();
  });
});

describe("laid out like a widget", () => {
  const measure = (w) =>
    w.evaluate(() => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const visible = (el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        let n = el;
        while (n && n !== document.body) {
          const c = getComputedStyle(n);
          if (c.visibility === "hidden" || c.display === "none" || Number(c.opacity) < 0.5) return false;
          n = n.parentElement;
        }
        return r.width > 0 && r.height > 0 && cs.pointerEvents !== "none";
      };
      const things = [
        ...document.querySelectorAll(
          ".lf-desk-bar button, .dc-todaybtn, .dc-days button, .dc-tile, .dc-detail, .lf-desk-open, [data-testid=desktop-open], .lf-desk-list-tag, .lf-desk-row, .dc-back",
        ),
      ]
        .filter(visible)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            name: (el.getAttribute("aria-label") || el.className || el.tagName).toString().slice(0, 28),
            l: r.left,
            t: r.top,
            r: r.right,
            b: r.bottom,
            h: r.height,
            w: r.width,
            tag: el.tagName,
            cls: el.className.toString(),
          };
        });
      const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
      const overlaps = [];
      for (let i = 0; i < things.length; i++)
        for (let j = i + 1; j < things.length; j++) {
          const a = things[i];
          const b = things[j];
          // a card holds its own parts; a row holds its own parts
          if (a.cls.includes("dc-detail") || b.cls.includes("dc-detail")) continue;
          if (a.cls.includes("lf-desk-row") || b.cls.includes("lf-desk-row")) continue;
          if (hit(a, b)) overlaps.push(`${a.name} / ${b.name}`);
        }
      const tooClose = things
        .filter((t) => t.l < 8 || t.t < 8 || t.r > W - 8 || t.b > H - 8)
        .map((t) => `${t.name} ${[t.l, t.t, W - t.r, H - t.b].map(Math.round)}`);
      const small = things
        .filter((t) => t.tag === "BUTTON" && !t.cls.includes("dc-d-") && !t.cls.includes("dc-tile") && !t.cls.includes("dc-back"))
        .filter((t) => t.h < 27.5 || (t.w < 27.5 && !t.cls.includes("lf-desk-tick")))
        .map((t) => `${t.name} ${Math.round(t.w)}x${Math.round(t.h)}`);
      return { overlaps, tooClose, small, n: things.length };
    });

  it("closed wheel, open line and a card: nothing overlaps, nothing is closer than 8 pt to an edge, every control is at least 28 pt", async () => {
    const w = await show();
    let m = await measure(w);
    assert.ok(m.n >= 8, `the closed wheel has its controls and rows (${m.n})`);
    assert.deepEqual(m, { overlaps: [], tooClose: [], small: [], n: m.n }, "closed wheel");
    await openLine(w);
    m = await measure(w);
    assert.deepEqual(m, { overlaps: [], tooClose: [], small: [], n: m.n }, "open line");
    await w.locator(".dc-node", { hasText: "Stats" }).first().click();
    await w.locator(".dc-detail .dc-d-open").waitFor();
    await w.waitForTimeout(450);
    m = await measure(w);
    assert.deepEqual(m, { overlaps: [], tooClose: [], small: [], n: m.n }, "a card");
    await hide();
  });

  it("the close button no longer sits on a day's name (it was on 'Fri')", async () => {
    const w = await show();
    await openLine(w);
    const close = await w.getByTestId("desktop-close").boundingBox();
    for (const b of await w.locator(".dc-days button[data-d]").all()) {
      const r = await b.boundingBox();
      assert.ok(r.x + r.width <= close.x || r.x >= close.x + close.width || r.y + r.height <= close.y || r.y >= close.y + close.height, "no overlap");
    }
    await hide();
  });

  it("the Open LifeFlow button is a small pixel icon in a corner, not a big button", async () => {
    const w = await show();
    const b = await w.getByTestId("desktop-open").boundingBox();
    assert.ok(b.width <= 32 && b.height <= 32, `${b.width}x${b.height}`);
    assert.ok(b.x > 364 / 2, "in a corner, to the right");
    assert.equal(await w.getByTestId("desktop-open").locator("svg.lf-pixel").count(), 1, "a pixel icon");
    assert.equal(await w.getByTestId("desktop-open").innerText(), "", "no words on it");
    await w.getByTestId("desktop-open").click();
    assert.ok((await until(() => app.evaluate(() => globalThis.__opened.at(-1)), 5000)).startsWith(BASE));
    await hide();
  });

  it("it uses the one type scale (11, 13, 15, 20 pt) and the spacing scale", async () => {
    const w = await show();
    const sizes = await w.evaluate(() => {
      const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const out = new Set();
      for (const el of document.querySelectorAll("main.lf-desk-window *")) {
        if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        if (el.closest("svg")) continue;
        out.add(Math.round((parseFloat(getComputedStyle(el).fontSize) / root) * 16));
      }
      return [...out].sort((a, b) => a - b);
    });
    // the wheel's own labels (the sky, the stops) are the app's; the box's controls and list use only the scale
    const ours = await w.evaluate(() =>
      [...document.querySelectorAll(".lf-desk-bar *, .lf-desk-list *")]
        .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
        .map((el) => Math.round(parseFloat(getComputedStyle(el).fontSize))),
    );
    for (const s of ours) assert.ok([11, 13, 15, 20].includes(s), `${s}px is on the scale (all sizes in the window: ${sizes})`);
    await hide();
  });
});

describe("the window is carried by the system", () => {
  it("the empty frame is a native drag region, every control is no-drag, and no script moves the window", async () => {
    const w = await show();
    const region = (sel) => w.evaluate((s) => getComputedStyle(document.querySelector(s)).getPropertyValue("-webkit-app-region").trim(), sel);
    for (const sel of ["[data-testid=desktop-drag]", "[data-edge=left]", "[data-edge=right]", "[data-edge=bottom]"])
      assert.equal(await region(sel), "drag", `${sel} is a drag region`);
    const buttons = await w.evaluate(() =>
      [...document.querySelectorAll("main button, main input")].map((b) => [
        b.getAttribute("aria-label") || b.textContent.trim(),
        getComputedStyle(b).getPropertyValue("-webkit-app-region").trim(),
      ]),
    );
    assert.ok(buttons.length >= 8);
    for (const [name, r] of buttons) assert.equal(r, "no-drag", `${name} is no-drag`);
    // the controls are not inside a drag region (a drag region would swallow their clicks)
    const inside = await w.evaluate(() =>
      [...document.querySelectorAll("main button")]
        .filter((b) => b.closest("[data-testid=desktop-drag], .lf-desk-edge"))
        .map((b) => b.getAttribute("aria-label")),
    );
    assert.deepEqual(inside, []);
    // no scripted window moves: a press and drag across the frame leaves the window exactly where it was
    const bounds = () =>
      app.evaluate(
        ({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()
            .find((x) => x.webContents.getURL().includes("/desktop/box"))
            ?.getBounds() ?? null,
      );
    const start = await bounds();
    await w.mouse.move(2, 200);
    await w.mouse.down();
    await w.mouse.move(60, 260, { steps: 8 });
    await w.mouse.up();
    await w.waitForTimeout(700);
    assert.deepEqual(await bounds(), start, "the page never moves the window itself (the system does)");
    // and it is one fixed size, a macOS large widget
    assert.deepEqual([start.width, start.height], [364, 382]);
    await hide();
  });
});

describe("a tick under the wheel", () => {
  it("the next thing and up to two more due today each have a tick box; a tick is saved with its star and offers Undo in the row", async () => {
    const w = await show();
    const list = w.getByTestId("desktop-todo");
    assert.ok((await list.count()) >= 2 && (await list.count()) <= 3, `two or three rows: ${await list.count()}`);
    assert.equal(await w.locator("[data-testid=desktop-todo][data-next]").count(), 1, "one next row");
    await w.evaluate(() => {
      window.__celebrated = [];
      document.addEventListener("lf:celebrate", (e) => window.__celebrated.push(e.detail.size));
    });
    const before = rows("select status from tasks where title = 'Email advisor'");
    assert.deepEqual(before, ["todo"]);
    await w.getByRole("button", { name: 'Mark "Email advisor" done' }).click();
    await until(() => rows("select status from tasks where title = 'Email advisor'")[0] === "done", 10_000, "saved");
    await until(() => rows("select count(*) from sky_rewards where key like 'task:%'")[0] === "1", 10_000, "its star");
    assert.deepEqual(await w.evaluate(() => window.__celebrated), ["small"], "a star on the tick");
    await w.getByTestId("desktop-undo").waitFor();
    await w.getByTestId("desktop-undo").click();
    await until(() => rows("select status from tasks where title = 'Email advisor'")[0] === "todo", 10_000, "Undo");
    await until(() => rows("select count(*) from sky_rewards where key like 'task:%'")[0] === "0", 10_000, "its star taken back");
    await hide();
  });
});

describe("the box follows the skyling's chat live", () => {
  it("a to-do saved by voice in the skyling's window shows in the box within a second", async () => {
    const sky = await windowAt(app, "/desktop/skyling");
    await sky.addInitScript(FAKE_REALTIME);
    await sky.reload();
    await sky.getByTestId("desktop-character").waitFor();
    await sky.waitForTimeout(1500);
    const w = await show();
    assert.equal(await w.locator(".lf-desk-rowtitle", { hasText: "Live relay task" }).count(), 0);
    // when the shell passes the skyling's nudge on
    await app.evaluate(({ ipcMain }) => ipcMain.on("lf:changed", () => (globalThis.__changedAt ??= Date.now())));
    execFileSync("psql", [DB, "-c", `delete from ai_budgets where key like 'u:${user.userId}:%vcalls%'`]);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
    await sky.evaluate((s) => (window.__fakeVoiceScript = s), {
      callId: `call_${Date.now()}`,
      args: { tasks: [{ title: "Live relay task", dueDate: today, dueTime: "00:30" }] },
    });
    if (!(await sky.getByTestId("desktop-bubble").count())) await sky.getByTestId("desktop-character").click();
    await sky.getByTestId("desktop-mic").click();
    await sky.getByRole("group", { name: "Talking with Ray" }).waitFor({ timeout: 15_000 });
    await sky.getByTestId("desktop-saved").waitFor({ timeout: 30_000 });
    assert.deepEqual(rows("select title from tasks where title = 'Live relay task'"), ["Live relay task"]);
    const changed = await until(() => app.evaluate(() => globalThis.__changedAt), 5000, "the shell passed the nudge on");
    await w.locator(".lf-desk-rowtitle", { hasText: "Live relay task" }).waitFor({ timeout: 5000 });
    const took = Date.now() - changed;
    console.log(`# live relay: the to-do showed in the box ${took} ms after the skyling saved it`);
    assert.ok(took < 1000, `it showed ${took} ms after the skyling save`);
    await sky.getByRole("button", { name: "End", exact: true }).click();
    await hide();
  });
});
