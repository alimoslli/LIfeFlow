import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { proxy } from "@/proxy";
import { LEGACY_SITE } from "@/lib/ios-app";
import { shellRoute } from "@/lib/shell-route";
import { siteConfigFrom, siteRule } from "@/lib/site-host";

/**
 * The widget and the Live Activity reach the server by the host the app was installed with: the app address, or the old address that
 * still serves every phone installed before the move. Both must answer /api/widget/* and /api/native/* in place (no redirect: a
 * widget's request, a POST and an Authorization header do not survive one), with no session cookie.
 */
const PATHS: [string, string][] = [
  ["GET", "/api/widget/day"],
  ["POST", "/api/widget/tick"],
  ["POST", "/api/native/widget-key"],
  ["DELETE", "/api/native/widget-key"],
  ["POST", "/api/native/live-token"],
  ["DELETE", "/api/native/live-token"],
];
const ENV = { SITE_HOST: "skylingsapp.com", APP_URL: "https://app.skylingsapp.com" };
const cfg = siteConfigFrom(ENV);

describe("the widget's addresses", () => {
  it.each(PATHS)("the old address answers %s %s in place (no redirect, no 404)", (method, pathname) => {
    expect(siteRule({ cfg, host: LEGACY_SITE, method, pathname, signedIn: false, production: true })).toBeNull();
    expect(siteRule({ cfg, host: `www.${LEGACY_SITE}`, method, pathname, signedIn: false, production: true })).toBeNull();
  });
  it.each(PATHS)("the app address answers %s %s", (method, pathname) => {
    expect(siteRule({ cfg, host: "app.skylingsapp.com", method, pathname, signedIn: false, production: true })).toBeNull();
  });
  it("the website address does not serve them as the website", () => {
    const r = siteRule({ cfg, host: "skylingsapp.com", method: "GET", pathname: "/api/widget/day", signedIn: false, production: true });
    expect(r?.kind).not.toBe("serve");
  });
  it.each(PATHS)("the app's web view (shell) does not hide %s %s", (_m, pathname) => {
    expect(shellRoute(pathname, true)).toBeNull();
    expect(shellRoute(pathname, false)).toBeNull();
  });
});

describe("the proxy lets the key's routes through without a cookie, on both hosts, and still guards the rest", () => {
  const saved = { ...process.env };
  beforeEach(() => Object.assign(process.env, ENV));
  afterEach(() => {
    process.env = { ...saved };
  });
  const at = (host: string, method: string, path: string) =>
    proxy(new NextRequest(`https://${host}${path}`, { method, headers: { host, authorization: `Bearer lfw_${"A".repeat(43)}` } }));
  it.each([LEGACY_SITE, "app.skylingsapp.com"])("%s: no redirect and no sign-in wall on the three routes", (host) => {
    for (const [method, path] of [
      ["GET", "/api/widget/day"],
      ["POST", "/api/widget/tick"],
      ["DELETE", "/api/native/widget-key"],
    ] as const) {
      const r = at(host, method, path);
      expect(r.status).toBe(200); // NextResponse.next(): the route itself decides
      expect(r.headers.get("location")).toBeNull();
    }
  });
  it.each([LEGACY_SITE, "app.skylingsapp.com"])("%s: any other route with the key and no cookie still gets the proxy's 401", (host) => {
    for (const [method, path] of [
      ["GET", "/api/widget/next"],
      ["POST", "/api/jarvis/chat"],
      ["POST", "/api/apple-health/app-key"],
      ["POST", "/api/native/live-token"],
    ] as const) {
      expect(at(host, method, path).status).toBe(401);
    }
  });
});
