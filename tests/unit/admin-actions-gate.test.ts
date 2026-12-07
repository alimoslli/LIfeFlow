import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A server action can be posted to from another page's path, so it reaches past the proxy's host and path rules: the proxy is never the
 * lock. Every exported action of the admin and Headquarters areas must call requireAdmin() itself, as the first thing it does.
 */
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const AREAS = ["src/app/admin", "src/app/hq", "src/app/hq-handoff", "src/app/hq-sign-in", "src/hq"];
const files = AREAS.flatMap((a) => walk(a)).filter((p) => /\.(ts|tsx)$/.test(p));
const FILE_LEVEL = /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*["']use server["']/;
const actionFiles = files.filter((p) => FILE_LEVEL.test(readFileSync(p, "utf8")));

/** Each exported function's body (prettier closes a top-level function with "}" in the first column). */
function exportedBodies(src: string) {
  const lines = src.split("\n");
  const out: { name: string; body: string }[] = [];
  lines.forEach((line, i) => {
    const m = /^export (?:async function|function|const|let|var|class) (\w+)/.exec(line) ?? /^export default (?:async )?function (\w+)?/.exec(line);
    if (!m) return;
    let end = i;
    while (end < lines.length && !/^[}\]);]/.test(lines[end])) end++;
    if (end === i) end = Math.min(i + 40, lines.length); // a one-line export
    out.push({ name: m[1] ?? "default", body: lines.slice(i, end + 1).join("\n") });
  });
  return out;
}

describe("the admin and Headquarters server actions", () => {
  it("are found (so this guard cannot pass by looking at nothing)", () => {
    expect(actionFiles.map((p) => p.replace(/\\/g, "/")).sort()).toEqual(["src/app/admin/actions.ts", "src/app/admin/hq/actions.ts", "src/app/hq/actions.ts"]);
  });
  it("never hide a 'use server' directive inside a function (it would escape this check)", () => {
    for (const p of files) {
      const src = readFileSync(p, "utf8");
      if (actionFiles.includes(p)) continue;
      expect(src, p).not.toMatch(/["']use server["']/);
    }
  });
  it("export only async functions, each calling requireAdmin() before anything else", () => {
    for (const p of actionFiles) {
      const fns = exportedBodies(readFileSync(p, "utf8"));
      expect(fns.length, p).toBeGreaterThan(0);
      for (const f of fns) {
        expect(f.body, `${p} ${f.name} must be an async function`).toMatch(/^export async function /);
        const gate = f.body.indexOf("requireAdmin(");
        expect(gate, `${p} ${f.name} must call requireAdmin()`).toBeGreaterThan(-1);
        // nothing but the signature comes before it: no read, write or branch ahead of the lock
        const before = f.body.slice(0, f.body.lastIndexOf("\n", gate)); // the lines above the gate's own line
        expect(before.split("\n").filter((l) => /\b(await|if|return|db|getDb|withUser)\b/.test(l) && !/requireAdmin/.test(l)).length, `${p} ${f.name}`).toBe(0);
      }
    }
  });
});
