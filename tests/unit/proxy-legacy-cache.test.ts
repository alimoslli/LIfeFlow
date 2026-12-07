import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { proxy } from "@/proxy";
import { LEGACY_SITE } from "@/lib/ios-app";

const saved = { ...process.env };
beforeEach(() => Object.assign(process.env, { SITE_HOST: "skylingsapp.com", APP_URL: "https://app.skylingsapp.com", HQ_HOST: "hq.skylingsapp.com" }));
afterEach(() => {
  process.env = { ...saved };
});
const get = (path: string, cookie?: string) =>
  proxy(new NextRequest(`https://${LEGACY_SITE}${path}`, { headers: { host: LEGACY_SITE, ...(cookie ? { cookie } : {}) } }));

describe("the old address's front page redirect, which a cookie decides", () => {
  it("with the old session cookie: a 307 to the app, never kept by a browser", () => {
    const r = get("/", "bf_session=anything");
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("https://app.skylingsapp.com/");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("vary")).toBe("Cookie");
  });
  it("without it: still a 308 for search, not kept by a browser either", () => {
    const r = get("/");
    expect(r.status).toBe(308);
    expect(r.headers.get("location")).toBe("https://skylingsapp.com/");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("vary")).toBe("Cookie");
  });
  it("every other marketing redirect stays a plain, permanent 308 with no cache headers", () => {
    const r = get("/privacy", "bf_session=x");
    expect(r.status).toBe(308);
    expect(r.headers.get("cache-control")).toBeNull();
    expect(r.headers.get("vary")).toBeNull();
  });
});
