"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");

/** Small, non-secret settings: which windows are shown and where. (The session is never here: it lives in Electron's session store.) */
const file = () => path.join(app.getPath("userData"), "prefs.json");
let cache = null;
const DEFAULTS = { skyling: true, wheel: false, timeline: false, bounds: {}, sizes: {} };

function read() {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file(), "utf8")) };
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache;
}
function write(patch) {
  cache = { ...read(), ...patch };
  try {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    fs.writeFileSync(file(), JSON.stringify(cache));
  } catch {
    // a full disk must never break the app
  }
  return cache;
}

module.exports = { read, write };
