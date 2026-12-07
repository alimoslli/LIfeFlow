/**
 * The iPhone app is a shell that loads this site (capacitor.config.ts); Capacitor injects `window.Capacitor` into the page.
 * Nothing here is imported from the native packages, so the web build never depends on them.
 */
import { IOS_ASSOCIATED_HOSTS, IOS_RETURN_PATH } from "@/lib/ios-app";

type CapacitorGlobal = {
  isNativePlatform?: () => boolean;
  isPluginAvailable?: (name: string) => boolean;
  registerPlugin?: (name: string) => object;
  /** What the app itself injects into every page (native-bridge.js): no registerPlugin, which lives in @capacitor/core. */
  nativePromise?: (plugin: string, method: string, options?: Record<string, unknown>) => Promise<unknown>;
  addListener?: (plugin: string, event: string, fn: (e: Record<string, unknown>) => void) => { remove?: () => void };
  PluginHeaders?: { name?: string }[];
};
const cap = (): CapacitorGlobal | undefined => (typeof window === "undefined" ? undefined : (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor);

export const isNativeApp = () => !!cap()?.isNativePlatform?.();
type NativePlugin = Record<string, (...a: unknown[]) => Promise<unknown>>;
/** Keys that JavaScript itself, JSON and React read on any object; answering them would send a call to the phone. */
const NOT_METHODS = new Set(["then", "toJSON", "constructor", "$$typeof", "valueOf", "toString"]);

/**
 * A native plugin's methods. The site loads inside the app from the web, so it has only the bridge the app injects, not
 * @capacitor/core: plugins are found in `PluginHeaders` (which the app fills for every registered plugin) and called with
 * `nativePromise`. registerPlugin is still used when present (a page that bundles core, and the tests' stand-in).
 */
export const nativePlugin = (name: string): NativePlugin | undefined => {
  const c = cap();
  if (!c) return undefined;
  if (c.registerPlugin && c.isPluginAvailable?.(name)) return c.registerPlugin(name) as NativePlugin;
  const call = c.nativePromise;
  if (!call || !c.PluginHeaders?.some((h) => h?.name === name)) return undefined;
  const listen = c.addListener;
  return new Proxy({} as NativePlugin, {
    get: (_t, method) => {
      if (typeof method !== "string" || NOT_METHODS.has(method)) return undefined; // never a thenable, JSON or React element: those must not call native
      if (method === "addListener")
        return listen ? async (event: unknown, fn: unknown) => listen(name, String(event), fn as (e: Record<string, unknown>) => void) : undefined;
      return (options?: unknown) => call(name, method, (options ?? {}) as Record<string, unknown>);
    },
  });
};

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
    else window.location.replace(`/login?error=${reasonFromReturnUrl(r?.url ?? "")}`);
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

/** Why the sheet ended without a code (the server's /app-return?error=...), as the sign-in page's message key; anything else is a plain failure. */
export function reasonFromReturnUrl(href: string): "google-two-step" | "google-link" | "google-failed" {
  try {
    const u = new URL(href);
    if (u.protocol !== "https:" || !knownHost(u.hostname) || u.pathname !== IOS_RETURN_PATH) return "google-failed";
    const e = u.searchParams.get("error");
    return e === "two-step" ? "google-two-step" : e === "link" ? "google-link" : "google-failed";
  } catch {
    return "google-failed";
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
