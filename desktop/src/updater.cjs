"use strict";
const nodeFs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { execFile: nodeExecFile } = require("node:child_process");
const { promisify } = require("node:util");

/**
 * LifeFlow for Mac updates itself (ADR 0036). The app is unsigned (no Apple Developer account yet), so Electron's autoUpdater (Squirrel.Mac)
 * can't be used. This is a small, careful replacement: read the version file from LifeFlow's own address, download the zip over HTTPS from
 * LifeFlow or its one download host, check its size and sha256, unzip it NEXT TO the installed app, check the bundle id, sign it ad hoc,
 * swap it in (the old one is kept aside and put back if anything fails) and relaunch. No shell strings: every program gets an argument list.
 */
const BUNDLE_ID = "com.lifeflow.desktop";
const BUNDLE_NAME = "LifeFlow.app";
const MAX_ZIP_BYTES = 600 * 1024 * 1024;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
/** Vercel Blob's public stores: the one outside host a download may come from. */
const BLOB_HOST = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/;

class UpdateError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** "0.10.1" vs "0.9.0": 1, 0, -1; null when either isn't plain numbers (so a bad file never counts as newer). */
function compareVersions(a, b) {
  const parse = (v) => (typeof v === "string" && /^\d+(\.\d+){0,2}$/.test(v.trim()) ? v.trim().split(".").map(Number) : null);
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}
const isNewer = (latest, current) => compareVersions(latest, current) === 1;

/** A download may come from LifeFlow's own origin (same scheme and host) or a Vercel Blob public store, over https. Nothing else. */
function hostAllowed(raw, origin) {
  let u;
  let o;
  try {
    u = new URL(raw);
    o = new URL(origin);
  } catch {
    return false;
  }
  if (u.username || u.password) return false;
  // (a development run points the origin at http://localhost; a packaged build is fixed to https://lifeflowweb.com)
  if (u.origin === o.origin) return true;
  return u.protocol === "https:" && !u.port && BLOB_HOST.test(u.hostname);
}

/** The version file, checked: { version, url, sha256, size } or null. */
function parseLatest(json, origin) {
  if (!json || typeof json !== "object") return null;
  const { version, url, sha256, size } = json;
  if (compareVersions(version, "0.0.0") === null) return null;
  if (typeof url !== "string" || !hostAllowed(url, origin)) return null;
  if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(sha256)) return null;
  if (!Number.isInteger(size) || size <= 0 || size > MAX_ZIP_BYTES) return null;
  return { version: version.trim(), url, sha256: sha256.toLowerCase(), size };
}

/** /Applications/LifeFlow.app from .../LifeFlow.app/Contents/MacOS/LifeFlow; null for anything else (a development run). */
function bundlePathFrom(execPath) {
  const parts = path.resolve(execPath).split(path.sep);
  const i = parts.lastIndexOf(BUNDLE_NAME);
  if (i < 1 || parts.slice(i + 1).join("/") !== "Contents/MacOS/LifeFlow") return null;
  return parts.slice(0, i + 1).join(path.sep) || null;
}

const inside = (child, parent) => {
  const rel = path.relative(parent, child);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
};

/** Downloads over https (no redirects), keeping to the stated size, and checks sha256. The file is removed if anything is off. */
async function downloadVerified(latest, destFile, { fetch = globalThis.fetch, fs = nodeFs, origin } = {}) {
  if (!hostAllowed(latest.url, origin)) throw new UpdateError("host", "The update isn't coming from LifeFlow, so it wasn't downloaded.");
  let res;
  try {
    res = await fetch(latest.url, { redirect: "error" });
  } catch {
    throw new UpdateError("network", "Couldn't download the update. Check your connection and try again.");
  }
  if (!res.ok || !res.body) throw new UpdateError("network", "Couldn't download the update. Try again in a little while.");
  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  const hash = crypto.createHash("sha256");
  let bytes = 0;
  try {
    await pipeline(
      Readable.fromWeb(res.body),
      async function* (source) {
        for await (const chunk of source) {
          bytes += chunk.length;
          if (bytes > latest.size) throw new UpdateError("size", "The update is bigger than it should be, so it wasn't used.");
          hash.update(chunk);
          yield chunk;
        }
      },
      fs.createWriteStream(destFile),
    );
  } catch (e) {
    fs.rmSync(destFile, { force: true });
    throw e instanceof UpdateError ? e : new UpdateError("network", "The download stopped part way. Try again.");
  }
  if (bytes !== latest.size) {
    fs.rmSync(destFile, { force: true });
    throw new UpdateError("size", "The update didn't download completely, so it wasn't used.");
  }
  if (hash.digest("hex") !== latest.sha256) {
    fs.rmSync(destFile, { force: true });
    throw new UpdateError("hash", "The update didn't match its checksum, so it wasn't used.");
  }
  return destFile;
}

/**
 * Unzips next to the installed app (same disk, so the swap is a rename), reads the bundle id, signs ad hoc.
 * Returns the new app's path, inside `staging`.
 */
