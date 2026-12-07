/**
 * The domain split (owner's yes, 2026-12-07; docs/backlog/2026-12-07-rename-and-domain-move.md): the website, the app, Headquarters
 * and the old address each answer for their own paths. Pure rules, shared by the proxy, the pages and the robots and sitemap
 * routes, on the `hq-host.ts` pattern. `SITE_HOST` unset means nothing here applies and the app works exactly as before.
 *
 * Hosts (all compared lower case; the request's host is the `host` header, then `x-forwarded-host`; see hostHeaderOf):
 *   site   `SITE_HOST` (skylingsapp.com): marketing only, no session, no service worker. `www.` sends to it.
 *   app    the host of `APP_URL` (app.skylingsapp.com): the app, noindex; no internal tools.
 *   hq     `HQ_HOST` (hq.skylingsapp.com): handled by `hostRule` in hq-host.ts.
 *   legacy `LEGACY_HOSTS` (ios-app.ts): redirects pages, answers the link file and every API path in place.
 * A redirect target is built only from configuration and the request's own path and query, never from a value the request names.
 */
import { LEGACY_HOSTS, LEGACY_SITE } from "@/lib/ios-app";
import { cleanHost, hqHostFrom } from "@/lib/hq-host";

type Env = Record<string, string | undefined>;

export type SiteConfig = { siteHost: string; appHost: string; hqHost: string | null };

const HOST_RE = /^[a-z0-9.-]+(:\d+)?$/;
const originOf = (host: string) => `${/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https"}://${host}`;

/** The configured split, or null while the switch is off (or APP_URL is missing, or the site and the app would be one host). */
export function siteConfigFrom(env: Env = process.env): SiteConfig | null {
  const siteHost = env.SITE_HOST?.trim().toLowerCase();
  if (!siteHost || !HOST_RE.test(siteHost)) return null;
  let appHost = "";
  try {
    appHost = env.APP_URL?.trim() ? new URL(env.APP_URL.trim()).host.toLowerCase() : "";
  } catch {}
  if (!appHost || appHost === siteHost || appHost === `www.${siteHost}`) return null;
  return { siteHost, appHost, hqHost: hqHostFrom(env) };
}

export type HostClass = "site" | "www" | "app" | "hq" | "legacy" | "other";

/** Which of our names a host is; "other" is anything else (a preview address, localhost), which no rule here touches. */
export function classifyHost(host: string | null | undefined, cfg: SiteConfig): HostClass {
  const h = cleanHost(host);
  if (h === cfg.siteHost) return "site";
  if (h === `www.${cfg.siteHost}`) return "www";
  if (h === cfg.appHost) return "app";
  if (cfg.hqHost && h === cfg.hqHost) return "hq";
  if (LEGACY_HOSTS.includes(h)) return "legacy";
  return "other";
}

/** The two public addresses; one helper each so no page names a host. `SITE_URL` falls back to `APP_URL`, which falls back to today's address. */
export function appUrl(env: Env = process.env): string {
  return (env.APP_URL?.trim() || `https://${LEGACY_SITE}`).replace(/\/+$/, "");
}
export function siteUrl(env: Env = process.env): string {
  // With the split on, the website is SITE_HOST: a canonical never names the app (noindex) host, even if SITE_URL was forgotten.
  const siteHost = siteConfigFrom(env)?.siteHost;
  return (env.SITE_URL?.trim() || (siteHost ? originOf(siteHost) : appUrl(env))).replace(/\/+$/, "");
}

export type SiteDecision =
  | { kind: "serve" } // answer here with no session rules (the website)
  | { kind: "redirect"; path: string } // same host, a path of ours
  | { kind: "redirect-external"; url: string; status: 307 | 308; /** the target depends on a cookie: never cached, varies by cookie */ byCookie?: true }
  | { kind: "notfound" };

/** The path decoded once; one that cannot be decoded is read as it is (and the router will not find it either). */
function safeDecode(p: string): string {
  try {
    return decodeURIComponent(p);
  } catch {
    return p;
  }
}

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);
const underAny = (pathname: string, bases: readonly string[]) => bases.some((b) => under(pathname, b));

/** The pages the website owns. */
export const MARKETING_PATHS = ["/", "/about", "/landing", "/privacy", "/terms", "/integrity", "/support"] as const;
const isMarketing = (p: string) =>
  p === "/" ||
  underAny(
    p,
    MARKETING_PATHS.filter((x) => x !== "/"),
  );
/** The pages that answer on the app host too (Settings, sign-in and App Review link to them); their canonical is the website. */
export const LEGAL_PATHS = ["/privacy", "/terms", "/integrity", "/support"] as const;
const ASSETS = ["/_next", "/brand", "/icons", "/screenshots"] as const;
const LINK_FILE = "/.well-known/apple-app-site-association";
/** Never redirected on the old address: callers and files that cannot follow a redirect, or must not move. */
const LEGACY_IN_PLACE = [
  "/.well-known",
  "/app-return",
  "/plaid-oauth",
  "/api",
  "/sw.js",
  "/manifest.webmanifest",
  "/sitemap.xml",
  "/robots.txt",
  "/offline",
  ...ASSETS,
] as const;

/**
 * What to do with a request, or null to let the normal rules run (switch off, the HQ host and unknown hosts, and everything the
 * app host and the old address keep answering themselves).
 */
