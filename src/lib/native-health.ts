/**
 * Apple Health inside the iPhone app (read only). The local plugin `NativeHealth` (ios/App/App/NativeHealthPlugin.swift) reads the
 * eight daily totals the server's ingest accepts and posts them to /api/apple-health/ingest with the person's own key.
 *
 * The key handoff: after the person taps Connect, the signed-in web view asks POST /api/apple-health/app-key for a new key (the
 * answer is in the response body, `cache-control: no-store`), then passes it straight to the plugin in `connect({ key })`, which
 * is a native message over the Capacitor bridge, not a URL. This file never stores it (no browser storage, cookie, console or error
 * text), and the plugin keeps it only in the Keychain and never gives it back. Outside the app everything here does nothing.
 */
import { isNativeApp, nativePlugin } from "@/lib/native-app";
import { nativeFlags, setPending } from "@/lib/native-flags";

type Call = (opts?: Record<string, unknown>) => Promise<Record<string, unknown>>;
type Plugin = Record<string, Call>;
const plug = () => (isNativeApp() ? (nativePlugin("NativeHealth") as Plugin | undefined) : undefined);

export type AppleHealthState = { available: boolean; connected: boolean };

/** Whether this phone can read Apple Health and whether the app is already sending it. `available: false` outside the app. */
export async function appleHealthState(): Promise<AppleHealthState> {
  try {
    const p = plug();
    if (!p) return { available: false, connected: false };
    const s = await p.status();
    return { available: s.available === true, connected: s.connected === true };
  } catch {
    return { available: false, connected: false };
  }
}

/** The key the server makes is the only thing that is ever passed on; anything else is refused before the plugin sees it. */
export const looksLikeHealthKey = (k: unknown): k is string => typeof k === "string" && /^lfh_[A-Za-z0-9_-]{32}$/.test(k);

export async function connectAppleHealth(): Promise<{ ok: true; days: number } | { ok: false; error: string }> {
  const fail = { ok: false as const, error: "Couldn't connect Apple Health. Try again in a moment." };
  try {
    const p = plug();
    if (!p) return { ok: false, error: "Apple Health is only in the iPhone app." };
    // the key first: if the server says no (a sentence it wrote), the person hasn't been asked Health's question for nothing
    const res = await fetch("/api/apple-health/app-key", { method: "POST" });
    if (!res.ok) {
      const said = res.status === 409 ? ((await res.json().catch(() => null)) as { error?: unknown } | null)?.error : null;
      return typeof said === "string" && said.length < 200 ? { ok: false, error: said } : fail;
    }
    const body = (await res.json().catch(() => null)) as { key?: unknown } | null;
    if (!looksLikeHealthKey(body?.key)) return fail;
    try {
      await p.requestAccess(); // the system's own question, listing what is read
    } catch {
      await fetch("/api/apple-health/app-key", { method: "DELETE" }).catch(() => undefined); // the key made for nothing
      return { ok: false, error: "Couldn't ask Apple Health. Try again in a moment." };
    }
    const r = await p.connect({ key: body.key, origin: window.location.origin });
    return { ok: true, days: typeof r.sent === "number" ? r.sent : 0 };
  } catch {
    return { ok: false, error: "Couldn't connect Apple Health." };
  }
}

/**
 * Stops sending, forgets the key on the phone and revokes it on the server. If the server doesn't confirm (offline, rate limited) the
 * removal stays owed in the phone's own storage and is tried again on the next open. Safe to call when not connected.
 */
export async function disconnectAppleHealth() {
  try {
    const p = plug();
    if (!p) return;
    await p.disconnect();
    await setPending("health", true);
    await revokeOwedHealthKey();
  } catch {}
}

/** The server's side of a disconnect, until it says it is done. */
export async function revokeOwedHealthKey() {
  const res = await fetch("/api/apple-health/app-key", { method: "DELETE" }).catch(() => null);
  if (res?.ok) await setPending("health", false);
}

/** On opening the app and coming back to it: sends what is new (the plugin waits 10 minutes between sends and does nothing when not connected). */
export function syncAppleHealthWhenOpen(): () => void {
  const p = plug();
  if (!p) return () => {};
  const run = () => void p.sync({ origin: window.location.origin }).catch(() => undefined); // the origin keeps the stored address current
  void nativeFlags().then((f) => (f.pending.health ? revokeOwedHealthKey() : undefined));
  run();
  const onVisible = () => document.visibilityState === "visible" && run();
  document.addEventListener("visibilitychange", onVisible);
  return () => document.removeEventListener("visibilitychange", onVisible);
}
