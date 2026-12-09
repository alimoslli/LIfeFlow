import { NextResponse, type NextRequest } from "next/server";
import { HQ_SIGN_IN, hostHeaderOf, hostRule, hqHostFrom } from "@/lib/hq-host";
import { isShellAgent, shellRoute } from "@/lib/shell-route";
import { noindexHost, siteConfigFrom, siteRule } from "@/lib/site-host";

/**
 * Optimistic redirect for signed-out visitors. This only checks that a
 * session cookie exists; every page, action and API route still validates
 * the session on the server.
 */
const PUBLIC = [
  "/login",
  "/landing",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/api/auth",
  "/app-return",
  "/.well-known/apple-app-site-association",
  "/privacy",
  "/support",
  "/about",
  "/integrity",
  "/api/sms/inbound",
  "/api/errors",
  "/desktop/connect",
  "/api/desktop/exchange",
  "/api/desktop/latest",
  "/api/billing/webhook",
  "/api/app-store/notifications", // Apple's server notifications: nothing is done without a valid Apple signature
  "/terms",
  "/api/health",
  "/api/version",
  "/api/apple-health/ingest",
  "/api/push/native", // the route checks the session itself; its DELETE also works on a device token alone (a session that expired)
  "/api/widget/day", // the widget's own key (Bearer lfw_...) or the session; the route checks which
  "/api/widget/tick",
  "/api/native/widget-key", // DELETE by the key alone (after the session ended); POST needs the session and the route checks it
  "/api/hq/report",
  "/api/hq/inbox",
  "/api/hq/errors",
  "/api/hq/files",
  "/api/hq/mcp",
  "/api/hq/whatsapp",
  "/api/integrations/plaid/webhook",
  "/api/cron/sync",
  "/api/cron/notify",
  "/api/cron/promises",
  "/api/cron/stars",
  "/api/inbox/email",
  "/offline",
  "/sw.js",
  "/robots.txt", // the route answers per host (404 while SITE_HOST is off)
  "/sitemap.xml",
];

export function proxy(req: NextRequest) {
  const res = route(req);
  // The app and Headquarters are never indexed (SITE_HOST on; the website and the old address are not in this).
  if (noindexHost(hostHeaderOf(req.headers), siteConfigFrom(), process.env.VERCEL_ENV === "production")) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

function route(req: NextRequest): NextResponse {
  const { pathname } = req.nextUrl;
  const host = hostHeaderOf(req.headers);
  // The domain split (SITE_HOST, owner 2026-12-07): the website, the app and the old address each answer for their own paths.
  // Unset, none of this runs. Redirect targets are built from configuration and this request's own path and query only.
  const site = siteRule({
    cfg: siteConfigFrom(),
    host,
    method: req.method,
    pathname,
    search: req.nextUrl.search,
    signedIn: req.cookies.has("bf_session"),
    production: process.env.VERCEL_ENV === "production",
  });
  if (site) {
    if (site.kind === "notfound") return new NextResponse("Not found", { status: 404 });
    if (site.kind === "redirect-external") {
      const r = NextResponse.redirect(site.url, site.status);
      if (site.byCookie) {
        r.headers.set("Cache-Control", "no-store");
        r.headers.set("Vary", "Cookie");
      }
      return r;
    }
    if (site.kind === "redirect") {
      const url = req.nextUrl.clone();
      url.pathname = site.path;
      url.search = "";
      return NextResponse.redirect(url);
    }
    // The website: no session is read, and it is not the app (no splash). The front page is the landing page.
    const headers = new Headers(req.headers);
    headers.set("x-lf-landing", "1");
    if (pathname === "/") {
      const url = req.nextUrl.clone();
      url.pathname = "/landing";
      return NextResponse.rewrite(url, { request: { headers } });
    }
    return NextResponse.next({ request: { headers } });
  }
  // Headquarters on its own address (HQ_HOST, owner 2026-12-01): there only HQ's paths exist. Unset, none of this runs.
  const rule = hostRule({
    hqHost: hqHostFrom(),
    host,
    pathname,
    search: req.nextUrl.search,
    signedIn: req.cookies.has("bf_session"),
  });
  if (rule) {
    if (rule.kind === "notfound") return new NextResponse("Not found", { status: 404 });
    if (rule.kind === "redirect-external") return NextResponse.redirect(rule.url, 307);
    const url = req.nextUrl.clone();
    if (rule.kind === "redirect") {
      url.pathname = rule.path;
      url.search = "";
      return NextResponse.redirect(url);
    }
    if (rule.kind === "rewrite") {
      url.pathname = rule.path;
      return NextResponse.rewrite(url);
    }
    // The sign-in page is not the app: no splash.
    if (pathname === HQ_SIGN_IN) {
      const headers = new Headers(req.headers);
      headers.set("x-lf-landing", "1");
      return NextResponse.next({ request: { headers } });
    }
    return NextResponse.next();
  }
  // Inside the iPhone app: the app, never the website, and no internal tools (lib/shell-route.ts; not a security boundary)
  if (isShellAgent(req.headers.get("user-agent"))) {
    const route = shellRoute(pathname, req.cookies.has("bf_session"));
    // an address that doesn't exist, so the app's own 404 page answers (with its back button) instead of a bare line of text
    if (route?.kind === "notfound") return NextResponse.rewrite(new URL("/page-not-found", req.url), { status: 404 });
    if (route?.kind === "redirect") {
      const url = req.nextUrl.clone();
      url.pathname = route.path;
      url.search = "";
      return NextResponse.redirect(url);
    }
  }
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (!req.cookies.has("bf_session")) {
    // Admin and Headquarters answer "not found" to everyone but the owner, signed out included (ADR 0022): requireAdmin() on each page does it.
    if (pathname === "/admin" || pathname.startsWith("/admin/") || pathname === "/hq" || pathname.startsWith("/hq/")) return NextResponse.next();
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    if (pathname === "/") {
      // Signed-out visitors see the landing page at the same address. The header lets the root layout skip the app splash.
      const headers = new Headers(req.headers);
      headers.set("x-lf-landing", "1");
      const url = req.nextUrl.clone();
      url.pathname = "/landing";
      return NextResponse.rewrite(url, { request: { headers } });
    }
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }
  // The path, for the app layout's waitlist check (a request header set here, so a browser can't supply its own).
  const headers = new Headers(req.headers);
  headers.set("x-lf-path", pathname);
  // LifeFlow for Mac's windows are see-through and never show the opening screen (ADR 0036)
  if (pathname.startsWith("/desktop/") || pathname === "/widget-frame") headers.set("x-lf-landing", "1");
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon.svg|icons/|.*\\.(?:svg|png|jpg|ico|webp|webmanifest)$).*)"],
};