export function siteRule(opts: {
  cfg: SiteConfig | null;
  host: string | null | undefined;
  method?: string;
  pathname: string;
  search?: string;
  signedIn: boolean;
  /** Production (VERCEL_ENV): a host that is none of ours (a *.vercel.app alias) is treated as the app host, so it never serves internal tools. */
  production?: boolean;
}): SiteDecision | null {
  const { cfg } = opts;
  if (!cfg) return null;
  // Matching reads the path once decoded ("/%68q" is "/hq" to the router); the redirect target keeps the path as it came.
  const raw = opts.pathname;
  const pathname = safeDecode(raw);
  const search = opts.search ?? "";
  const method = (opts.method ?? "GET").toUpperCase();
  const readOnly = method === "GET" || method === "HEAD";
  const at = (host: string) => `${originOf(host)}${raw}${search}`;
  const cls = classifyHost(opts.host, cfg);
  // An address that is none of ours, in production, never hands the owner over to Headquarters.
  if (cls === "other" && opts.production && under(pathname, "/hq-handoff")) return { kind: "notfound" };
  switch (cls === "other" && opts.production ? "app" : cls) {
    case "www":
      return { kind: "redirect-external", url: at(cfg.siteHost), status: 308 };
    case "site": {
      // Internal tools do not exist here (a plain 404, not a hand-over: the owner's address is HQ's own).
      if (under(pathname, "/hq") || under(pathname, "/admin") || under(pathname, "/api/hq") || under(pathname, "/hq-handoff") || under(pathname, "/hq-sign-in"))
        return { kind: "notfound" };
      if (
        isMarketing(pathname) ||
        underAny(pathname, ASSETS) ||
        pathname === LINK_FILE ||
        pathname === "/robots.txt" ||
        pathname === "/sitemap.xml" ||
        pathname === "/api/errors"
      )
        return { kind: "serve" };
      return { kind: "redirect-external", url: at(cfg.appHost), status: 308 };
    }
    case "app": {
      if (under(pathname, "/hq") || under(pathname, "/admin") || under(pathname, "/api/hq") || under(pathname, "/api/hq-auth")) return { kind: "notfound" };
      if (readOnly && (under(pathname, "/about") || under(pathname, "/landing")))
        return { kind: "redirect-external", url: `${originOf(cfg.siteHost)}${pathname === "/about" ? "/about" : "/"}${search}`, status: 308 };
      // The front page signed out is the way in (as the App Store app already does).
      if (readOnly && pathname === "/" && !opts.signedIn) return { kind: "redirect", path: "/login" };
      return null;
    }
    case "legacy": {
      if (!readOnly) return null; // a POST (a form, an action, a webhook) is never redirected
      if (underAny(pathname, LEGACY_IN_PLACE)) return null;
      // An installed old web app opens "/": it carries the old session cookie, so it is a person of the app, not a visitor of the website.
      // Only that the cookie exists decides (it is never read); the target is the app host's own front door, which sends a stale one to sign-in.
      // A cookie decides this one, so a browser must never keep the answer (a 307, no-store, Vary: Cookie); the same address without
      // the cookie stays a 308 for search, but is not kept by a browser either.
      if (pathname === "/" && opts.signedIn) return { kind: "redirect-external", url: at(cfg.appHost), status: 307, byCookie: true };
      if (pathname === "/") return { kind: "redirect-external", url: at(cfg.siteHost), status: 308, byCookie: true };
      if (isMarketing(pathname)) return { kind: "redirect-external", url: at(cfg.siteHost), status: 308 };
      if (under(pathname, "/hq") || under(pathname, "/admin")) return cfg.hqHost ? { kind: "redirect-external", url: at(cfg.hqHost), status: 307 } : null;
      return { kind: "redirect-external", url: at(cfg.appHost), status: 308 };
    }
    default:
      return null; // the HQ host is hostRule's, anything else is untouched
  }
}

/** Hosts whose every response says "do not index" (X-Robots-Tag). The website and the old address are never in it. */
export const noindexHost = (host: string | null | undefined, cfg: SiteConfig | null, production = false): boolean => {
  if (!cfg) return false;
  const c = classifyHost(host, cfg);
  return c === "app" || c === "hq" || (c === "other" && production);
};

/** robots.txt per host, or null for "no file" (the switch is off). The app host never says `Disallow: /`: a page Google cannot fetch cannot show its noindex. */
export function robotsFor(host: string | null | undefined, cfg: SiteConfig | null): string | null {
  if (!cfg) return null;
  const sitemap = `Sitemap: ${originOf(cfg.siteHost)}/sitemap.xml`;
  const cls = classifyHost(host, cfg);
  if (cls === "site" || cls === "legacy") return ["User-agent: *", "Allow: /", ...(cls === "site" ? ["Disallow: /api/"] : []), "", sitemap, ""].join("\n");
  return ["User-agent: *", "Disallow: /api/", "Disallow: /hq", "Disallow: /admin", ""].join("\n");
}

/** The website's sitemap: only its real pages. Any other host has none. */
export function sitemapFor(host: string | null | undefined, cfg: SiteConfig | null): string | null {
  if (!cfg || classifyHost(host, cfg) !== "site") return null;
  const urls = ["/", "/privacy", "/terms", "/support", "/integrity"].map((p) => `<url><loc>${originOf(cfg.siteHost)}${p}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}
