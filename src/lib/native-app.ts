/**
 * The iPhone app is a shell that loads this site (capacitor.config.ts); Capacitor injects `window.Capacitor` into the page.
 * Nothing here is imported from the native packages, so the web build never depends on them.
 */
import { IOS_ASSOCIATED_HOSTS, IOS_RETURN_PATH } from "@/lib/ios-app";

type CapacitorGlobal = { isNativePlatform?: () => boolean; isPluginAvailable?: (name: string) => boolean; registerPlugin?: (name: string) => object };
const cap = (): CapacitorGlobal | undefined => (typeof window === "undefined" ? undefined : (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor);

export const isNativeApp = () => !!cap()?.isNativePlatform?.();
export const nativePlugin = (name: string) =>
  cap()?.isPluginAvailable?.(name) ? (cap()?.registerPlugin?.(name) as Record<string, (...a: unknown[]) => Promise<unknown>>) : undefined;

const VERIFIER_KEY = "lf-app-verifier";
const b64url = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const knownHost = (h: string) => (IOS_ASSOCIATED_HOSTS as readonly string[]).includes(h);

/**
 * Google's sign-in in a system browser sheet (ASWebAuthenticationSession, Google refuses embedded web views). The sheet ends at
 * https://<this site>/app-return?code=..., which only this app's session receives; nothing travels over a custom URL scheme.
 */
export async function startGoogleInSheet(path: string) {
  const auth = nativePlugin("NativeAuth");
  if (!auth || !knownHost(window.location.hostname)) return void (window.location.href = "/login?error=google-failed");
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const url = new URL(path, window.location.origin);
  url.searchParams.set("cc", challenge);
  localStorage.setItem(VERIFIER_KEY, verifier);
  try {
    const r = (await auth.start({ url: url.toString(), host: window.location.hostname, path: IOS_RETURN_PATH })) as { url?: string };
    const code = codeFromReturnUrl(r?.url ?? "");
    if (code) await finishSheetSignIn(code);
    else window.location.replace("/login?error=google-failed");
  } catch {
    localStorage.removeItem(VERIFIER_KEY); // closed by the person
  }
}

/** The code from `https://<our site>/app-return?code=...`, or null for any other address (a custom scheme, another host or path). */
export function codeFromReturnUrl(href: string): string | null {
  try {
    const u = new URL(href);
    if (u.protocol !== "https:" || !knownHost(u.hostname) || u.pathname !== IOS_RETURN_PATH) return null;
    const c = u.searchParams.get("code");
    return c && /^[A-Za-z0-9_-]{20,100}$/.test(c) ? c : null;
  } catch {
    return null;
  }
}

/** Trades the code for this web view's own session, then goes to Today. Without the verifier this app made, a code is useless. */
export async function finishSheetSignIn(code: string) {
  const verifier = localStorage.getItem(VERIFIER_KEY);
  localStorage.removeItem(VERIFIER_KEY);
  if (!verifier) return window.location.replace("/login?error=google-expired");
  const r = await fetch("/api/auth/app/exchange", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, verifier }),
  });
  window.location.replace(r.ok ? "/" : "/login?error=google-expired");
}

/** Universal links (the bank's return to /plaid-oauth) open inside this web view. */
export function listenForAppUrls(): () => void {
  const app = nativePlugin("App");
  if (!isNativeApp() || !app?.addListener) return () => {};
  const handle = (e: { url?: string }) => {
    try {
      const u = new URL(e?.url ?? "");
      if (u.protocol === "https:" && knownHost(u.hostname) && u.pathname !== IOS_RETURN_PATH) window.location.href = `${u.pathname}${u.search}`;
    } catch {}
  };
  const sub = app.addListener("appUrlOpen", handle) as Promise<{ remove?: () => void }>;
  return () => void sub.then((s) => s?.remove?.());
}
