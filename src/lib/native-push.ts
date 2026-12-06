/**
 * Push notifications inside the iPhone app (docs/native-app-plan.md "Native push, server side"). The web view asks the local
 * Capacitor plugin `NativePush` (ios/App/App/NativePushPlugin.swift); the plugin asks iOS for permission and for the APNs token, and
 * the web view hands that token to the server over the signed-in session (POST /api/push/native). Inside the app the browser's own
 * web push is never used. Nothing here throws; outside the app every function does nothing.
 */
import { isNativeApp, nativePlugin } from "@/lib/native-app";

type Call = (opts?: Record<string, unknown>) => Promise<Record<string, unknown>>;
type Plugin = Record<string, Call> & { addListener?: (name: string, fn: (e: Record<string, unknown>) => void) => Promise<{ remove?: () => void }> };

let posted = "";
const OFF_KEY = "lf-native-push-off";
const DEVICE_TOKEN = /^[0-9a-f]{64,200}$/;

const plug = () => (isNativeApp() ? (nativePlugin("NativePush") as Plugin | undefined) : undefined);

/** True inside the iPhone app when this build has the push plugin. */
export const nativePushAvailable = () => !!plug();

/**
 * A path from a notification that may open inside the app: one address on our own site, written as a path. Anything else
 * (another site, a scheme, "//host", a backslash, control characters) is refused, so a push can never send the app elsewhere.
 */
export function safePushPath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 500) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(raw)) return null;
  return raw;
}

export type NativePushState = "on" | "off" | "denied";

const post = (token: string, environment: string) =>
  fetch("/api/push/native", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token, platform: "ios", environment }),
  });

/** Where this phone stands: allowed and registered ("on"), blocked in the phone's Settings ("denied"), or not asked or turned off here ("off"). */
export async function nativePushState(): Promise<NativePushState> {
  try {
    const p = plug();
    if (!p) return "off";
    const s = await p.status();
    if (s.permission === "denied") return "denied";
    if (s.permission === "granted" && !localStorage.getItem(OFF_KEY)) return "on";
    return "off";
  } catch {
    return "off";
  }
}

/** Waits for the phone to give its token, or null after a few seconds. */
async function tokenWithin(p: Plugin, ms: number): Promise<{ token: string; environment: string } | null> {
  const read = async () => {
    const s = await p.status();
    return typeof s.token === "string" && DEVICE_TOKEN.test(s.token)
      ? { token: s.token, environment: s.environment === "production" ? "production" : "sandbox" }
      : null;
  };
  const end = Date.now() + ms;
  for (;;) {
    const t = await read();
    if (t || Date.now() > end) return t;
    await new Promise((r) => setTimeout(r, 400));
  }
}

/** The calm ask's "Turn on": the phone's own question, then the token goes to the server. */
export async function turnOnNativePush(): Promise<{ ok: true } | { ok: false; state?: "denied" | "off"; error?: string }> {
  try {
    const p = plug();
    if (!p) return { ok: false, error: "Notifications aren't available on this device." };
    const r = await p.requestPermission();
    if (r.permission !== "granted") return { ok: false, state: r.permission === "denied" ? "denied" : "off" };
    localStorage.removeItem(OFF_KEY);
    await p.register();
    const t = await tokenWithin(p, 8000);
    if (!t) return { ok: false, error: "Couldn't turn notifications on. Try again in a moment." };
    const res = await post(t.token, t.environment);
    if (!res.ok) return { ok: false, error: "Couldn't turn notifications on." };
    return { ok: true };
  } catch {
    return { ok: false, error: "Couldn't turn notifications on." };
  }
}

async function removeToken(p: Plugin) {
  const s = await p.status();
  if (typeof s.token === "string" && DEVICE_TOKEN.test(s.token))
    await fetch("/api/push/native", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: s.token, platform: "ios" }),
    }).catch(() => undefined);
}

/** "Turn off here": this phone stops getting this account's notifications, and is not signed up again on the next launch. */
export async function turnOffNativePush() {
  try {
    const p = plug();
    if (!p) return;
    localStorage.setItem(OFF_KEY, "1");
    posted = "";
    await removeToken(p);
  } catch {}
}

/** Before the session ends on sign-out: this phone leaves this account (the next account asks for itself). */
export async function removeNativePush() {
  await turnOffNativePush();
}

/**
 * On every launch of the app: if notifications are allowed (and not turned off here), register again, because the phone's token can
 * change; each token the phone reports goes to the server. Asks for nothing; the permission question is only ever the calm ask's.
 */
export function syncNativePush(): () => void {
  const p = plug();
  if (!p?.addListener) return () => {};
  const send = async (e: Record<string, unknown>) => {
    const token = e.token;
    if (typeof token !== "string" || !DEVICE_TOKEN.test(token) || localStorage.getItem(OFF_KEY) || posted === token) return;
    const res = await post(token, e.environment === "production" ? "production" : "sandbox").catch(() => null);
    if (res?.ok) posted = token;
  };
  const sub = p.addListener("token", (e) => void send(e));
  void (async () => {
    try {
      const s = await p.status();
      if (s.permission === "granted" && !localStorage.getItem(OFF_KEY)) await p.register();
    } catch {}
  })();
  return () => void sub.then((s) => s?.remove?.());
}

/** A tap on a notification opens its path inside the app, also when the tap launched the app. */
export function listenForPushOpens(open: (path: string) => void): () => void {
  const p = plug();
  if (!p?.addListener) return () => {};
  const take = async () => {
    try {
      const r = await p.takeOpenedPath();
      const path = safePushPath(r.path);
      if (path) open(path);
    } catch {}
  };
  const sub = p.addListener("open", () => void take());
  void take();
  return () => void sub.then((s) => s?.remove?.());
}
