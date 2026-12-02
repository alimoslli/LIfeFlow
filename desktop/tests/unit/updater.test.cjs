"use strict";
// The Mac app's self-update (updater.cjs), without a Mac: version compare, the checks on the version file and the host, the hash check, the bundle id,
// and the swap with its rollback on a fake file system.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const nodeFs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const u = require("../../src/updater.cjs");

const ORIGIN = "https://lifeflowweb.com";
const BLOB = "https://abc123.public.blob.vercel-storage.com/LifeFlow-0.3.0.zip";
const body = Buffer.from("pretend this is a zip");
const sha = crypto.createHash("sha256").update(body).digest("hex");
const latest = (over = {}) => ({ version: "0.3.0", url: BLOB, sha256: sha, size: body.length, ...over });
const okFetch =
  (buf = body) =>
  async () =>
    new Response(buf, { status: 200 });
const tmp = () => nodeFs.mkdtempSync(path.join(os.tmpdir(), "lf-upd-"));

test("versions compare as numbers, and a bad one is never newer", () => {
  assert.equal(u.compareVersions("0.10.0", "0.9.9"), 1);
  assert.equal(u.compareVersions("0.2.0", "0.2.0"), 0);
  assert.equal(u.compareVersions("0.2", "0.2.1"), -1);
  assert.equal(u.compareVersions("1.0.0", "0.99.99"), 1);
  assert.equal(u.compareVersions("latest", "0.2.0"), null);
  assert.equal(u.isNewer("0.3.0", "0.2.0"), true);
  assert.equal(u.isNewer("0.2.0", "0.2.0"), false);
  assert.equal(u.isNewer("0.1.9", "0.2.0"), false);
  assert.equal(u.isNewer("0.3.0-evil", "0.2.0"), false);
});

test("the version file is only believed when every field is right and the host is LifeFlow's or its Blob store", () => {
  assert.deepEqual(u.parseLatest(latest(), ORIGIN), latest());
  assert.ok(u.parseLatest(latest({ url: `${ORIGIN}/dl/LifeFlow.zip` }), ORIGIN), "LifeFlow's own address is fine");
  for (const url of [
    "http://abc123.public.blob.vercel-storage.com/a.zip",
    "https://evil.example.com/a.zip",
    "https://abc123.public.blob.vercel-storage.com.evil.com/a.zip",
    "https://abc123.private.blob.vercel-storage.com/a.zip",
    "https://user:pw@abc123.public.blob.vercel-storage.com/a.zip",
    "https://abc123.public.blob.vercel-storage.com:8443/a.zip",
    "http://lifeflowweb.com/a.zip",
    "file:///etc/passwd",
  ]) {
    assert.equal(u.parseLatest(latest({ url }), ORIGIN), null, url);
  }
  assert.equal(u.parseLatest(latest({ sha256: "abc" }), ORIGIN), null);
  assert.equal(u.parseLatest(latest({ size: 0 }), ORIGIN), null);
  assert.equal(u.parseLatest(latest({ size: 1e12 }), ORIGIN), null);
  assert.equal(u.parseLatest(latest({ version: "x" }), ORIGIN), null);
  assert.equal(u.parseLatest(null, ORIGIN), null);
});

test("a download is kept only when its size and sha256 match", async () => {
  const dir = tmp();
  const dest = path.join(dir, "u", "a.zip");
  assert.equal(await u.downloadVerified(latest(), dest, { fetch: okFetch(), origin: ORIGIN }), dest);
  assert.ok(nodeFs.existsSync(dest));

  const bad = path.join(dir, "u", "b.zip");
  const wrong = Buffer.from("pretend this is a ZIP");
  await assert.rejects(u.downloadVerified(latest(), bad, { fetch: okFetch(wrong), origin: ORIGIN }), { code: "hash" });
  assert.equal(nodeFs.existsSync(bad), false, "a file that failed the check is removed");
  await assert.rejects(u.downloadVerified(latest(), bad, { fetch: okFetch(Buffer.concat([body, body])), origin: ORIGIN }), { code: "size" });
  await assert.rejects(u.downloadVerified(latest(), bad, { fetch: okFetch(body.subarray(0, 5)), origin: ORIGIN }), { code: "size" });
  assert.equal(nodeFs.existsSync(bad), false);
  await assert.rejects(u.downloadVerified(latest(), bad, { fetch: async () => new Response("no", { status: 500 }), origin: ORIGIN }), { code: "network" });
});