async function stage(zipFile, staging, { exec, fs = nodeFs }) {
  fs.mkdirSync(staging, { recursive: true });
  await exec("/usr/bin/ditto", ["-x", "-k", zipFile, staging]);
  const found = fs.readdirSync(staging).filter((n) => n === BUNDLE_NAME);
  if (found.length !== 1) throw new UpdateError("bundle", "The update didn't contain LifeFlow, so it wasn't used.");
  const next = path.join(staging, BUNDLE_NAME);
  if (!inside(next, staging)) throw new UpdateError("bundle", "The update didn't contain LifeFlow, so it wasn't used.");
  let id = "";
  try {
    id = String((await exec("/usr/bin/plutil", ["-extract", "CFBundleIdentifier", "raw", "-o", "-", path.join(next, "Contents", "Info.plist")])).stdout).trim();
  } catch {
    /* falls through to the refusal */
  }
  if (id !== BUNDLE_ID) throw new UpdateError("bundle", "The update isn't LifeFlow for Mac, so it wasn't used.");
  await exec("/usr/bin/codesign", ["--force", "--deep", "--sign", "-", next]);
  return next;
}

/** Old one aside, new one in; if the second step fails the old one is put back. */
function swap(appPath, next, { fs = nodeFs, stamp = Date.now() } = {}) {
  if (path.basename(appPath) !== BUNDLE_NAME) throw new UpdateError("path", "LifeFlow isn't where it was expected.");
  const aside = `${appPath}.old-${stamp}`;
  fs.renameSync(appPath, aside);
  try {
    fs.renameSync(next, appPath);
  } catch {
    try {
      fs.renameSync(aside, appPath);
    } catch {
      /* the old copy stays beside it as ".old"; nothing more can be done */
    }
    throw new UpdateError("swap", "Couldn't put the new version in place. Your current LifeFlow was left as it was.");
  }
  try {
    fs.rmSync(aside, { recursive: true, force: true });
  } catch {
    /* a leftover ".old" copy is harmless */
  }
}

/** The app is checked for being installable: a real .app in a folder this person can write to. */
function installPlace(execPath, { fs = nodeFs } = {}) {
  const appPath = bundlePathFrom(execPath);
  if (!appPath) return { ok: false, why: "LifeFlow isn't installed as an app here, so it can't update itself." };
  try {
    fs.accessSync(path.dirname(appPath), fs.constants.W_OK);
    fs.accessSync(appPath, fs.constants.W_OK);
  } catch {
    return { ok: false, why: "LifeFlow can't change its own folder (move it to Applications), so it can't update itself." };
  }
  return { ok: true, appPath };
}

/**
 * The updater the shell runs. `onState` fires when "a new version is ready" appears or the update starts or ends; `onProblem(message)`
 * is for the plain-words failure (the shell shows it and opens the download page).
 */
function createUpdater({
  version,
  origin,
  execPath,
  dataDir,
  fetch = globalThis.fetch,
  fs = nodeFs,
  execFile = promisify(nodeExecFile),
  relaunch,
  onState = () => {},
  onProblem = () => {},
}) {
  const state = { available: null, busy: false, said: false };
  const exec = (file, args) => execFile(file, args);
  async function check() {
    try {
      const res = await fetch(`${origin}/api/desktop/latest`, { redirect: "error", headers: { accept: "application/json" } });
      if (!res.ok) return null;
      const latest = parseLatest(await res.json(), origin);
      const was = state.available?.version;
      state.available = latest && isNewer(latest.version, version) ? latest : null;
      if (state.available?.version !== was) onState();
    } catch {
      /* offline or no file yet: nothing to say */
    }
    return state.available;
  }
  const zipPath = () => path.join(dataDir, "updates", "LifeFlow-update.zip");
  async function download() {
    if (!state.available) throw new UpdateError("none", "There is no update to install.");
    return downloadVerified(state.available, zipPath(), { fetch, fs, origin });
  }
  async function run() {
    if (state.busy || !state.available) return { ok: false };
    const place = installPlace(execPath, { fs });
    if (!place.ok) {
      onProblem(place.why);
      return { ok: false, reason: place.why };
    }
    state.busy = true;
    onState();
    const staging = path.join(path.dirname(place.appPath), `.LifeFlow-update-${crypto.randomBytes(4).toString("hex")}`);
    try {
      const zip = await download();
      const next = await stage(zip, staging, { exec, fs });
      swap(place.appPath, next, { fs });
      fs.rmSync(zip, { force: true });
      relaunch();
      return { ok: true };
    } catch (e) {
      const why = e instanceof UpdateError ? e.message : "The update didn't work. Your current LifeFlow was left as it was.";
      onProblem(why);
      return { ok: false, reason: why };
    } finally {
      fs.rmSync(staging, { recursive: true, force: true });
      state.busy = false;
      onState();
    }
  }
  /** True once, when an update is ready and the skyling hasn't said so yet. */
  const sayOnce = () => {
    if (state.said || !state.available) return false;
    state.said = true;
    return true;
  };
  return { state, check, download, run, sayOnce };
}

module.exports = {
  BUNDLE_ID,
  CHECK_EVERY_MS,
  UpdateError,
  compareVersions,
  isNewer,
  hostAllowed,
  parseLatest,
  bundlePathFrom,
  downloadVerified,
  stage,
  swap,
  installPlace,
  createUpdater,
};
