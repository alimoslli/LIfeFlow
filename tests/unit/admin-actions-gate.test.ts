import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A server action can be posted to from another page's path, so it reaches past the proxy's host and path rules: the proxy is never the
 * lock. Every exported action of the admin and Headquarters areas must call requireAdmin() itself, as the first statement of its body.
 */
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const AREAS = ["src/app/admin", "src/app/hq", "src/app/hq-handoff", "src/app/hq-sign-in", "src/hq"];
const files = AREAS.flatMap((a) => walk(a)).filter((p) => /\.(ts|tsx)$/.test(p));

/** Comments removed (block and line), so a requireAdmin() written in a comment never counts. Strings are left alone. */
const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
const isActionFile = (src: string) => /^\s*["']use server["']/.test(stripComments(src));

/** What is wrong with one action file's source, as plain sentences (empty when it is fine). */
export function problemsIn(raw: string): string[] {
  const src = stripComments(raw);
  const problems: string[] = [];
  if (/^export\s*\{/m.test(src) || /^export\s*\*/m.test(src)) problems.push("re-exports (export { } or export *) hide an action from this check");
  const lines = src.split("\n");
  lines.forEach((line, i) => {
    const m = /^export (?:default )?(async function|function|const|let|var|class)\s+(\w+)?/.exec(line);
    if (!m) return;
    const name = m[2] ?? "default";
    if (m[1] !== "async function") return void problems.push(`${name} is not an async function`);
    // the body: from the line's opening brace to the first top-level closing brace (prettier puts it in the first column)
    let end = i;
    while (end < lines.length && !/^}/.test(lines[end])) end++;
    const body = lines.slice(i, end + 1).join("\n");
    const open = body.indexOf("{\n");
    const first = body
      .slice(open + 1)
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l.length > 0);
    if (!/^(const \w+ = )?await requireAdmin\(/.test(first ?? "")) problems.push(`${name} must start with await requireAdmin()`);
  });
  if (!lines.some((l) => /^export /.test(l))) problems.push("exports nothing");
  return problems;
}

const ok = `"use server";\nimport { requireAdmin } from "@/x";\nexport async function a(fd: FormData) {\n  const admin = await requireAdmin();\n  return admin;\n}\n`;

describe("the admin and Headquarters server actions", () => {
  const actionFiles = files.filter((p) => isActionFile(readFileSync(p, "utf8")));
  it("are found (so this guard cannot pass by looking at nothing)", () => {
    expect(actionFiles.map((p) => p.replace(/\\/g, "/")).sort()).toEqual(["src/app/admin/actions.ts", "src/app/admin/hq/actions.ts", "src/app/hq/actions.ts"]);
  });
  it("never hide a 'use server' directive inside a function (it would escape this check)", () => {
    for (const p of files) if (!actionFiles.includes(p)) expect(stripComments(readFileSync(p, "utf8")), p).not.toMatch(/["']use server["']/);
  });
  it("every real action file is clean: no re-exports, async functions only, requireAdmin() first", () => {
    for (const p of actionFiles) expect(problemsIn(readFileSync(p, "utf8")), p).toEqual([]);
  });
});

describe("the check itself", () => {
  it("passes a good action, and an action with an await requireAdmin() without a name", () => {
    expect(problemsIn(ok)).toEqual([]);
    expect(problemsIn(ok.replace("const admin = await", "await"))).toEqual([]);
  });
  it("fails on a re-export", () => {
    expect(problemsIn(`${ok}export { other } from "./other";\n`).join()).toMatch(/re-exports/);
    expect(problemsIn(`${ok}export * from "./other";\n`).join()).toMatch(/re-exports/);
  });
  it("fails on a requireAdmin that only sits in a comment", () => {
    const line = ok.replace("const admin = await requireAdmin();", "// await requireAdmin();\n  const admin = { id: 1 };");
    expect(problemsIn(line).join()).toMatch(/a must start with await requireAdmin/);
    const block = ok.replace("const admin = await requireAdmin();", "/* await requireAdmin(); */\n  const admin = { id: 1 };");
    expect(problemsIn(block).join()).toMatch(/a must start with await requireAdmin/);
  });
  it("fails when something runs before the lock, and on a non-async export", () => {
    expect(problemsIn(ok.replace("const admin = await requireAdmin();", "const x = await db();\n  const admin = await requireAdmin();")).join()).toMatch(
      /must start/,
    );
    expect(problemsIn(`${ok}export const b = () => 1;\n`).join()).toMatch(/b is not an async function/);
  });
});
