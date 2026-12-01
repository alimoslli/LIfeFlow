// Pictures of the skyling's life on LifeFlow for Mac, at 2x: the same skyling at four moments of the day (it follows the sky),
// then asleep, woken, jumping and petted. Under a virtual display, with the web app and its fake model running:
//   LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... SHOTS_DIR=... xvfb-run -a -s "-screen 0 1440x900x24" node desktop/tests/shots-life.mjs
// The window's clock is moved to each moment (the page's own Date), so the real rule picks who is up; nothing else is faked.
import { _electron as electron, chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(here, "..");
const repo = path.resolve(desktopDir, "..");
const electronPath = createRequire(path.join(desktopDir, "package.json"))("electron");
const BASE = process.env.LIFEFLOW_URL ?? "http://localhost:3190";
const OUT = process.env.SHOTS_DIR ?? path.join(tmpdir(), "lifeflow-mac-life");
mkdirSync(OUT, { recursive: true });
const TZ = "America/New_York";

const user = JSON.parse(
  execFileSync("npx", ["tsx", "scripts/desktop-seed.ts"], {
    cwd: repo,
    env: { ...process.env, DESKTOP_TZ: TZ, DESKTOP_EMAIL: `life-shots-${Date.now()}@example.com` },
  })
    .toString()
    .trim()
    .split("\n")
    .pop(),
);
// "Changes with the sky" is what makes it follow the day
execFileSync("psql", [
  process.env.E2E_DATABASE_URL,
  "-c",
  `update users set preferences = preferences || '{"companion":"sky"}'::jsonb where id = '${user.userId}'`,
]);

const windowAt = async (a, part, ms = 30_000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const w = a.windows().find((x) => x.url().includes(part));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no window ${part}`);
};

// the local time in the person's zone on a December day: sunrise is about 7:00 and sunset about 4:40 PM in New York
const MOMENTS = [
  { name: "dawn", at: "2026-12-02T07:15:00", sky: "linear-gradient(180deg,#2c3f66,#e8a8a0 70%,#f6d6a8)" },
  { name: "ray", at: "2026-12-02T12:00:00", sky: "linear-gradient(180deg,#8fc0ee,#d4e6fa 70%,#eef0ea)" },
  { name: "twinkle", at: "2026-12-02T17:00:00", sky: "linear-gradient(180deg,#1f2f5a,#6b4a78 60%,#e58a5c)" },
  { name: "dreamy-asleep", at: "2026-12-02T23:40:00", sky: "linear-gradient(180deg,#0b1b38,#152643 70%,#1e3150)" },
];
// a local wall time in New York as an instant (December: UTC-5)
const instant = (local) => new Date(`${local}-05:00`).getTime();

const browser = await chromium.launch();
const app = await electron.launch({
  executablePath: electronPath,
  args: [desktopDir, "--no-sandbox", "--force-device-scale-factor=2", `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "lf-ud-"))}`],
  env: { ...process.env, LIFEFLOW_URL: BASE, LIFEFLOW_TEST: "1" },
});
try {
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

  const sky = await windowAt(app, "/desktop/skyling");
  // the page's clock, moved to a moment (the sky is looked at from this clock, as it is on a real Mac that has been open for hours)
  const setClock = async (ms) => {
    await sky.evaluate((to) => {
      const real = Date.now.bind(Date);
      const off = to - real();
      const D = Date;
      globalThis.Date = class extends D {
        constructor(...a) {
          if (a.length) super(...a);
          else super(real() + off);
        }
        static now() {
          return real() + off;
        }
      };
    }, ms);
  };
  // a picture of the character over the sky of that moment (what a Mac would show behind the transparent window)
  const picture = async (name, look) => {
    const png = await sky.screenshot({ omitBackground: true });
    const p = await browser.newPage({ viewport: { width: 380, height: 560 }, deviceScaleFactor: 2 });
    await p.setContent(
      `<body style="margin:0;width:380px;height:560px;background:${look}"><img src="data:image/png;base64,${png.toString("base64")}" style="width:380px;height:560px;display:block"></body>`,
    );
    await p.waitForTimeout(100);
    await p.screenshot({ path: path.join(OUT, `life-${name}.png`) });
    await p.close();
  };
  const centre = async () => {
    const b = await sky.getByTestId("desktop-character").boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };

  for (const m of MOMENTS) {
    // arrive live: the window was open before, and the minute check hands over to the moment's skyling
    await setClock(instant(m.at));
    await sky.getByTestId("desktop-character").waitFor();
    await sky
      .waitForFunction(() => document.querySelector("[data-testid=desktop-character]")?.dataset.phase === "steady", null, { timeout: 10_000 })
      .catch(() => {});
    await sky.evaluate(() => window.dispatchEvent(new Event("focus"))); // the window comes back into view: it looks at the sky now
    await sky.waitForTimeout(3600); // the handover (leave 1.1 s, arrive 1.7 s)
    const who = await sky.getByTestId("desktop-character").getAttribute("data-skyling");
    console.log(m.name, "->", who);
    await picture(m.name, m.sky);
    if (m.name === "dreamy-asleep") {
      const { x, y } = await centre();
      // poke it awake: surprised, then a stretch
      await sky.mouse.click(x, y);
      await sky.waitForTimeout(350);
      await picture("wake-surprised", m.sky);
      await sky.waitForTimeout(1250);
      await picture("wake-stretch", m.sky);
      await sky.mouse.click(x, y);
      await sky.waitForTimeout(600);
      // a double-click: it jumps for joy
      await sky.mouse.dblclick(x, y);
      await sky.waitForTimeout(380);
      await picture("jump", m.sky);
      await sky.waitForTimeout(1500);
      // petting: the mouse back and forth over it
      await sky.mouse.click(x, y); // closes the bubble if it is open
      await sky.waitForTimeout(500);
      for (let k = 0; k < 4; k++) {
        await sky.mouse.move(x - 22, y, { steps: 5 });
        await sky.mouse.move(x + 22, y, { steps: 5 });
      }
      await sky.waitForTimeout(250);
      await picture("pet-wiggle", m.sky);
    }
  }
  console.log("done", OUT);
} finally {
  await app.close();
  await browser.close();
}
