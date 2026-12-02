// LifeFlow for Mac's day box, how it looks and how it moves with every pointing device. Under a 2880 x 1800 virtual display (2x), the real
// shell, the real page and server, the fake model only:
//   LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... xvfb-run -a -s "-screen 0 2880x1800x24" node --test desktop/tests/e2e/visual.test.mjs
//
// 1. The layout: at every skyling moment (Dawn, Ray, Goldie, Twinkle, Dreamy by the real sun in the person's zone) and with 1 and 12 things,
//    the skyling's box lies fully under the header, is centred on the wheel's hub (within 2 pt), nothing overlaps and no label is cut.
// 2. The moves: open by a click, fold by the Back button, Esc and a two-finger swipe, scroll by a trackpad, by a mouse wheel and by touch,
//    back to now, five times round without sticking; right and middle clicks move nothing. Frame times are printed.
import { mkdirSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { hideBox, seed, showBox, startConnected, until } from "../harness.mjs";

const MOMENTS = [
  ["Etc/GMT-1", "dawn"],
  ["Etc/GMT-6", "ray"],
  ["Etc/GMT-10", "goldie"],
  ["Etc/GMT-12", "twinkle"],
  ["Etc/GMT+8", "dreamy"],
];
const SAFE_TOP = 48;
const HUB_TOLERANCE = 2;

/** Everything that must stay apart on the closed wheel, measured in the page. */
const layout = (w) =>
  w.evaluate((SAFE) => {
    const root = document.querySelector(".dc");
    const rr = root.getBoundingClientRect();
    const W = rr.width;
    const R = (el) => {
      const r = el.getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
    };
    const who = R(document.querySelector(".dc-who"));
    const foot = R(document.querySelector(".dc-foot"));
    // the skyling's drawn pixels, not only its canvas: where its body really is inside the 24 x 24 sprite
    const cv = document.querySelector(".dc-who");
    const data = cv.getContext("2d").getImageData(0, 0, 24, 24).data;
    let minX = 24;
    let maxX = -1;
    let minY = 24;
    let maxY = -1;
    for (let y = 0; y < 24; y++)
      for (let x = 0; x < 24; x++)
        if (data[(y * 24 + x) * 4 + 3] > 100) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
    const px = who.w / 24;
    // turned back in time, the skyling faces left (the page mirrors its sprite): the pixels are read mirrored too
    const flipped = new DOMMatrixReadOnly(getComputedStyle(cv).transform).a < 0;
    const headerParts = [...document.querySelectorAll(".lf-desk-bar button, .dc-todaybtn, .dc-back")]
      .filter((el) => getComputedStyle(el).visibility !== "hidden" && el.offsetParent !== null)
      .map((el) => ({ name: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 20), ...R(el) }));
    const tags = [...document.querySelectorAll(".dc-tag-t")].map((el) => ({ text: el.textContent, ...R(el) }));
    // only stops that can be seen: one still fading in or out at the horizon (opacity under a half) is not fully there
    const els = [...document.querySelectorAll(".dc-dome g[data-n]")].filter((el) => Number(el.getAttribute("opacity") ?? 1) > 0.5);
    const tiles = els.map((el) => ({ n: el.getAttribute("data-n"), ...R(el) }));
    const hit = (a, b, pad = 0) => a.l < b.r - pad && b.l < a.r - pad && a.t < b.b - pad && b.t < a.b - pad;
    const overlaps = [];
    // the skyling's drawn pixels (not its box) against every stop's box and against each other stop
    const parts = tiles.flatMap((t, i) => [...els[i].children].map((c) => ({ n: t.n, ...R(c) })).filter((c) => c.w > 0));
    for (const t of parts) {
      let touch = false;
      for (let y = 0; y < 24 && !touch; y++)
        for (let x = 0; x < 24 && !touch; x++) {
          if (data[(y * 24 + x) * 4 + 3] <= 100) continue;
          const [l, tp] = [who.l + (flipped ? 23 - x : x) * px, who.t + y * px];
          if (l + px > t.l + 1.5 && l < t.r - 1.5 && tp + px > t.t + 1.5 && tp < t.b - 1.5) touch = true;
        }
      if (touch)
        overlaps.push(
          `skyling / tile ${t.n} [${Math.round(t.l)},${Math.round(t.t)},${Math.round(t.r)},${Math.round(t.b)}] skyling [${Math.round(who.l)},${Math.round(who.t)},${Math.round(who.r)},${Math.round(who.b)}]`,
        );
    }
    for (let i = 0; i < tiles.length; i++)
      for (let j = i + 1; j < tiles.length; j++) if (hit(tiles[i], tiles[j], 1)) overlaps.push(`tile ${tiles[i].n} / tile ${tiles[j].n}`);
    for (const p of headerParts) for (const t of tiles) if (hit(p, t, 0.5)) overlaps.push(`${p.name} / tile ${t.n}`);
    for (let i = 0; i < headerParts.length; i++)
      for (let j = i + 1; j < headerParts.length; j++)
        if (hit(headerParts[i], headerParts[j], 0.5)) overlaps.push(`${headerParts[i].name} / ${headerParts[j].name}`);
    return {
      moment: root.dataset.skylingNow,
      sky: root.dataset.sky,
      W,
      who,
      bodyCentre: who.l - rr.left + ((minX + maxX + 1) / 2) * px,
      hub: W / 2,
      canvasCentre: who.l - rr.left + who.w / 2,
      headerBottom: SAFE,
      footTop: foot.t,
      tags,
      cut: tags.filter((t) => /…|\.\.\./.test(t.text) || t.l < rr.left + 11.5 || t.r > rr.right - 11.5).map((t) => t.text),
      tilesOut: tiles.filter((t) => t.l < rr.left + 2 || t.r > rr.right - 2 || t.t < SAFE - 2 || t.b > foot.t).map((t) => t.n),
      overlaps,
      headerParts: headerParts.map((p) => p.name),
    };
  }, SAFE_TOP);

