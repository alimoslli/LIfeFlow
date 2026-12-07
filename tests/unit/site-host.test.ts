import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanHost, hostHeaderOf, hostRule } from "@/lib/hq-host";
import { contentSecurityPolicy } from "@/lib/csp";
import { LEGACY_HOSTS, LEGACY_SITE } from "@/lib/ios-app";
import { appUrl, classifyHost, noindexHost, robotsFor, siteConfigFrom, siteRule, siteUrl, sitemapFor, type SiteConfig } from "@/lib/site-host";
import { relyingParty } from "@/server/auth/passkeys";
import { aasa } from "@/server/auth/aasa";
import { GET as linkFile } from "@/app/.well-known/apple-app-site-association/route";
import { hqManifest } from "@/hq/ui/hq-manifest";

const ENV = { SITE_HOST: "skylingsapp.com", APP_URL: "https://app.skylingsapp.com", HQ_HOST: "hq.skylingsapp.com" };
const CFG = siteConfigFrom(ENV) as SiteConfig;
const SITE = "skylingsapp.com";
const APP = "app.skylingsapp.com";
const HQ = "hq.skylingsapp.com";
const OLD = LEGACY_SITE;
const rule = (host: string, pathname: string, o: { method?: string; search?: string; signedIn?: boolean; cfg?: SiteConfig | null } = {}) =>
  siteRule({ cfg: o.cfg === undefined ? CFG : o.cfg, host, method: o.method, pathname, search: o.search, signedIn: o.signedIn ?? false });
const to = (url: string, status: 307 | 308 = 308) => ({ kind: "redirect-external", url, status });

describe("SITE_HOST", () => {
  it("is off unless a plain host, an app address and a different host", () => {
    expect(siteConfigFrom({})).toBeNull();
    expect(siteConfigFrom({ ...ENV, SITE_HOST: " " })).toBeNull();
    expect(siteConfigFrom({ ...ENV, SITE_HOST: "https://skylingsapp.com/x" })).toBeNull();
    expect(siteConfigFrom({ SITE_HOST: SITE })).toBeNull(); // no app to send people to
    expect(siteConfigFrom({ SITE_HOST: SITE, APP_URL: "https://skylingsapp.com" })).toBeNull(); // one host for both
    expect(siteConfigFrom({ ...ENV, SITE_HOST: "SkylingsApp.COM" })).toEqual({ siteHost: SITE, appHost: APP, hqHost: HQ });
  });
  it("changes nothing when off, on every host and path", () => {
    for (const host of [SITE, `www.${SITE}`, APP, HQ, OLD, "localhost:3100"])
      for (const p of ["/", "/login", "/hq", "/admin", "/privacy", "/api/x", "/.well-known/apple-app-site-association"])
        expect(rule(host, p, { cfg: null }), `${host}${p}`).toBeNull();
    expect(noindexHost(APP, null)).toBe(false);
    expect(robotsFor(APP, null)).toBeNull();
    expect(sitemapFor(SITE, null)).toBeNull();
  });
  it("leaves unknown hosts alone (preview addresses, localhost) and the HQ host to hostRule", () => {
    for (const host of ["localhost:3225", "x-git-main.vercel.app", HQ])
      for (const p of ["/", "/login", "/hq", "/admin"]) expect(rule(host, p), `${host}${p}`).toBeNull();
  });
  it("matches the host in lower case", () => {
    expect(rule("WWW.SkylingsApp.com", "/privacy")).toEqual(to(`https://${SITE}/privacy`));
    expect(rule(APP.toUpperCase(), "/hq")).toEqual({ kind: "notfound" });
  });
});

describe("the website host", () => {
  it("serves its own pages and assets", () => {
    for (const p of [
      "/",
      "/about",
      "/landing",
      "/privacy",
      "/terms",
      "/integrity",
      "/support",
      "/robots.txt",
      "/sitemap.xml",
      "/.well-known/apple-app-site-association",
      "/_next/static/a.js",
      "/brand/x.png",
      "/icons/x.png",
      "/api/errors",
    ])
      expect(rule(SITE, p), p).toEqual({ kind: "serve" });
  });
  it("sends every other page to the app host, keeping path and query", () => {
    for (const p of [
      "/login",
      "/signup",
      "/waitlist",
      "/tasks",
      "/money/bills",
      "/jarvis",
      "/settings/security",
      "/reset-password",
      "/api/auth/google/callback",
      "/sw.js",
    ])
      expect(rule(SITE, p, { search: "?invite=abc&token=t1" }), p).toEqual(to(`https://${APP}${p}?invite=abc&token=t1`));
    expect(rule(SITE, "/signup", { method: "POST" })).toEqual(to(`https://${APP}/signup`));
  });
  it("has no internal tools", () => {
    for (const p of ["/hq", "/hq/work", "/admin", "/admin/people", "/api/hq/report", "/hq-handoff", "/hq-sign-in"])
      expect(rule(SITE, p), p).toEqual({ kind: "notfound" });
  });
  it("sends www to the website for any method and path", () => {
    expect(rule(`www.${SITE}`, "/", { method: "POST" })).toEqual(to(`https://${SITE}/`));
    expect(rule(`www.${SITE}`, "/login", { search: "?a=1" })).toEqual(to(`https://${SITE}/login?a=1`));
  });
});

