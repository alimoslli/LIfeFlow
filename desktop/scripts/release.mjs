// Publishing a version of LifeFlow for Mac: one command, then one upload (docs/desktop/SHIP.md).
//
//   cd desktop && npm run release -- --url https://<store>.public.blob.vercel-storage.com/LifeFlow-0.2.0.zip
//
// Builds the unsigned zip with electron-builder (needs a Mac), copies it to dist/LifeFlow-<version>.zip, and writes dist/latest.json
// ({ version, url, sha256, size }) and prints it on one line, ready to paste into the MAC_APP_LATEST_JSON setting.
// `--zip <file>` skips the build and uses a zip you already have (used by the tests).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const version = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
const url = arg("--url");
if (!url || !/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/[\w.\-/]+\.zip$/i.test(url)) {
  fail("Give the address the zip will have with --url (https://<store>.public.blob.vercel-storage.com/LifeFlow-<version>.zip).");
}

let source = arg("--zip");
if (!source) {
  if (process.platform !== "darwin")
    fail("Building the app needs a Mac. Run this on one (or use the manual 'LifeFlow desktop build' workflow and pass --zip).");
  execFileSync("npx", ["--yes", "electron-builder@26", "--mac", "zip", "--publish", "never"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: "false" },
  });
  const built = readdirSync(dist).filter((n) => n.endsWith("-mac.zip") || (n.endsWith(".zip") && n.includes(version)));
  if (built.length !== 1) fail(`Expected one zip in dist/ for ${version}, found ${built.length}.`);
  source = path.join(dist, built[0]);
}

mkdirSync(dist, { recursive: true });
const zip = path.join(dist, `LifeFlow-${version}.zip`);
if (path.resolve(source) !== zip) copyFileSync(source, zip);
const sha256 = createHash("sha256").update(readFileSync(zip)).digest("hex");
const latest = { version, url, sha256, size: statSync(zip).size };
writeFileSync(path.join(dist, "latest.json"), JSON.stringify(latest, null, 2) + "\n");
console.log(`Zip:    ${zip}\nLatest: ${path.join(dist, "latest.json")}\n`);
console.log("1. Upload the zip so it has exactly the --url address (Vercel Blob, public, no random suffix).");
console.log("2. Set MAC_APP_LATEST_JSON in Vercel (Production) to this line, then redeploy:\n");
console.log(JSON.stringify(latest));