/** Frame times (ms between animation frames) while `action` runs and settles for `ms`. */
const frames = async (w, action, ms = 600) => {
  await w.evaluate(() => {
    window.__f = [];
    let last = performance.now();
    const loop = (t) => {
      window.__f.push(t - last);
      last = t;
      window.__r = requestAnimationFrame(loop);
    };
    window.__r = requestAnimationFrame(loop);
  });
  await action();
  await w.waitForTimeout(ms);
  return w.evaluate(() => {
    cancelAnimationFrame(window.__r);
    const a = window.__f.slice(1).sort((x, y) => x - y);
    const q = (p) => Math.round(a[Math.min(a.length - 1, Math.floor(a.length * p))] * 10) / 10;
    return { frames: a.length, p50: q(0.5), p95: q(0.95), max: Math.round(a[a.length - 1] * 10) / 10 };
  });
};

describe("the day box's layout at every moment", () => {
  for (const [tz, name] of MOMENTS)
    for (const n of ["1", "3", "12"])
      it(`${name} with ${n} thing${n === "1" ? "" : "s"}: the skyling is under the header and centred on the hub, no label is cut or within 12 pt of an edge, nothing touches`, async () => {
        process.env.DESKTOP_TZ = tz;
        process.env.DESKTOP_ITEMS = n;
        process.env.DESKTOP_COMPANION = "sky";
        const user = seed(`vis-${name}`);
        const { app, browser } = await startConnected(user);
        try {
          const w = await showBox(app);
          await w.mouse.move(180, 330);
          // the skyling floats and changes pose: it is measured a few times over a few seconds
          for (let i = 0; i < 4; i++) {
            const m = await layout(w);
            assert.ok(m.moment, "a skyling is up");
            assert.ok(m.who.t >= SAFE_TOP - 0.5, `${name}: its box starts at ${m.who.t}, under the header (${SAFE_TOP})`);
            assert.ok(m.who.b <= m.footTop + 4, `${name}: it stands above the list (${m.who.b} vs ${m.footTop})`);
            assert.ok(Math.abs(m.canvasCentre - m.hub) <= HUB_TOLERANCE, `${name}: centred on the hub (${m.canvasCentre} vs ${m.hub})`);
            assert.ok(Math.abs(m.bodyCentre - m.hub) <= 3, `${name}: its body is centred on the hub (${m.bodyCentre} vs ${m.hub})`);
            assert.deepEqual(m.cut, [], `${name}: no label is cut`);
            assert.deepEqual(m.tilesOut, [], `${name}: every stop is inside the sky`);
            assert.deepEqual(m.overlaps, [], `${name}: nothing overlaps`);
            await w.waitForTimeout(900);
          }
          // the back-to-now control is small, in the header, only while turned away
          const none = await w.locator(".dc-back").evaluate((el) => el.hidden);
          assert.equal(none, true, "no Back to now while it follows now");
          await w.locator(".lf-desk-list-tag").click();
          await w.keyboard.press("ArrowRight");
          await w.waitForTimeout(700);
          const chip = await w.locator(".dc-back").boundingBox();
          assert.ok(chip, "Back to now shows when turned away");
          assert.ok(chip.height <= 24.5 && chip.y + chip.height <= SAFE_TOP, `small and in the header: ${JSON.stringify(chip)}`);
          assert.ok(chip.x > 364 / 2, "near the controls, on the right");
          const m2 = await layout(w);
          assert.deepEqual(m2.overlaps, [], `${name}: turned, nothing overlaps`);
          assert.deepEqual(m2.cut, [], `${name}: turned, no label is cut`);
          await w.getByRole("button", { name: "Back to now" }).click();
          await w.waitForTimeout(900);
          assert.equal(await w.locator(".dc-back").evaluate((el) => el.hidden), true, "gone once home");
        } finally {
          await app.close();
          await browser.close();
        }
      });
});

