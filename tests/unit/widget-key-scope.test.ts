import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The widget's key (`lfw_...`) opens exactly three routes: GET /api/widget/day, POST /api/widget/tick and DELETE /api/native/widget-key.
 * It is never a sign-in. These checks read the source, so a new route that accepts it (or a session layer that learns to) fails here
 * before anything runs. The behaviour check against real routes is in tests/integration/widget-v2.test.ts.
 */
const ROOT = path.resolve(import.meta.dirname, "../../src");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
const files = walk(ROOT);
const rel = (p: string) => path.relative(ROOT, p).split(path.sep).join("/");
const using = (re: RegExp) =>
  files
    .filter((f) => re.test(readFileSync(f, "utf8")))
    .map(rel)
    .sort();

describe("the widget key's reach", () => {
  it("is resolved only by the widget auth helper (and the service that owns it)", () => {
    expect(using(/\bresolveWidgetKey\b/)).toEqual(["server/auth/widget-auth.ts", "server/services/widget-keys.ts"]);
    expect(using(/\bisWidgetKeyFormat\b/)).toEqual(["app/api/native/widget-key/route.ts", "server/auth/widget-auth.ts", "server/services/widget-keys.ts"]);
  });

  it("is accepted as a credential by only three routes", () => {
    expect(using(/\bwidgetCaller\b/)).toEqual(["app/api/widget/day/route.ts", "app/api/widget/tick/route.ts", "server/auth/widget-auth.ts"]);
    expect(using(/\brevokeWidgetKeyByRaw\b/)).toEqual(["app/api/native/widget-key/route.ts", "server/services/widget-keys.ts"]);
  });

  it("the session layer reads cookies only: no Authorization header, no key", () => {
    for (const f of ["server/auth/sessions.ts", "server/auth/current-user.ts"]) {
      const text = readFileSync(path.join(ROOT, f), "utf8");
      expect(text).not.toMatch(/authorization/i);
      expect(text).not.toMatch(/lfw_|widget-keys|widgetKey/i);
    }
  });

  it("routes that refuse a key say so (they never reach the key's helper), and every other API route is untouched by it", () => {
    for (const f of ["app/api/native/widget-key/route.ts", "app/api/native/live-token/route.ts"]) {
      const text = readFileSync(path.join(ROOT, f), "utf8");
      expect(text).toMatch(/bearerOf\(req\) !== null\) throw new HttpError\(401/);
    }
    const mentions = using(/\blfw_|widget-auth|widget-keys/);
    const allowed = new Set([
      "app/api/native/live-token/route.ts",
      "app/api/native/widget-key/route.ts",
      "app/api/widget/day/route.ts",
      "app/api/widget/tick/route.ts",
      "app/(app)/settings/actions.ts", // revokes on sign out others
      "server/auth/two-factor.ts", // revokes on starting two-step over
      "server/auth/widget-auth.ts",
      "server/services/accounts.ts", // revokes on a password change
      "server/services/live-tokens.ts", // reuses the device-name pattern
      "server/services/native-push.ts", // revokes with the phones
      "server/services/widget-keys.ts",
      "app/(app)/settings/notifications/page.tsx", // lists the phones with a widget key
      "proxy.ts", // lets the three routes answer without a cookie
      "server/db/schema.ts",
      "lib/native-widget.ts", // the web glue names the key's prefix in a comment only
    ]);
    expect(mentions.filter((m) => !allowed.has(m))).toEqual([]);
  });
});
