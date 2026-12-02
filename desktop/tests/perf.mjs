// LifeFlow for Mac: frame timing of the windows (the skyling, and the day box; before 2026-12-02 the wheel and the timeline), with the real shell under a virtual display.
//   LABEL=before LIFEFLOW_URL=http://localhost:3190 E2E_DATABASE_URL=... xvfb-run -a -s "-screen 0 2880x1800x24" node desktop/tests/perf.mjs
// Needs the web app on LIFEFLOW_URL with the fake model. Prints one JSON line per window and situation:
//   frames (requestAnimationFrame gaps) over 20 ms and over 33 ms, the 95th percentile and the worst gap, and the page's busy CPU.
// Situations: idle (untouched), hover (the pointer sweeps across), drag (press and drag; the skyling's window is moved by it).
import { _electron as electron, chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(here, "..");
const repo = path.resolve(desktopDir, "..");
const electronPath = createRequire(path.join(desktopDir, "package.json"))("electron");
const BASE = process.env.LIFEFLOW_URL ?? "http://localhost:3190";
const LABEL = process.env.LABEL ?? "run";

const user = JSON.parse(
  execFileSync("npx", ["tsx", "scripts/desktop-seed.ts"], { cwd: repo, env: { ...process.env, DESKTOP_EMAIL: `perf-${Date.now()}@example.com` } })
    .toString()
    .trim()
    .split("\n")
    .pop(),
);
const windowAt = async (a, part, ms = 30_000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const w = a.windows().find((x) => x.url().includes(part));
    if (w) return w;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no window with ${part}`);
};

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
  await windowAt(app, "/desktop/skyling");
  // both up (the box is off by default)
  await app.evaluate(() => globalThis.__lifeflow.windows.show("box"));
  const wins = { skyling: await windowAt(app, "/desktop/skyling"), box: await windowAt(app, "/desktop/box") };
  for (const w of Object.values(wins)) await w.waitForTimeout(2500);
  // the page's own CSS can be changed for an experiment (LF_INJECT_CSS), to see what a layer costs
  if (process.env.LF_INJECT_CSS) for (const w of Object.values(wins)) await w.addStyleTag({ content: process.env.LF_INJECT_CSS });
  const cpu = () =>
    app.evaluate(({ app: a, BrowserWindow }) => {
      const byPid = new Map(BrowserWindow.getAllWindows().map((w) => [w.webContents.getOSProcessId(), new URL(w.webContents.getURL()).pathname]));
      return a.getAppMetrics().map((m) => ({ type: m.type, cpu: m.cpu.percentCPUUsage, page: byPid.get(m.pid) ?? m.type }));
    });

  const record = (w) =>
    w.evaluate(() => {
      window.__gaps = [];
      let last = performance.now();
      const loop = (t) => {
        window.__gaps.push(t - last);
        last = t;
        window.__rafId = requestAnimationFrame(loop);
      };
      window.__rafId = requestAnimationFrame(loop);
    });
  const stop = (w) =>
    w.evaluate(() => {
      cancelAnimationFrame(window.__rafId);
      const g = window.__gaps.slice(2).sort((a, b) => a - b);
      return {
        frames: g.length,
        over16: g.filter((x) => x > 16.7).length,
        over20: g.filter((x) => x > 20).length,
        over33: g.filter((x) => x > 33.4).length,
        p95: +g[Math.floor(g.length * 0.95)]?.toFixed(1),
        worst: +g[g.length - 1]?.toFixed(1),
      };
    });
  const bounds = (w) => w.evaluate(() => ({ w: innerWidth, h: innerHeight }));

  const situations = {
    idle: async (w) => w.waitForTimeout(4000),
    hover: async (w) => {
      const { w: W, h: H } = await bounds(w);
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i <= 40; i++) await w.mouse.move(8 + ((W - 16) * i) / 40, 20 + ((H - 40) * ((i * 7) % 40)) / 40);
      }
    },
    drag: async (w, kind) => {
      const { w: W, h: H } = await bounds(w);
      const y = kind === "skyling" ? H - 70 : Math.round(H * 0.45);
      const x0 = kind === "skyling" ? W - 70 : Math.round(W * 0.7);
      await w.mouse.move(x0, y);
      await w.mouse.down();
      for (let i = 1; i <= 60; i++) await w.mouse.move(x0 - i * (kind === "skyling" ? 3 : 4), y + (kind === "skyling" ? -i : 0), { steps: 1 });
      await w.mouse.up();
    },
  };
  const out = [];
  if (process.env.LF_EVAL) {
    // diagnostics: run one expression in each window and print the answers
    await wins.skyling.getByTestId("desktop-character").click();
    await wins.skyling.getByTestId("desktop-bubble").waitFor();
    for (const [k, w] of Object.entries(wins)) console.log(k, JSON.stringify(await w.evaluate(process.env.LF_EVAL)));
    await app.close();
    await browser.close();
    process.exit(0);
  }
  if (process.env.CPU_ONLY) {
    await cpu();
    await new Promise((r) => setTimeout(r, 5000));
    const idle = (await cpu()).filter((m) => m.type === "Tab" || m.type === "GPU");
    console.log(JSON.stringify({ label: LABEL, idleCpuPercent: Object.fromEntries(idle.map((m) => [m.page, +m.cpu.toFixed(1)])) }));
    await app.close();
    await browser.close();
    process.exit(0);
  }
  for (const [kind, w] of Object.entries(wins)) {
    for (const [name, run] of Object.entries(situations)) {
      await w.waitForTimeout(600);
      await record(w);
      await run(w, kind);
      const r = { label: LABEL, window: kind, situation: name, ...(await stop(w)) };
      out.push(r);
      console.log(JSON.stringify(r));
    }
  }
  // CPU of the renderers over a quiet 5 s with nothing touched
  await app.evaluate(({ app: a }) => a.getAppMetrics());
  await new Promise((r) => setTimeout(r, 5000));
  const idle = (await cpu()).filter((m) => m.type === "Tab" || m.type === "GPU");
  console.log(
    JSON.stringify({
      label: LABEL,
      idleCpuPercent: Object.fromEntries(idle.map((m) => [m.page, +m.cpu.toFixed(1)])),
      total: +idle.reduce((a, m) => a + m.cpu, 0).toFixed(1),
    }),
  );
} finally {
  await app.close();
  await browser.close();
}
