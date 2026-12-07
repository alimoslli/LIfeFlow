/**
 * Headquarters on its own address (owner's yes, 2026-12-01): a host of its own, `hq.<domain>`. Pure rules, shared by the proxy and the
 * pages. `HQ_HOST` unset means nothing here applies and the app works exactly as before.
 */

/** The configured HQ host (lower case), or null when HQ has no address of its own. */
export function hqHostFrom(env: Record<string, string | undefined> = process.env): string | null {
  const h = env.HQ_HOST?.trim().toLowerCase();
  if (!h || !/^[a-z0-9.-]+(:\d+)?$/.test(h)) return null;
  // The main site's own host can never be HQ's (that would hide the whole app behind HQ's sign-in).
  let main = "";
  try {
    main = env.APP_URL ? new URL(env.APP_URL).host.toLowerCase() : "";
  } catch {}
  return h === main ? null : h;
}

/** The request's host header, lower case. */
export const cleanHost = (host: string | null | undefined) =>
  (host ?? "")
    .split(",")[0] // a proxy chain may send "a, b": the first is the client-facing one
    .trim()
    .toLowerCase()
    .replace(/:(80|443)$/, "")
    .replace(/\.$/, ""); // "app.example.com." is the same host

/** `https://hq.example.com` (plain http for localhost, which is only ever local testing). */
export function hqOrigin(hqHost: string): string {
  return `${/^(localhost|127\.0\.0\.1)(:|$)/.test(hqHost) ? "http" : "https"}://${hqHost}`;
}

export type HostDecision =
  { kind: "pass" } | { kind: "rewrite"; path: string } | { kind: "redirect"; path: string } | { kind: "redirect-external"; url: string } | { kind: "notfound" };

export const HQ_SIGN_IN = "/hq-sign-in";

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/**
 * What to do with a request given its host, or null to let the normal rules run (no HQ host set, or the main host).
 * On the HQ host only HQ's own paths exist; everything else is a plain 404. Signed out means the session cookie is missing
 * (the pages check it for real and send a stale one to the sign-in page too).
 */
export function hostRule(opts: {
  hqHost: string | null;
  host: string | null | undefined;
  pathname: string;
  search?: string;
  signedIn: boolean;
}): HostDecision | null {
  const { hqHost, pathname, signedIn } = opts;
  if (!hqHost) return null;
  if (cleanHost(opts.host) !== hqHost) {
    // The main address hands HQ over to its own (the agents' /api/hq/* and /admin stay where they are).
    if (under(pathname, "/hq")) return { kind: "redirect-external", url: `${hqOrigin(hqHost)}${pathname}${opts.search ?? ""}` };
    return null;
  }
  if (pathname === "/") return signedIn ? { kind: "rewrite", path: "/hq" } : { kind: "redirect", path: HQ_SIGN_IN };
  // /admin* moved here with the domain split (owner, 2026-12-07); each admin page and action still calls requireAdmin() itself.
  if (under(pathname, "/hq") || under(pathname, "/admin")) return signedIn ? { kind: "pass" } : { kind: "redirect", path: HQ_SIGN_IN };
  if (under(pathname, HQ_SIGN_IN) || under(pathname, "/api/hq-auth") || under(pathname, "/api/hq") || under(pathname, "/_next") || pathname === "/api/errors")
    return { kind: "pass" };
  return { kind: "notfound" };
}
