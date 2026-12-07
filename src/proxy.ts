import { NextResponse, type NextRequest } from "next/server";
import { HQ_SIGN_IN, hostRule, hqHostFrom } from "@/lib/hq-host";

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
  "/terms",
  "/api/health",
  "/api/version",
  "/api/apple-health/ingest",
  "/api/push/native", // the route checks the session itself; its DELETE also works on a device token alone (a session that expired)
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
];

/** The website's own pages, which the App Store app must never show. */
const WEBSITE_ONLY = ["/", "/landing", "/about"];
/** Where the App Store app goes instead of a website page, or null to carry on. */
export function websiteInApp(pathname: string, ua: string | null, signedIn: boolean): string | null {
  if (!/LifeFlowApp/.test(ua ?? "") || !WEBSITE_ONLY.includes(pathname)) return null;
  if (!signedIn) return "/login";
  return pathname === "/" ? null : "/";
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Headquarters on its own address (HQ_HOST, owner 2026-12-01): there only HQ's paths exist. Unset, none of this runs.
  const rule = hostRule({
    hqHost: hqHostFrom(),
    host: req.headers.get("x-forwarded-host") ?? req.headers.get("host"),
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
  // The App Store app is the app, never the website (owner, 2026-12-06): signed out, its front page, landing and about pages go
  // to sign-in; signed in, "/" is Today already and the website's pages go there. Its user agent carries "LifeFlowApp".
  const inAppTo = websiteInApp(pathname, req.headers.get("user-agent"), req.cookies.has("bf_session"));
  if (inAppTo) {
    const url = req.nextUrl.clone();
    url.pathname = inAppTo;
    url.search = "";
    return NextResponse.redirect(url);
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
  if (pathname.startsWith("/desktop/")) headers.set("x-lf-landing", "1");
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon.svg|icons/|.*\\.(?:svg|png|jpg|ico|webp|webmanifest)$).*)"],
};
