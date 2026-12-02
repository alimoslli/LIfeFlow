// Pictures of LifeFlow for Mac over a drawn Mac-like desktop, day and night, at 2x.
//   LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... SHOTS_DIR=... xvfb-run -a -s "-screen 0 2880x1800x24" node desktop/tests/shots.mjs
// The Mac draws a widget window's shadow from its shape; xvfb does not, so the picture adds the same kind of shadow when it composes.
// Each window is captured on its own with a transparent background (what the Mac shows through), then composited here.
import { _electron as electron, chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(here, "..");
const repo = path.resolve(desktopDir, "..");
const electronPath = createRequire(path.join(desktopDir, "package.json"))("electron");
const BASE = process.env.LIFEFLOW_URL ?? "http://localhost:3190";
const OUT = process.env.SHOTS_DIR ?? path.join(tmpdir(), "lifeflow-mac-shots");
mkdirSync(OUT, { recursive: true });
const W = 1440;
const H = 900;

// the time zones where it is about noon (day) and about 1 AM (night) right now, so the real sky is what is pictured
const ZONES = [
  "America/New_York",
  "Europe/Athens",
  "Asia/Tokyo",
  "America/Los_Angeles",
  "Pacific/Auckland",
  "Europe/London",
  "Asia/Kolkata",
  "America/Chicago",
  "Asia/Dubai",
];
const hourIn = (tz) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
const away = (tz, target) => Math.min(Math.abs(hourIn(tz) - target), 24 - Math.abs(hourIn(tz) - target));
const nearest = (target) => ZONES.reduce((a, b) => (away(b, target) < away(a, target) ? b : a));
const LOOKS = {
  day: {
    tz: nearest(12),
    sky: "linear-gradient(180deg,#9cc4ec 0%,#c9defa 45%,#e9e4dc 100%)",
    hill: "#e4e8ee",
    bar: "rgba(235,242,250,.72)",
    text: "#152643",
  },
  night: {
    tz: nearest(1),
    sky: "linear-gradient(180deg,#0f1c33 0%,#1d3358 55%,#34476b 100%)",
    hill: "#26385b",
    bar: "rgba(24,38,66,.7)",
    text: "#f2f6fb",
  },
};

const seed = (tz) =>
  JSON.parse(
    execFileSync("npx", ["tsx", "scripts/desktop-seed.ts"], {
      cwd: repo,
      env: { ...process.env, DESKTOP_TZ: tz, DESKTOP_EMAIL: `shots-${Date.now()}@example.com` },
    })
      .toString()
      .trim()
      .split("\n")
      .pop(),
  );
const earn = (userId, kind, what) =>
  execFileSync("psql", [
    process.env.E2E_DATABASE_URL,
    "-c",
    `begin; select set_config('app.user_id', '${userId}', true); insert into sky_rewards (user_id, kind, key) values ('${userId}', '${kind}', '${what}:${crypto.randomUUID()}'); commit;`,
  ]);

async function windowAt(app, part, ms = 30_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const w = app.windows().find((x) => x.url().includes(part));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no window ${part}`);
}

async function signIn(app, browser, user) {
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
  console.log("connect page", page.url(), (await page.locator("body").innerText()).slice(0, 200).replace(/\n/g, " / "));
  await page.getByRole("button", { name: "Connect" }).click();
  await page.getByText("Done. You can close this tab").waitFor();
  await app.evaluate(
    (_, l) => globalThis.__lifeflow.onLink(l),
    links.find((l) => l.startsWith("lifeflow://auth?code=")),
  );
  await ctx.close();
}

const boundsOf = (app, part) =>
  app.evaluate(
    ({ BrowserWindow }, p) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().includes(p))
        ?.getBounds(),
    part,
  );

/** The desktop picture: a drawn wallpaper, a menu bar, a Dock, and the given window pictures where the windows really were. */
function desktopHtml(look, items) {
  const l = LOOKS[look];
  const dock = Array.from(
    { length: 7 },
    (_, i) => `<i style="background:${i === 3 ? "#f5a623" : look === "day" ? "rgba(255,255,255,.85)" : "rgba(255,255,255,.18)"}"></i>`,
  ).join("");
  return `<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;width:${W}px;height:${H}px;position:relative;overflow:hidden;background:${l.sky};font:13px -apple-system,system-ui,sans-serif;color:${l.text}}
  .hill{position:absolute;left:-10%;right:-10%;bottom:-62%;height:100%;border-radius:50%;background:${l.hill};opacity:.85}
  .bar{position:absolute;left:0;right:0;top:0;height:25px;background:${l.bar};backdrop-filter:blur(20px);display:flex;align-items:center;gap:18px;padding:0 14px}
  .bar b{font-weight:700}.bar span.r{margin-left:auto}
  .dock{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);padding:7px;border-radius:22px;background:${l.bar};display:flex;gap:10px}
  .dock i{width:52px;height:52px;border-radius:13px;display:block}
  img{position:absolute;filter:drop-shadow(0 12px 22px rgba(0,0,0,.26)) drop-shadow(0 1px 2px rgba(0,0,0,.3))}
  </style><div class="hill"></div><div class="bar"><b>LifeFlow</b><span>File</span><span>Edit</span><span>View</span><span class="r">Tue 1:50 PM</span></div><div class="dock">${dock}</div>
  ${items.map((it) => `<img src="${it.src}" style="left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px">`).join("")}`;
}