describe("the app host", () => {
  it("has no internal tools: Admin, Headquarters and the agents' API are not found", () => {
    for (const p of ["/hq", "/hq/team", "/admin", "/admin/people", "/api/hq/report", "/api/hq-auth/options"])
      expect(rule(APP, p, { signedIn: true }), p).toEqual({ kind: "notfound" });
  });
  it("sends the marketing pages to the website and the signed-out front page to sign-in", () => {
    expect(rule(APP, "/about")).toEqual(to(`https://${SITE}/about`));
    expect(rule(APP, "/landing", { search: "?x=1" })).toEqual(to(`https://${SITE}/?x=1`));
    expect(rule(APP, "/", { signedIn: false })).toEqual({ kind: "redirect", path: "/login" });
    expect(rule(APP, "/", { signedIn: true })).toBeNull();
  });
  it("answers everything else itself, the legal pages and the owner's hand-off included", () => {
    for (const p of [
      "/login",
      "/privacy",
      "/terms",
      "/support",
      "/integrity",
      "/tasks",
      "/app-return",
      "/plaid-oauth",
      "/api/cron/sync",
      "/api/sms/inbound",
      "/hq-handoff",
      "/.well-known/apple-app-site-association",
    ])
      expect(rule(APP, p, { signedIn: true }), p).toBeNull();
  });
  it("is noindex, the website and the old address are not", () => {
    expect(noindexHost(APP, CFG)).toBe(true);
    expect(noindexHost(HQ, CFG)).toBe(true);
    for (const h of [SITE, `www.${SITE}`, OLD]) expect(noindexHost(h, CFG), h).toBe(false);
  });
});

describe("the old address", () => {
  it("sends marketing pages to the website, one hop, query kept", () => {
    for (const p of ["/", "/about", "/landing", "/privacy", "/terms", "/integrity", "/support"])
      expect(rule(OLD, p, { search: "?invite=abc" }), p).toMatchObject(to(`https://${SITE}${p}?invite=abc`));
    expect(rule(`www.${OLD}`, "/privacy")).toEqual(to(`https://${SITE}/privacy`));
  });
  it("sends the front page to the app host when the old session cookie is there (an installed old web app), and only then", () => {
    // a cookie decides it: a 307 that no browser keeps; without the cookie a 308 for search, flagged as cookie-dependent too
    expect(rule(OLD, "/", { signedIn: true })).toEqual({ ...to(`https://${APP}/`, 307), byCookie: true });
    expect(rule(OLD, "/", { signedIn: false })).toEqual({ ...to(`https://${SITE}/`), byCookie: true });
    expect(rule(OLD, "/privacy", { signedIn: true })).not.toHaveProperty("byCookie"); // other marketing 308s stay plain and permanent
    expect(rule(OLD, "/about", { signedIn: true })).toEqual(to(`https://${SITE}/about`)); // every other marketing page stays the website's
    expect(rule(OLD, "/", { signedIn: true, method: "POST" })).toBeNull();
  });
  it("sends app pages to the app host, query kept", () => {
    for (const p of [
      "/login",
      "/signup",
      "/waitlist",
      "/reset-password",
      "/forgot-password",
      "/tasks",
      "/plan",
      "/money",
      "/money/bills",
      "/jarvis",
      "/settings/security",
      "/hq-handoff",
    ])
      expect(rule(OLD, p, { search: "?token=t1" }), p).toEqual(to(`https://${APP}${p}?token=t1`));
  });
  it("sends Headquarters and Admin to the HQ host with a 307", () => {
    expect(rule(OLD, "/hq/work", { search: "?desk=1" })).toEqual(to(`https://${HQ}/hq/work?desk=1`, 307));
    expect(rule(OLD, "/admin/people")).toEqual(to(`https://${HQ}/admin/people`, 307));
    // with no HQ host there is nowhere to send them: left alone
    expect(rule(OLD, "/hq", { cfg: siteConfigFrom({ SITE_HOST: SITE, APP_URL: ENV.APP_URL }) })).toBeNull();
  });
  it("never redirects what cannot follow or must not move", () => {
    for (const p of [
      "/.well-known/apple-app-site-association",
      "/app-return",
      "/plaid-oauth",
      "/api/auth/google/callback",
      "/api/sms/inbound",
      "/api/inbox/email",
      "/api/apple-health/ingest",
      "/api/cron/sync",
      "/api/hq/report",
      "/sw.js",
      "/manifest.webmanifest",
      "/robots.txt",
      "/sitemap.xml",
      "/_next/static/a.js",
      "/brand/a.png",
      "/icons/a.png",
    ])
      expect(rule(OLD, p), p).toBeNull();
  });
  it("never redirects a POST", () => {
    for (const p of ["/login", "/", "/privacy", "/hq", "/api/sms/inbound"]) expect(rule(OLD, p, { method: "POST" }), p).toBeNull();
  });
});

