import { hqHostFrom, hqOrigin } from "./hq-host";

/**
 * The site's Content-Security-Policy. `form-action` is the site itself, plus Headquarters' own address when HQ_HOST is set:
 * the owner's hand-off posts a form from the app host to the HQ host (and the browser checks the redirect that follows too).
 * Relative imports only: next.config.ts reads this file.
 */
export function contentSecurityPolicy(env: Record<string, string | undefined> = process.env): string {
  const hq = hqHostFrom(env);
  const formAction = hq ? `'self' ${hqOrigin(hq)}` : "'self'";
  return `frame-ancestors 'none'; base-uri 'self'; form-action ${formAction}; object-src 'none'`;
}
