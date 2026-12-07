import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The words pass of the rename (owner, 2026-12-06; docs/backlog/2026-12-07-rename-and-domain-move.md section 6): the product is "Skylings".
 * "LifeFlow" is the company, and a person reads it only as "Skylings by LifeFlow". No user-facing code may say it on its own.
 *
 * ALLOWED (everything else fails):
 *  - "Skylings by LifeFlow": the company line (legal pages, footer).
 *  - "LifeFlowApp": the iPhone shell's user agent (lib/shell-route.ts); changing it would break the installed app.
 *  - "LifeFlow desktop" and "LifeFlow iPhone": the sign-in grants' user agents (server/auth).
 *  - "LifeFlow-for-Mac": the download file's name (lib/mac-app.ts).
 *  - "LifeFlow HQ": the company's own tool; HQ files (server/hq, hq, app/hq*, app/admin, components/hq) are not scanned at all.
 *  - Comments (they never reach a person), CSS, and lowercase internal names (lifeflow:// scheme, lf_ cookies, lifeflow-mark files, env names).
 */
const ROOT = path.resolve(import.meta.dirname, "../..");
const ALLOWED = [/Skylings by LifeFlow/g, /LifeFlowApp/g, /LifeFlow desktop/g, /LifeFlow iPhone/g, /LifeFlow-for-Mac/g, /LifeFlow HQ/g];
const SKIP_DIRS = [
  /^src\/server\/hq(\/|$)/,
  /^src\/hq(\/|$)/,
  /^src\/app\/hq/,
  /^src\/app\/admin(\/|$)/,
  /^src\/components\/hq(\/|$)/,
  /^src\/server\/services\/hq/,
];

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(path.join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (SKIP_DIRS.some((r) => r.test(rel))) continue;
    if (statSync(path.join(ROOT, rel)).isDirectory()) walk(rel, out);
    else if (/\.(tsx?|mjs|js)$/.test(name)) out.push(rel);
  }
  return out;
}

const stripComments = (s: string) =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((l) => !/^\s*\/\//.test(l))
    .join("\n")
    .replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");

describe("user-facing words say Skylings, never bare LifeFlow", () => {
  it("no file under src/app, src/components, src/lib or src/server says LifeFlow outside the allow-list", () => {
    const hits: string[] = [];
    for (const f of [...walk("src/app"), ...walk("src/components"), ...walk("src/lib"), ...walk("src/server"), "public/sw.js"]) {
      let text = stripComments(readFileSync(path.join(ROOT, f), "utf8"));
      for (const ok of ALLOWED) text = text.replace(ok, "");
      text.split("\n").forEach((l) => {
        if (/LifeFlow/.test(l)) hits.push(`${f}: ${l.trim().slice(0, 100)}`);
      });
    }
    expect(hits).toEqual([]);
  });

  it("the manifest and the page titles carry the product name", () => {
    expect(readFileSync(path.join(ROOT, "src/app/manifest.ts"), "utf8")).toContain('name: "Skylings"');
    expect(readFileSync(path.join(ROOT, "src/app/layout.tsx"), "utf8")).toContain('default: "Skylings"');
  });
});