describe("an address that is none of ours, in production", () => {
  const prod = (host: string, pathname: string, o: { method?: string; signedIn?: boolean } = {}) =>
    siteRule({ cfg: CFG, host, pathname, method: o.method, signedIn: o.signedIn ?? true, production: true });
  it("never serves the internal tools, the agents' API or the hand-off", () => {
    for (const p of ["/hq", "/hq/team", "/admin", "/admin/people", "/api/hq/report", "/api/hq-auth/options", "/hq-handoff"])
      expect(prod("lifeflow-abc.vercel.app", p), p).toEqual({ kind: "notfound" });
  });
  it("is noindex and treated like the app host for the rest", () => {
    expect(noindexHost("lifeflow-abc.vercel.app", CFG, true)).toBe(true);
    expect(prod("lifeflow-abc.vercel.app", "/about")).toEqual(to(`https://${SITE}/about`));
    expect(prod("lifeflow-abc.vercel.app", "/tasks")).toBeNull();
  });
  it("leaves preview deploys and local runs alone", () => {
    expect(rule("lifeflow-git-x.vercel.app", "/hq")).toBeNull();
    expect(rule("localhost:3225", "/admin")).toBeNull();
    expect(noindexHost("lifeflow-git-x.vercel.app", CFG)).toBe(false);
  });
});

describe("which header names the host", () => {
  it("is host first, so a spoofed x-forwarded-host never moves a request to another host", () => {
    const h = new Headers({ host: APP, "x-forwarded-host": HQ });
    expect(hostHeaderOf(h)).toBe(APP);
    expect(classifyHost(hostHeaderOf(h), CFG)).toBe("app");
    expect(rule(hostHeaderOf(h)!, "/hq")).toEqual({ kind: "notfound" });
    expect(hostHeaderOf(new Headers({ "x-forwarded-host": HQ }))).toBe(HQ); // only when there is no host
    expect(hostHeaderOf(new Headers({ host: "localhost:3225" }))).toBe("localhost:3225"); // local runs and e2e
    expect(classifyHost("localhost:3225", CFG)).toBe("other");
    expect(hostHeaderOf(new Headers())).toBeNull();
  });
});

describe("host matching", () => {
  it("takes the first of a list, drops a trailing dot and the default ports, lower case", () => {
    expect(cleanHost("app.skylingsapp.com.")).toBe(APP);
    expect(cleanHost("app.skylingsapp.com:443")).toBe(APP);
    expect(cleanHost("APP.skylingsapp.com.:443")).toBe(APP);
    expect(cleanHost("app.skylingsapp.com:80")).toBe(APP);
    expect(cleanHost("app.skylingsapp.com, evil.example")).toBe(APP);
    expect(cleanHost("localhost:3225")).toBe("localhost:3225");
    expect(cleanHost(null)).toBe("");
    expect(rule("hq.skylingsapp.com.:443", "/hq")).toBeNull();
    expect(rule("app.skylingsapp.com.", "/hq")).toEqual({ kind: "notfound" });
    expect(rule("app.skylingsapp.com, evil.example", "/admin")).toEqual({ kind: "notfound" });
  });
});

describe("the content security policy", () => {
  it("allows forms to the site, and to Headquarters' own address only when HQ_HOST is set (the hand-off)", () => {
    expect(contentSecurityPolicy({})).toContain("form-action 'self';");
    expect(contentSecurityPolicy({ HQ_HOST: HQ })).toContain(`form-action 'self' https://${HQ};`);
    expect(contentSecurityPolicy({ HQ_HOST: "https://evil.example/x" })).toContain("form-action 'self';");
    expect(contentSecurityPolicy({ HQ_HOST: HQ })).toContain("frame-ancestors 'none'");
  });
});

