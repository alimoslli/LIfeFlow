/**
 * The iPhone app is a shell that loads this site (capacitor.config.ts); Capacitor injects `window.Capacitor` into the page.
 * Nothing here is imported from the native packages, so the web build never depends on them.
 */
import { IOS_URL_SCHEME } from "@/lib/ios-app";

type Plugin = object;
type CapacitorGlobal = { isNativePlatform?: () => boolean; registerPlugin?: (name: string) => Plugin };
const cap = (): CapacitorGlobal | undefined => (typeof window === "undefined" ? undefined : (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor);

export const isNativeApp = () => !!cap()?.isNativePlatform?.();
const plugin = (name: string) => cap()?.registerPlugin?.(name) as unknown as Record<string, (...a: unknown[]) => Promise<unknown>> | undefined;

const VERIFIER_KEY = "lf-app-verifier";
const b64url = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** Opens Google's sign-in in the system browser sheet (Google refuses embedded web views); the sheet returns by `<scheme>://auth?code=`. */
export async function startGoogleInSheet(path: string) {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  localStorage.setItem(VERIFIER_KEY, verifier);
  const url = new URL(path, window.location.origin);
  url.searchParams.set("cc", challenge);
  await plugin("Browser")?.open?.({ url: url.toString() });
}

/** The code from `<scheme>://auth?code=...`, or null for any other address. */
export function codeFromAppUrl(href: string): string | null {
  try {
    const u = new URL(href);
    if (u.protocol !== `${IOS_URL_SCHEME}:` || u.hostname !== "auth") return null;
    const c = u.searchParams.get("code");
    return c && /^[A-Za-z0-9_-]{20,100}$/.test(c) ? c : null;
  } catch {
    return null;
  }
}

/** Trades the code for this web view's own session, then goes to Today. */
export async function finishSheetSignIn(code: string) {
  const verifier = localStorage.getItem(VERIFIER_KEY);
  localStorage.removeItem(VERIFIER_KEY);
  await plugin("Browser")?.close?.();
  if (!verifier) return window.location.replace("/login?error=google-expired");
  const r = await fetch("/api/auth/app/exchange", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, verifier }),
  });
  window.location.replace(r.ok ? "/" : "/login?error=google-expired");
}

/** Wires the app's return paths: the sign-in code, and universal links (the bank's return to /plaid-oauth) opening inside this web view. */
export function listenForAppUrls(): () => void {
  const app = plugin("App");
  if (!isNativeApp() || !app?.addListener) return () => {};
  const handle = (e: { url?: string }) => {
    const href = e?.url ?? "";
    const code = codeFromAppUrl(href);
    if (code) return void finishSheetSignIn(code);
    try {
      const u = new URL(href);
      if (u.protocol === "https:" && u.origin === window.location.origin) window.location.href = `${u.pathname}${u.search}`;
    } catch {}
  };
  const sub = app.addListener("appUrlOpen", handle) as Promise<{ remove?: () => void }>;
  return () => void sub.then((s) => s?.remove?.());
}
