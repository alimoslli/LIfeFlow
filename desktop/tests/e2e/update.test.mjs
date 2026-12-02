// LifeFlow for Mac updating itself, end to end under a virtual display (needs no LifeFlow server: a small local one plays it):
//   xvfb-run -a -s "-screen 0 2880x1800x24" node --test desktop/tests/e2e/update.test.mjs
// The final swap and the signing are Mac-only, so they are covered in tests/unit/updater.test.cjs with a fake disk; here: the check, the menu, the download and its checks.
import { _electron as electron } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const electronPath = createRequire(path.join(desktopDir, "package.json"))("electron");
const zip = Buffer.from("PK pretend this is the 0.3.0 zip");
const sha = createHash("sha256").update(zip).digest("hex");

let server;
let origin;
let app;
let userData;
const state = { version: "0.2.0", zipBody: zip, latestHits: 0 };

before(async () => {
  server = http.createServer((req, res) => {
    if (req.url === "/api/desktop/latest") {
      state.latestHits++;
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ version: state.version, url: `${origin}/dl/LifeFlow-0.3.0.zip`, sha256: sha, size: zip.length }));
    }
    if (req.url === "/dl/LifeFlow-0.3.0.zip") return res.end(state.zipBody);
    res.statusCode = 404;
    res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  origin = `http://127.0.0.1:${server.address().port}`;
  userData = mkdtempSync(path.join(tmpdir(), "lf-ud-"));
  app = await electron.launch({
    executablePath: electronPath,
    args: [desktopDir, "--no-sandbox", "--force-device-scale-factor=2", `--user-data-dir=${userData}`],
    env: { ...process.env, LIFEFLOW_URL: origin, LIFEFLOW_TEST: "1" },
  });
});
after(async () => {
  await app?.close();
  await new Promise((r) => server?.close(r));
});

const labels = () => app.evaluate(() => globalThis.__lifeflow.menu().items.map((i) => i.label));
const until = async (fn, ms = 15_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("timed out");
};

describe("LifeFlow for Mac updates itself", () => {
  it("shows its version in the menu, with no update item while it is the newest", async () => {
    await until(async () => state.latestHits > 0);
    await app.evaluate(() => globalThis.__lifeflow.updater.check());
    const l = await labels();
    assert.ok(l.includes("LifeFlow 0.2.0"), l.join(" | "));
    assert.ok(!l.some((x) => x.startsWith("Update LifeFlow")));
  });

  it("a newer version shows 'Update LifeFlow (new version ready)' after the check, and the skyling says so once", async () => {
    state.version = "0.3.0";
    await app.evaluate(() => globalThis.__lifeflow.updater.check());
    const l = await labels();
    assert.ok(l.includes("Update LifeFlow (new version ready)"), l.join(" | "));
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.updater.sayOnce()), true);
    assert.equal(await app.evaluate(() => globalThis.__lifeflow.updater.sayOnce()), false);
  });

  it("downloads from the pinned host and keeps the file only when sha256 and size match", async () => {
    const file = await app.evaluate(() => globalThis.__lifeflow.updater.download());
    assert.equal(file, path.join(userData, "updates", "LifeFlow-update.zip"));
    assert.equal(createHash("sha256").update(readFileSync(file)).digest("hex"), sha);

    state.zipBody = Buffer.from("PK a different file of the same.....");
    const bad = await app.evaluate(() =>
      globalThis.__lifeflow.updater.download().then(
        () => "kept",
        (e) => e.code,
      ),
    );
    assert.match(bad, /hash|size/);
    assert.equal(existsSync(file), false, "a file that fails the checks is removed");
    state.zipBody = zip;
  });

  it("run() from a development copy says plainly it can't update itself, and downloads nothing", async () => {
    const r = await app.evaluate(() => globalThis.__lifeflow.updater.run());
    assert.equal(r.ok, false);
    assert.match(r.reason, /can't update itself/);
    const problems = await app.evaluate(() => globalThis.__updateProblems);
    assert.equal(problems.length, 1);
  });
});