async function compose(browser, look, name, items) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await page.setContent(desktopHtml(look, items));
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, `desk-${look}-${name}.png`) });
  await page.close();
}

const dataUrl = (buf) => `data:image/png;base64,${buf.toString("base64")}`;

async function run(look) {
  const user = seed(LOOKS[look].tz);
  const browser = await chromium.launch();
  const app = await electron.launch({
    executablePath: electronPath,
    args: [
      desktopDir,
      "--no-sandbox",
      "--force-device-scale-factor=2",
      "--use-fake-device-for-media-stream",
      `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "lf-ud-"))}`,
    ],
    env: { ...process.env, LIFEFLOW_URL: BASE, LIFEFLOW_TEST: "1" },
  });
  try {
    await signIn(app, browser, user);
    const widget = (kind, size) =>
      app.evaluate(
        (_, [k, sz]) => {
          globalThis.__lifeflow.windows.setSize(k, sz);
          globalThis.__lifeflow.windows.show(k);
        },
        [kind, size],
      );
    const sky = await windowAt(app, "/desktop/skyling");
    await sky.getByTestId("desktop-character").waitFor();
    const shot = async (page) => dataUrl(await page.screenshot({ omitBackground: true }));
    // xvfb has no menu bar, so its work area starts at 0; on a Mac it starts under the 25 px bar
    const item = (b, src) => ({ src, x: b.x, y: Math.max(b.y, 41), w: b.width, h: b.height });
    const grab = async (kind, size) => {
      await widget(kind, size);
      const page = await windowAt(app, `/desktop/${kind}`);
      await page.waitForFunction((sz) => document.querySelector("main")?.dataset.size === sz, size);
      await page.waitForTimeout(2200);
      return { src: await shot(page), b: await boundsOf(app, `/desktop/${kind}`) };
    };
    const skyAlone = await shot(sky);
    const at0 = { sky: await boundsOf(app, "/desktop/skyling") };
    await compose(browser, look, "skyling", [item(at0.sky, skyAlone)]);

    // each widget on its own, at each size, then together
    const small = await grab("wheel", "small");
    await compose(browser, look, "small", [item(small.b, small.src)]);
    const medium = await grab("timeline", "medium");
    await compose(browser, look, "medium", [item(medium.b, medium.src)]);
    const timelineLarge = await grab("timeline", "large");
    await compose(browser, look, "timeline-large", [item(timelineLarge.b, timelineLarge.src)]);
    await app.evaluate(() => globalThis.__lifeflow.windows.hide("timeline"));
    const large = await grab("wheel", "large");
    await compose(browser, look, "large", [item(large.b, large.src)]);
    // all together: the large wheel, the medium line and the skyling, each clear of the others, in their first places
    await app.evaluate(() => {
      globalThis.__lifeflow.windows.hide("wheel");
      globalThis.__lifeflow.windows.hide("timeline");
      globalThis.__lifeflow.windows.forgetPlaces();
    });
    const lineAgain = await grab("timeline", "medium");
    const largeAgain = await grab("wheel", "large");
    const at = { sky: at0.sky, wheel: largeAgain.b, line: lineAgain.b };
    const wheelPic = largeAgain.src;
    const linePic = lineAgain.src;
    await compose(browser, look, "all", [item(at.wheel, wheelPic), item(at.line, linePic), item(at.sky, skyAlone)]);
    const smallAgain = await grab("wheel", "small");
    await compose(browser, look, "all-small", [item(smallAgain.b, smallAgain.src), item(at.line, linePic), item(at.sky, skyAlone)]);
    await widget("wheel", "large");
    await windowAt(app, "/desktop/wheel");
    await new Promise((r) => setTimeout(r, 1500));
    // a stop opened on the wheel itself: the app's own card (Done, Open) lies on the widget's foot
    const wheelPage = await windowAt(app, "/desktop/wheel");
    await wheelPage.locator(".lf-desk-row").first().click();
    await wheelPage.waitForSelector(".dc-detail .dc-d-open", { timeout: 15_000 });
    await wheelPage.waitForTimeout(1500);
    await compose(browser, look, "stop-card", [item(at.wheel, await shot(wheelPage)), item(at.line, linePic), item(at.sky, skyAlone)]);

    // the chat with an answer (the fake model)
    await sky.getByTestId("desktop-character").click();
    await sky.getByLabel(/^Message /).fill("What is next today?");
    await sky.getByRole("button", { name: "Send" }).click();
    await sky.getByText("Hello from the test model").waitFor();
    await sky.waitForTimeout(2600);
    const chat = await shot(sky);
    await compose(browser, look, "chat", [item(at.sky, chat)]);
    await compose(browser, look, "all-chat", [item(at.wheel, wheelPic), item(at.line, linePic), item(at.sky, chat)]);
    await sky.getByTestId("desktop-character").click();

    // talking with it (live voice; the call's transport is the scripted stand-in, no model): listening to you, then talking
    await sky.addInitScript(readFileSync(path.join(desktopDir, "tests/fake-realtime.js"), "utf8"));
    await sky.reload();
    await sky.getByTestId("desktop-character").waitFor();
    await sky.waitForTimeout(1200);
    await sky.getByTestId("desktop-character").click();
    await sky.getByTestId("desktop-mic").click();
    await sky.getByRole("group", { name: /^Talking with / }).waitFor({ timeout: 15_000 });
    await sky.waitForFunction(() => document.querySelector(".lf-sprite")?.dataset.pose === "listen");
    await sky.waitForTimeout(900);
    await compose(browser, look, "voice-listen", [item(at.sky, await shot(sky))]);
    await sky.getByTestId("desktop-caption").waitFor({ timeout: 20_000 });
    await sky.waitForFunction(() => {
      const el = document.querySelector(".lf-sprite");
      return el?.dataset.pose === "talk" && Number(el.dataset.frame) >= 2;
    });
    await compose(browser, look, "voice-talk", [item(at.sky, await shot(sky))]);
    await sky.getByTestId("desktop-saved").first().waitFor({ timeout: 20_000 });
    await sky.waitForTimeout(2500);
    await compose(browser, look, "voice-tool", [item(at.sky, await shot(sky))]);
    await compose(browser, look, "all-voice", [item(at.wheel, wheelPic), item(at.line, linePic), item(at.sky, await shot(sky))]);
    await sky.getByRole("button", { name: "End", exact: true }).click();
    await sky.getByRole("group", { name: /^Talking with / }).waitFor({ state: "detached" });
    await sky.getByTestId("desktop-character").click();

    // a star burst: the app earns a star; the skyling cheers and the star pops beside it
    await sky.evaluate(() => {
      window.__c = [];
      document.addEventListener("lf:celebrate", (e) => window.__c.push(e.detail));
    });
    await sky.waitForTimeout(1500);
    earn(user.userId, "star", "task");
    await sky.waitForFunction(() => window.__c.length > 0, null, { timeout: 15_000 });
    await sky.waitForTimeout(500);
    await compose(browser, look, "star", [item(at.sky, await shot(sky))]);
    // and the sun, the big one
    earn(user.userId, "sun", "milestone");
    await sky.waitForFunction(() => window.__c.some((m) => m.size === "big"), null, { timeout: 15_000 });
    await sky.waitForTimeout(1100);
    await compose(browser, look, "sun", [item(at.sky, await shot(sky))]);
    writeFileSync(path.join(OUT, `desk-${look}-bounds.json`), JSON.stringify(at));
  } finally {
    await app.close();
    await browser.close();
  }
}

for (const look of Object.keys(LOOKS)) await run(look);
console.log("done", OUT);
