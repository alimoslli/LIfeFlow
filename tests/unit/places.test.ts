import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { appRouteName, linkAppPaths, viewAtName } from "@/lib/app-routes";
import { MOVED, PLACES, configRedirects, placeHref, placeName } from "@/lib/places";

const pathOf = (href: string) => href.split(/[?#]/)[0];
const moved = new Set(MOVED.map((m) => m.from));

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });

/** Addresses with an id or a date in them: a real page under a live place. */
const DYNAMIC = [/^\/school\/courses\/[^/]+$/, /^\/school\/pack\/[^/]+$/, /^\/notes\/[^/]+$/, /^\/tasks\/[^/]+$/, /^\/calendar$/, /^\/notes$/];

describe("one list of places", () => {
  it("every live place is a real page", () => {
    for (const [key, p] of Object.entries(PLACES)) {
      const path = pathOf(p.href);
      const file = path === "/" ? "src/app/(app)/page.tsx" : `src/app/(app)${path}/page.tsx`;
      expect(existsSync(file), `${key} (${p.href}) has no page`).toBe(true);
      expect(moved.has(path), `${key} is listed as moved`).toBe(false);
    }
  });

  it("every moved address ends on a live place in one hop", () => {
    for (const m of MOVED) {
      expect(moved.has(pathOf(m.to.href)), `${m.from} goes to ${m.to.href}, which moved too`).toBe(false);
      expect(Object.values(PLACES).some((p) => pathOf(p.href) === pathOf(m.to.href)) || existsSync(`src/app/(app)${pathOf(m.to.href)}/page.tsx`)).toBe(true);
    }
    for (const r of configRedirects()) expect(moved.has(pathOf(r.destination))).toBe(false);
  });

  it("no page redirects to an address that only redirects again", () => {
    const bad: string[] = [];
    for (const f of files("src/app")) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/redirect\(\s*[`"'](\/[^`"'?#$]*)/g)) if (moved.has(m[1])) bad.push(`${f}: ${m[1]}`);
    }
    expect(bad).toEqual([]);
  });

  it("every place a tool tells the chat to open is live, with its current name", () => {
    const bad: string[] = [];
    const seen = new Set<string>();
    for (const f of files("src/server")) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/(?:viewAt|manageAt|restorableAt)\s*:\s*"(\/[^"]*)"/g)) {
        const path = pathOf(m[1]);
        seen.add(path);
        if (moved.has(path)) bad.push(`${f}: ${m[1]} moved`);
        else if (!placeName(m[1]) && !DYNAMIC.some((d) => d.test(path))) bad.push(`${f}: ${m[1]} is not a known place`);
      }
      for (const m of src.matchAll(/(?:viewAt|manageAt|restorableAt)\s*:\s*`(\/[^`$]*)/g)) {
        const path = "/" + m[1].split("/").filter(Boolean).slice(0, 2).join("/");
        if (moved.has(pathOf(m[1]))) bad.push(`${f}: ${m[1]} moved`);
        expect(path.length).toBeGreaterThan(0);
      }
    }
    expect(bad).toEqual([]);
    expect(seen.size).toBeGreaterThan(5);
  });

  it("chat links point at the final place and name it as it is called now", () => {
    expect(linkAppPaths("See /milestones.")).toBe("See [Goals](/goals?view=done).");
    expect(linkAppPaths("It is in `/jarvis/memory`")).toBe("It is in [Profile](/jarvis/profile#memory)");
    expect(linkAppPaths("Look at /wealth")).toBe("Look at [Accounts](/finances/accounts#investments)");
    expect(linkAppPaths("Open /inbox")).toBe("Open [Updates](/jarvis/says#filed)");
    expect(linkAppPaths("Open /settings/integrations")).toBe("Open [Connected](/settings/integrations)");
    expect(appRouteName("/finances/rules")).toBe("Transactions");
    expect(viewAtName("/jarvis/says")).toBe("Updates");
    expect(viewAtName("/jarvis")).toBe("Skyling");
    expect(viewAtName("/milestones")).toBe("Goals");
  });

  it("a moved address keeps the query it was given, once", () => {
    expect(placeHref("/milestones?imported=1")).toBe("/goals?view=done&imported=1");
    expect(placeHref("/jarvis/memory?imported=3")).toBe("/jarvis/profile?imported=3#memory");
    expect(placeHref("/work")).toBe("/work");
    expect(placeHref("/notes?project=a")).toBe("/notes?project=a");
  });

  it("names match each page's own title, except where the person already sees two names (listed for the owner)", () => {
    // These pages show one name in the tab title and another on the pill, door or app bar. Kept as they are; a rename needs the owner's yes.
    const TWO_NAMES = new Set(["/plan", "/jarvis", "/jarvis/profile", "/finances/transactions"]);
    const mismatched: string[] = [];
    for (const p of Object.values(PLACES)) {
      const path = pathOf(p.href);
      const file = path === "/" ? "src/app/(app)/page.tsx" : `src/app/(app)${path}/page.tsx`;
      const title = /metadata[^=]*=\s*\{\s*title:\s*"([^"]+)"/.exec(readFileSync(file, "utf8"))?.[1];
      if (title && title !== p.name && !TWO_NAMES.has(path) && path !== "/habits") mismatched.push(`${path}: page "${title}", list "${p.name}"`);
    }
    expect(mismatched).toEqual([]);
  });
});