describe("encoded paths", () => {
  it("never slip past the internal-tool 404s on the website, the app host or an unknown host in production", () => {
    for (const p of ["/%68q", "/%61dmin", "/hq%2Fpasskey", "/api/%68q/report"]) {
      expect(rule(SITE, p, { signedIn: true }), `site ${p}`).toEqual({ kind: "notfound" });
      expect(rule(APP, p, { signedIn: true }), `app ${p}`).toEqual({ kind: "notfound" });
      expect(siteRule({ cfg: CFG, host: "x.vercel.app", pathname: p, signedIn: true, production: true }), `other ${p}`).toEqual({ kind: "notfound" });
    }
  });
  it("hide the hand-off from the website and unknown hosts, but not from the app host where it lives", () => {
    expect(rule(SITE, "/%68q-handoff", { signedIn: true })).toEqual({ kind: "notfound" });
    expect(siteRule({ cfg: CFG, host: "x.vercel.app", pathname: "/%68q-handoff", signedIn: true, production: true })).toEqual({ kind: "notfound" });
    expect(rule(APP, "/%68q-handoff", { signedIn: true })).toBeNull();
  });
  it("keep the redirect target as the request wrote it", () => {
    expect(rule(LEGACY_SITE, "/tasks%20x", { search: "?a=1" })).toEqual(to(`https://${APP}/tasks%20x?a=1`));
  });
});

describe("the HQ host (hostRule, switch on)", () => {
  it("lets the unauthenticated sign-in API through (signed out)", () => {
    for (const p of ["/api/hq-auth/options", "/api/hq-auth/verify", "/api/hq-auth/handoff", "/api/hq-auth/register-options"])
      expect(hostRule({ hqHost: HQ, host: HQ, pathname: p, signedIn: false }), p).toEqual({ kind: "pass" });
  });
  const hq = (p: string, signedIn = true) => hostRule({ hqHost: HQ, host: HQ, pathname: p, signedIn });
  it("serves /hq*, /admin*, /api/hq/* and /hq-sign-in, and nothing else", () => {
    for (const p of ["/hq", "/hq/team", "/admin", "/admin/app", "/api/hq/report", "/hq-sign-in", "/api/hq-auth/verify"])
      expect(hq(p, true)?.kind, p).not.toBe("notfound");
    for (const p of ["/login", "/tasks", "/privacy", "/.well-known/apple-app-site-association", "/hq-handoff", "/robots.txt"])
      expect(hq(p), p).toEqual({ kind: "notfound" });
  });
});

describe("the link file", () => {
  it("is never redirected on the website, app and old hosts, and is not served by the HQ host", async () => {
    for (const host of [SITE, APP, OLD]) {
      const d = rule(host, "/.well-known/apple-app-site-association");
      expect(d === null || d.kind === "serve", host).toBe(true);
    }
    expect(hostRule({ hqHost: HQ, host: HQ, pathname: "/.well-known/apple-app-site-association", signedIn: true })).toEqual({ kind: "notfound" });
    process.env.APPLE_TEAM_ID = "ABCDE12345";
    try {
      const res = linkFile();
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/json");
      expect(res.headers.get("location")).toBeNull();
      expect(aasa({ APPLE_TEAM_ID: "ABCDE12345" })).not.toBeNull();
    } finally {
      delete process.env.APPLE_TEAM_ID;
    }
  });
});

describe("robots.txt and the sitemap per host", () => {
  it("lets the website be found and lists only its real pages", () => {
    const r = robotsFor(SITE, CFG) as string;
    expect(r).toContain("Allow: /");
    expect(r).not.toMatch(/Disallow: \/\s*$/m);
    expect(r).toContain(`Sitemap: https://${SITE}/sitemap.xml`);
    const m = sitemapFor(SITE, CFG) as string;
    expect([...m.matchAll(/<loc>(.*?)<\/loc>/g)].map((x) => x[1])).toEqual([
      `https://${SITE}/`,
      `https://${SITE}/privacy`,
      `https://${SITE}/terms`,
      `https://${SITE}/support`,
      `https://${SITE}/integrity`,
    ]);
  });
  it("keeps the app and HQ out without hiding the noindex, and has no sitemap", () => {
    for (const h of [APP, HQ]) {
      const r = robotsFor(h, CFG) as string;
      expect(r).not.toMatch(/Disallow: \/\s*$/m);
      expect(r).toContain("Disallow: /api/");
      expect(r).toContain("Disallow: /hq");
      expect(sitemapFor(h, CFG)).toBeNull();
    }
  });
  it("lets everything on the old address be seen, so the redirects are found", () => {
    const r = robotsFor(OLD, CFG) as string;
    expect(r).toContain("Allow: /");
    expect(r).not.toContain("Disallow");
    expect(r).toContain(`Sitemap: https://${SITE}/sitemap.xml`);
    expect(sitemapFor(OLD, CFG)).toBeNull();
  });
});