test("a download from the wrong host is refused before anything is fetched", async () => {
  let called = false;
  const fetch = async () => ((called = true), new Response(body));
  await assert.rejects(u.downloadVerified(latest({ url: "https://evil.example.com/a.zip" }), path.join(tmp(), "a.zip"), { fetch, origin: ORIGIN }), {
    code: "host",
  });
  await assert.rejects(
    u.downloadVerified(latest({ url: "http://abc123.public.blob.vercel-storage.com/a.zip" }), path.join(tmp(), "a.zip"), { fetch, origin: ORIGIN }),
    { code: "host" },
  );
  assert.equal(called, false);
});

test("the installed app's path comes only from a real LifeFlow.app", () => {
  assert.equal(u.bundlePathFrom("/Applications/LifeFlow.app/Contents/MacOS/LifeFlow"), "/Applications/LifeFlow.app");
  assert.equal(u.bundlePathFrom("/Users/a/Apps/LifeFlow.app/Contents/MacOS/LifeFlow"), "/Users/a/Apps/LifeFlow.app");
  assert.equal(u.bundlePathFrom("/usr/lib/electron/electron"), null);
  assert.equal(u.bundlePathFrom("/Applications/Other.app/Contents/MacOS/LifeFlow"), null);
  assert.equal(u.bundlePathFrom("/Applications/LifeFlow.app/Contents/MacOS/Other"), null);
  assert.equal(u.bundlePathFrom("/Applications/LifeFlow.app/Contents/MacOS/LifeFlow/../../../../../etc/x"), null);
});

// a unzipped update: ditto is faked (it creates the folder), plutil answers with the bundle id it is given
const fakeExec = (id, calls) => async (file, args) => {
  calls.push([file, ...args]);
  if (file === "/usr/bin/ditto") nodeFs.mkdirSync(path.join(args[3], "LifeFlow.app", "Contents"), { recursive: true });
  if (file === "/usr/bin/plutil") return { stdout: `${id}\n` };
  return { stdout: "" };
};

test("the update is signed ad hoc with an argument list, and only when the bundle id is LifeFlow's", async () => {
  const calls = [];
  const staging = path.join(tmp(), "stage");
  const next = await u.stage("/x/u.zip", staging, { exec: fakeExec("com.lifeflow.desktop", calls) });
  assert.equal(next, path.join(staging, "LifeFlow.app"));
  assert.deepEqual(calls.at(-1), ["/usr/bin/codesign", "--force", "--deep", "--sign", "-", next]);
  assert.ok(
    calls.every((c) => c[0].startsWith("/usr/bin/")),
    "only the system's own tools, by full path",
  );

  const other = [];
  await assert.rejects(u.stage("/x/u.zip", path.join(tmp(), "s2"), { exec: fakeExec("com.evil.app", other) }), { code: "bundle" });
  assert.ok(!other.some((c) => c[0] === "/usr/bin/codesign"), "a wrong bundle is never signed or installed");
});

test("an update with no LifeFlow.app inside is refused", async () => {
  const exec = async () => ({ stdout: "" });
  await assert.rejects(u.stage("/x/u.zip", path.join(tmp(), "s3"), { exec }), { code: "bundle" });
});

// a tiny in-memory file system for the swap: names that exist, and a rename that can be told to fail
function fakeFs(names, failOn) {
  const have = new Set(names);
  const log = [];
  return {
    have,
    log,
    renameSync(a, b) {
      log.push(`${a} -> ${b}`);
      if (!have.has(a)) throw new Error("missing");
      if (failOn === b && a.includes("stage")) {
        throw new Error("disk says no");
      }
      have.delete(a);
      have.add(b);
    },
    rmSync(p) {
      log.push(`rm ${p}`);
      have.delete(p);
    },
  };
}

test("the swap puts the old app aside, the new one in, and removes the old one", () => {
  const fs = fakeFs(["/Applications/LifeFlow.app", "/Applications/.stage/LifeFlow.app"]);
  u.swap("/Applications/LifeFlow.app", "/Applications/.stage/LifeFlow.app", { fs, stamp: 7 });
  assert.deepEqual([...fs.have], ["/Applications/LifeFlow.app"]);
  assert.equal(fs.log[0], "/Applications/LifeFlow.app -> /Applications/LifeFlow.app.old-7");
  assert.equal(fs.log[1], "/Applications/.stage/LifeFlow.app -> /Applications/LifeFlow.app");
});

