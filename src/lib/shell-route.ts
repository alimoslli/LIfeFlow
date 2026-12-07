/**
 * The iPhone app opens the app, never the website (owner, 2026-12-06, after build 1 landed on the public front page:
 * "very, very bad"; also an App Review 4.2 risk). The native shell adds `LifeFlowApp` to its user agent
 * (capacitor.config.ts `appendUserAgent`). Inside it: `/` signed out goes to sign-in (signed in it is already Today), the
 * marketing pages (`/landing`, `/about`) go to Today or sign-in, and the owner's internal tools (`/admin`, `/hq`) answer
 * not found. A browser on the web sees no change.
 *
 * A user agent is NOT a security boundary: anyone can send any user agent. This only keeps the customer app clean;
 * `requireAdmin()` on every admin and HQ page and action stays the real lock.
 */
export const SHELL_UA = "LifeFlowApp";

export const isShellAgent = (userAgent: string | null | undefined): boolean => !!userAgent && userAgent.includes(SHELL_UA);

/** Client side: is this page running inside the iPhone app? (the same user-agent check as the server's) */
export const inShellApp = (): boolean => typeof navigator !== "undefined" && isShellAgent(navigator.userAgent);

const MARKETING = ["/landing", "/about"];
const INTERNAL = ["/admin", "/hq", "/hq-handoff", "/hq-sign-in"];
const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

export type ShellRoute = { kind: "redirect"; path: string } | { kind: "notfound" } | null;

/** What the shell does with a path; null means as on the web. */
export function shellRoute(pathname: string, signedIn: boolean): ShellRoute {
  if (INTERNAL.some((b) => under(pathname, b))) return { kind: "notfound" };
  if (MARKETING.some((b) => under(pathname, b))) return { kind: "redirect", path: signedIn ? "/" : "/login" };
  if (pathname === "/" && !signedIn) return { kind: "redirect", path: "/login" };
  return null;
}