describe("the two public addresses", () => {
  it("keep the app and the website apart, and today's address when nothing is set", () => {
    expect(appUrl(ENV)).toBe("https://app.skylingsapp.com");
    expect(siteUrl({ ...ENV, SITE_URL: "https://skylingsapp.com/" })).toBe("https://skylingsapp.com");
    expect(siteUrl(ENV)).toBe("https://skylingsapp.com"); // SITE_HOST set, SITE_URL not: the website, never the app host
    expect(siteUrl({ ...ENV, SITE_URL: "https://other.example" })).toBe("https://other.example"); // an explicit SITE_URL wins
    expect(siteUrl({ APP_URL: ENV.APP_URL })).toBe("https://app.skylingsapp.com"); // split off: as today
    expect(appUrl({})).toBe(`https://${OLD}`);
    expect(siteUrl({ APP_URL: "https://x.test/" })).toBe("https://x.test");
  });
});

describe("passkeys under the new name", () => {
  it("use rpID skylingsapp.com for the app and the HQ host, and accept no other origin", () => {
    const rp = relyingParty("https://evil.example/x", { APP_URL: ENV.APP_URL, WEBAUTHN_RP_ID: SITE, HQ_HOST: HQ });
    expect(rp.rpID).toBe(SITE);
    expect(rp.origin).toBe(`https://${APP}`);
    expect(rp.origins).toEqual([`https://${APP}`, `https://${HQ}`]);
    for (const o of [`https://${SITE}`, `https://www.${SITE}`, `https://${OLD}`]) expect(rp.origins).not.toContain(o);
  });
});

describe("Headquarters installs as its own app", () => {
  it("opens at /hq with its own name and icon, and the page's copy says the same", () => {
    const m = hqManifest();
    expect(m.start_url).toBe("/hq");
    expect(m.name).toBe("LifeFlow HQ");
    expect(m.icons?.every((i) => i.src.startsWith("/hq/"))).toBe(true);
    const file = JSON.parse(readFileSync(new URL("../../public/hq/manifest-own.webmanifest", import.meta.url), "utf8"));
    expect(file).toEqual(JSON.parse(JSON.stringify(m)));
  });
});

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx)$/.test(n)) out.push(p);
  }
  return out;
}

describe("source guards", () => {
  const root = new URL("../../src", import.meta.url).pathname;
  const files = sourceFiles(root);
  it("names the old address only in the legacy list", () => {
    const bad = files.filter((f) => !f.endsWith("/lib/ios-app.ts") && /lifeflowweb\.com/i.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
    expect(LEGACY_HOSTS).toContain(OLD);
  });
  it("sets no cookie for a whole domain (they stay host-only)", () => {
    const bad = files.filter(
      (f) =>
        /domain\s*:/.test(readFileSync(f, "utf8")) &&
        /cookies?\(\)|\.set\(/.test(readFileSync(f, "utf8")) &&
        /domain\s*:\s*["'`$a-zA-Z]/.test(readFileSync(f, "utf8").replace(/\/\/.*$/gm, "")),
    );
    expect(bad).toEqual([]);
  });
  it("registers the service worker only from the app shell", () => {
    const users = files
      .filter((f) => /<PwaClient|from "\.\.\/pwa\/pwa-client"|components\/pwa\/pwa-client/.test(readFileSync(f, "utf8")))
      .map((f) => f.replace(root, ""));
    expect(users).toEqual(["/components/shell/app-shell.tsx"]);
    expect(files.filter((f) => /serviceWorker\.register/.test(readFileSync(f, "utf8"))).map((f) => f.replace(root, ""))).toEqual([
      "/components/pwa/pwa-client.tsx",
    ]);
  });
  it("builds no redirect target from a request value", () => {
    const src = readFileSync(join(root, "lib/site-host.ts"), "utf8");
    expect(src).not.toMatch(/searchParams|headers\.get|req\./);
  });
});