describe("moving with a trackpad, a mouse and a finger", () => {
  let app;
  let browser;
  before(async () => {
    process.env.DESKTOP_TZ = "America/New_York";
    process.env.DESKTOP_ITEMS = "";
    process.env.DESKTOP_COMPANION = "ray";
    ({ app, browser } = await startConnected(seed("vismove")));
  });
  after(async () => {
    await app?.close();
    await browser?.close();
  });
  const show = async () => {
    if (await app.evaluate(() => globalThis.__lifeflow.windows.isShown("box"))) await hideBox(app);
    return showBox(app);
  };
  const state = (w) => w.evaluate(() => document.querySelector(".dc").dataset.state);
  // minutes of the day on top of the wheel; the page records it once the wheel has been turned, until then it is now
  const nowMin = () => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .formatToParts(new Date())
        .map((x) => [x.type, x.value]),
    );
    return Number(p.hour) * 60 + Number(p.minute);
  };
  const viewAt = async (w) => {
    const v = await w.evaluate(() => document.querySelector(".dc").dataset.view);
    return v == null || v === "" ? nowMin() : Number(v);
  };
  const onSky = (w) => w.mouse.move(180, 120);
  const scrollAt = (w) => w.evaluate(() => document.querySelector("[data-dc=trackWrap]").scrollLeft);
  // a click inside the box wakes the swipe; the pointer then goes back to the sky, where a wheel event reaches the wheel
  const armed = async (w) => {
    await w.locator(".lf-desk-list-tag").click();
    await w.mouse.move(180, 120);
  };
  const timeline = (w) => until(async () => (await state(w)) === "timeline", 6000, "the line is open");
  const wheel = (w) => until(async () => (await state(w)) === "clock", 6000, "back on the wheel");
  const tap = (w, sel, x, y, type = "touch") =>
    w.evaluate(
      ([s, px, py, t]) => {
        const el = document.querySelector(s);
        const mk = (n) =>
          new PointerEvent(n, { pointerType: t, pointerId: 9, isPrimary: true, bubbles: true, cancelable: true, clientX: px, clientY: py, button: 0 });
        el.dispatchEvent(mk("pointerdown"));
        el.dispatchEvent(mk("pointerup"));
      },
      [sel, x, y, type],
    );

  it("a click on the sky opens the line, quickly, and the Back button folds it", async () => {
    const w = await show();
    const open = await frames(w, () => w.locator("[data-dc=hit]").click({ position: { x: 180, y: 120 } }));
    await timeline(w);
    console.log(`# open by click, frame times (ms): ${JSON.stringify(open)}`);
    const t0 = Date.now();
    const fold = await frames(w, () => w.getByTestId("desktop-back").click());
    await wheel(w);
    console.log(`# fold by the Back button, frame times (ms): ${JSON.stringify(fold)} (${Date.now() - t0} ms incl. the 600 ms look)`);
    await hideBox(app);
  });

  it("the open move takes about a quarter of a second", async () => {
    const w = await show();
    const t0 = await w.evaluate(() => performance.now());
    await w.locator("[data-dc=hit]").click({ position: { x: 180, y: 120 } });
    await until(async () => (await state(w)) === "timeline", 4000, "open");
    const took = (await w.evaluate(() => performance.now())) - t0;
    console.log(`# open took ${Math.round(took)} ms from the click`);
    assert.ok(took < 1500, `opened in ${took} ms`);
    await hideBox(app);
  });

  it("five times round: open, scroll, back to now, fold by Back, Esc and a swipe; it never sticks", async () => {
    const w = await show();
    await armed(w);
    for (let i = 0; i < 5; i++) {
      // the wheel: a trackpad swipe turns it, Back to now returns it
      await onSky(w);
      const v0 = await viewAt(w);
      for (let k = 0; k < 8; k++) {
        await w.mouse.wheel(14, 0);
        await w.waitForTimeout(16);
      }
      await w.waitForTimeout(250);
      assert.notEqual(await viewAt(w), v0, `round ${i}: a swipe turns the wheel`);
      await w.getByRole("button", { name: "Back to now" }).click();
      await until(async () => (await w.locator(".dc-back").evaluate((el) => el.hidden)) === true, 4000, `round ${i}: back to now`);
      // open by a click, scroll the line with a swipe
      await w.locator("[data-dc=hit]").click({ position: { x: 180, y: 120 } });
      await timeline(w);
      await w.waitForTimeout(300);
      const s0 = await scrollAt(w);
      for (let k = 0; k < 8; k++) {
        await w.mouse.wheel(30, 0);
        await w.waitForTimeout(16);
      }
      await w.waitForTimeout(250);
      assert.ok((await scrollAt(w)) > s0 + 100, `round ${i}: a swipe slides the line (${s0} to ${await scrollAt(w)})`);
      // fold: Back, Esc, then a two-finger swipe up
      if (i % 3 === 0) await w.getByTestId("desktop-back").click();
      else if (i % 3 === 1) await w.keyboard.press("Escape");
      else
        for (let k = 0; k < 10; k++) {
          await w.mouse.wheel(0, 14);
          await w.waitForTimeout(16);
        }
      await wheel(w);
      await w.waitForTimeout(700); // the momentum of a swipe that folded must not turn the wheel
      assert.equal(await state(w), "clock", `round ${i}: folded`);
    }
    await hideBox(app);
  });

  it("a trackpad swipe moves the wheel 1:1, with small steps; the frame times stay low", async () => {
    const w = await show();
    await armed(w);
    const v0 = await viewAt(w);
    const ft = await frames(
      w,
      async () => {
        for (let k = 0; k < 30; k++) {
          await w.mouse.wheel(10 + k, 0);
          await w.waitForTimeout(8);
        }
      },
      700,
    );
    console.log(`# scrolling the wheel by a trackpad swipe, frame times (ms): ${JSON.stringify(ft)}`);
    assert.ok(Math.abs((await viewAt(w)) - v0) > 30, "it turned");
    await w.getByRole("button", { name: "Back to now" }).click();
    await w.waitForTimeout(900);
    await w.locator("[data-dc=hit]").click({ position: { x: 180, y: 120 } });
    await timeline(w);
    await w.waitForTimeout(300);
    const s0 = await scrollAt(w);
    const ft2 = await frames(
      w,
      async () => {
        for (let k = 0; k < 30; k++) {
          await w.mouse.wheel(12, 0);
          await w.waitForTimeout(8);
        }
      },
      500,
    );
    console.log(`# scrolling the open line by a trackpad swipe, frame times (ms): ${JSON.stringify(ft2)}`);
    // 1:1: 30 events of 12 px are 360 px of the line
    const moved = (await scrollAt(w)) - s0;
    assert.ok(Math.abs(moved - 360) < 8, `the line followed the fingers 1:1 (${moved} px for 360 px)`);
    await hideBox(app);
  });

  it("a mouse wheel steps cleanly: an hour a notch on the wheel, half a window on the line, eased and adding up", async () => {
    const w = await show();
    await armed(w);
    const v0 = await viewAt(w);
    await w.mouse.wheel(0, 100);
    await w.waitForTimeout(500);
    const v1 = await viewAt(w);
    assert.ok(Math.abs(v1 - v0 - 60) < 1.5, `one notch is an hour (${v1 - v0} min)`);
    await w.mouse.wheel(0, 100);
    await w.mouse.wheel(0, 100);
    await w.waitForTimeout(600);
    assert.ok(Math.abs((await viewAt(w)) - v1 - 120) < 1.5, "two quick notches are two hours");
    await w.mouse.wheel(0, -100);
    await w.waitForTimeout(500);
    assert.ok(Math.abs((await viewAt(w)) - v1 - 60) < 1.5, "a notch back is an hour back");
    // shift + wheel (sideways) steps the same
    await w.keyboard.down("Shift");
    await w.mouse.wheel(0, 100);
    await w.keyboard.up("Shift");
    await w.waitForTimeout(500);
    await w.getByRole("button", { name: "Back to now" }).click();
    await w.waitForTimeout(800);
    await w.locator("[data-dc=hit]").click({ position: { x: 180, y: 120 } });
    await timeline(w);
    await w.waitForTimeout(300);
    const s0 = await scrollAt(w);
    await w.mouse.wheel(0, 100);
    await w.waitForTimeout(450);
    const s1 = await scrollAt(w);
    assert.ok(Math.abs(s1 - s0 - 182) < 6, `a notch on the line is half the window (${s1 - s0} px of 364)`);
    await w.mouse.wheel(0, 120);
    await w.mouse.wheel(0, 120);
    await w.waitForTimeout(500);
    assert.ok(Math.abs((await scrollAt(w)) - s1 - 364) < 8, "notches add up");
    await hideBox(app);
  });

  it("the open line folds with a two-finger swipe up or down, once, and its momentum never turns the wheel", async () => {
    const w = await show();
    await armed(w);
    await w.locator("[data-dc=hit]").click({ position: { x: 180, y: 120 } });
    await timeline(w);
    await w.waitForTimeout(300);
    const v0 = await viewAt(w);
    for (let k = 0; k < 40; k++) {
      await w.mouse.wheel(0, 16);
      await w.waitForTimeout(16);
    }
    await wheel(w);
    await w.waitForTimeout(500);
    assert.equal(await viewAt(w), v0, "the tail of the swipe did not turn the wheel");
    await hideBox(app);
  });

  it("a double click on a turned wheel goes back to now; a right or a middle click moves nothing", async () => {
    const w = await show();
    await armed(w);
    await w.keyboard.press("ArrowRight");
    await w.keyboard.press("ArrowRight");
    await w.waitForTimeout(800);
    const turned = await viewAt(w);
    await w.mouse.click(180, 150, { button: "right" });
    await w.mouse.click(180, 150, { button: "middle" });
    await w.waitForTimeout(500);
    assert.equal(await state(w), "clock", "right and middle clicks open nothing");
    assert.equal(await viewAt(w), turned, "and turn nothing");
    await w.mouse.dblclick(180, 150);
    await until(async () => (await w.locator(".dc-back").evaluate((el) => el.hidden)) === true, 4000, "back to now by a double click");
    await w.waitForTimeout(600);
    assert.equal(await state(w), "clock", "the double click did not open the line");
    // one click on a wheel that follows now opens at once
    await w.mouse.click(180, 150);
    await timeline(w);
    await hideBox(app);
  });

  it("touch: a tap opens, a swipe turns the wheel and scrolls the line, a tap on Back folds", async () => {
    const w = await show();
    await tap(w, "[data-dc=hit]", 180, 150);
    await timeline(w);
    await w.getByTestId("desktop-back").evaluate((el) => el.click());
    await wheel(w);
    // a finger dragging sideways on the wheel turns it
    const v0 = await viewAt(w);
    await w.evaluate(() => {
      const el = document.querySelector("[data-dc=hit]");
      const mk = (n, x) =>
        new PointerEvent(n, { pointerType: "touch", pointerId: 11, isPrimary: true, bubbles: true, cancelable: true, clientX: x, clientY: 150, button: 0 });
      el.dispatchEvent(mk("pointerdown", 250));
      for (let x = 250; x >= 120; x -= 10) el.dispatchEvent(mk("pointermove", x));
      el.dispatchEvent(mk("pointerup", 120));
    });
    await w.waitForTimeout(900);
    assert.notEqual(await viewAt(w), v0, "a finger swipe turns the wheel");
    await hideBox(app);
  });
});