test("if the new app can't be moved in, the old one comes back and the person is told", () => {
  const fs = fakeFs(["/Applications/LifeFlow.app", "/Applications/.stage/LifeFlow.app"], "/Applications/LifeFlow.app");
  assert.throws(() => u.swap("/Applications/LifeFlow.app", "/Applications/.stage/LifeFlow.app", { fs, stamp: 7 }), { code: "swap" });
  assert.ok(fs.have.has("/Applications/LifeFlow.app"), "the old app is back where it was");
  assert.ok(!fs.have.has("/Applications/LifeFlow.app.old-7"));
  assert.ok(fs.have.has("/Applications/.stage/LifeFlow.app"));
});

test("a swap on anything but LifeFlow.app is refused", () => {
  const fs = fakeFs(["/Applications/Other.app"]);
  assert.throws(() => u.swap("/Applications/Other.app", "/x/LifeFlow.app", { fs }), { code: "path" });
  assert.deepEqual(fs.log, []);
});

test("the whole update, end to end with a fake disk and fake tools: relaunches only after the swap; says so plainly when it can't", async () => {
  const dir = tmp();
  const app = path.join(dir, "Apps", "LifeFlow.app");
  nodeFs.mkdirSync(path.join(app, "Contents", "MacOS"), { recursive: true });
  const calls = [];
  const events = [];
  const up = u.createUpdater({
    version: "0.2.0",
    origin: ORIGIN,
    execPath: path.join(app, "Contents", "MacOS", "LifeFlow"),
    dataDir: path.join(dir, "data"),
    fetch: async (url) => (String(url).endsWith("/api/desktop/latest") ? Response.json(latest()) : new Response(body)),
    execFile: fakeExec("com.lifeflow.desktop", calls),
    relaunch: () => events.push("relaunch"),
    onProblem: (m) => events.push(`problem: ${m}`),
  });
  assert.equal(up.sayOnce(), false, "nothing to say before an update is found");
  assert.equal((await up.check()).version, "0.3.0");
  assert.equal(up.sayOnce(), true);
  assert.equal(up.sayOnce(), false, "said once");
  const r = await up.run();
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(events, ["relaunch"]);
  assert.ok(nodeFs.existsSync(app), "the app is in place");
  assert.deepEqual(nodeFs.readdirSync(path.join(dir, "Apps")), ["LifeFlow.app"], "no staging or old copy left behind");

  // not an installed app (a development run): plain words, nothing downloaded
  const events2 = [];
  const dev = u.createUpdater({
    version: "0.2.0",
    origin: ORIGIN,
    execPath: "/usr/lib/electron/electron",
    dataDir: dir,
    fetch: async (url) => (String(url).endsWith("/api/desktop/latest") ? Response.json(latest()) : (events2.push("downloaded"), new Response(body))),
    relaunch: () => events2.push("relaunch"),
    onProblem: (m) => events2.push(m),
  });
  await dev.check();
  assert.equal((await dev.run()).ok, false);
  assert.equal(events2.length, 1);
  assert.match(events2[0], /can't update itself/);

  // a folder it can't write to
  if (process.getuid?.() !== 0) {
    const ro = path.join(dir, "ro");
    nodeFs.mkdirSync(path.join(ro, "LifeFlow.app", "Contents", "MacOS"), { recursive: true });
    nodeFs.chmodSync(ro, 0o555);
    assert.equal(u.installPlace(path.join(ro, "LifeFlow.app", "Contents", "MacOS", "LifeFlow")).ok, false);
    nodeFs.chmodSync(ro, 0o755);
  }
});

test("a newer-looking file that isn't newer, or that lies about its host, shows no update", async () => {
  const mk = (file) =>
    u.createUpdater({ version: "0.2.0", origin: ORIGIN, execPath: "/x", dataDir: tmp(), fetch: async () => Response.json(file), relaunch() {} });
  assert.equal(await mk(latest({ version: "0.2.0" })).check(), null);
  assert.equal(await mk(latest({ version: "0.1.0" })).check(), null);
  assert.equal(await mk(latest({ url: "https://evil.example.com/a.zip" })).check(), null);
});
