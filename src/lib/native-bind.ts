/**
 * Starts the iPhone app's native services for the account that is really signed in. On every open the web view asks who it is signed in as
 * (/api/native/account: a short hash of the user id, or nobody) and tells the app; when that is not the account the app holds Apple Health,
 * the widget line and the notification choice for, the app forgets them (NativeAccountPlugin.swift) and nothing is started for a signed-out
 * phone. If the answer can't be had (offline, a server error) nothing is changed this time. Outside the app it does nothing.
 */
import { isNativeApp, nativePlugin } from "@/lib/native-app";
import { disconnectAppleHealth, syncAppleHealthWhenOpen } from "@/lib/native-health";
import { accountChanged } from "@/lib/native-flags";
import { forgetPostedToken, removeThisPhoneFromServer, retryOwedRemoval, syncNativePush } from "@/lib/native-push";
import { syncWidgetWhenOpen } from "@/lib/native-widget";

const ACCOUNT = /^[0-9a-f]{16,64}$/;

/** The signed-in account's hash, null when nobody is signed in, undefined when it can't be told. */
export async function currentAccount(): Promise<string | null | undefined> {
  try {
    const res = await fetch("/api/native/account", { cache: "no-store" });
    if (res.status === 401) return null;
    if (!res.ok) return undefined;
    const body = (await res.json().catch(() => null)) as { account?: unknown } | null;
    if (body?.account === null) return null;
    return typeof body?.account === "string" && ACCOUNT.test(body.account) ? body.account : undefined;
  } catch {
    return undefined;
  }
}

export function startNativeServices(onDone?: (started: boolean) => void): () => void {
  if (!isNativeApp()) {
    onDone?.(false);
    return () => {};
  }
  let dead = false;
  let stops: (() => void)[] = [];
  void (async () => {
    const account = await currentAccount();
    if (dead || account === undefined) return onDone?.(false);
    const plugin = nativePlugin("NativeAccount") as Record<string, (o?: Record<string, unknown>) => Promise<unknown>> | undefined;
    // A different account (or none) is signed in: this phone's notification token comes off the server first, before the app forgets anything,
    // because the earlier account's notices would otherwise reach the next person's lock screen. It needs no session; if the server doesn't
    // confirm, the token stays marked as owed in the phone's own storage and is retried on every open.
    if (await accountChanged(account)) await removeThisPhoneFromServer();
    else await retryOwedRemoval();
    try {
      await plugin?.bind(account ? { account } : {});
    } catch {
      return onDone?.(false); // can't tell the app: start nothing it might then send for the wrong account
    }
    if (dead || !account) return onDone?.(false);
    stops = [syncNativePush(), syncAppleHealthWhenOpen(), syncWidgetWhenOpen()];
    onDone?.(true);
  })();
  return () => {
    dead = true;
    stops.forEach((s) => s());
  };
}

let running: (() => void) | null = null;
let inFlight: (() => void) | null = null; // the stop handle of a start still waiting on its account check
let generation = 0;
let lastReturnCheck = 0;
const RETURN_QUIET_MS = 30_000;

/** Signed-out pages: moving between them never asks again (each check can wait on the phone for seconds). */
const SIGNED_OUT_PAGES = ["/login", "/signup", "/forgot-password", "/reset-password", "/welcome", "/waitlist", "/app-return"];
const onSignedOutPage = (path: string) => SIGNED_OUT_PAGES.some((p) => path === p || path.startsWith(`${p}/`));

/**
 * When the full account check runs, and starts the services for a signed-in account (only once):
 * - "load": once, when the page first loads, wherever it loads. Signed out this is the cleanup for a session that ended elsewhere
 *   (password change, sign out everywhere, suspension, a lock, deletion): the token comes off the server and the app forgets.
 * - "nav": every page change to a page that is not a signed-out page. Signing in lands on Today without a reload, so this starts them.
 * - "return": coming back to the app, at most once every 30 seconds.
 * Moving between signed-out pages (sign-in, sign-up, forgot password) never asks again.
 */
export function ensureNativeServices(path: string, why: "load" | "nav" | "return"): void {
  if (!isNativeApp() || running || inFlight) return;
  if (why === "nav" && onSignedOutPage(path)) return;
  if (why === "return") {
    if (Date.now() - lastReturnCheck < RETURN_QUIET_MS) return;
    lastReturnCheck = Date.now();
  }
  const mine = ++generation;
  const stop = startNativeServices((started) => {
    if (mine !== generation) return; // stopped meanwhile (a sign-out): never marked running
    inFlight = null;
    if (started) running = stop;
  });
  if (mine === generation && !running) inFlight = stop;
}

/**
 * On sign-out (a navigation, not a reload): stop everything started for that account, including a start still in flight, so the next
 * person's sign-in runs the full account check, tells the app who they are and starts afresh for them.
 */
export function stopNativeServices(): void {
  generation++;
  inFlight?.();
  running?.();
  inFlight = null;
  running = null;
  lastReturnCheck = 0;
}

/**
 * A password change or "sign out others" on this phone removed every phone's notification registration and revoked the app's Apple Health
 * key, this phone's too (registrations aren't tied to a session). The phone forgets its now-dead Health key (the Health card then offers
 * Connect again), and the services start afresh, so this phone sends its notification token again now, not at the next cold launch.
 */
export async function restartAfterPhonesReset(): Promise<void> {
  if (!isNativeApp()) return;
  await disconnectAppleHealth();
  forgetPostedToken();
  stopNativeServices();
  ensureNativeServices(window.location.pathname, "load");
}

/** For tests: forget that the services started. */
export const resetNativeServicesForTests = stopNativeServices;
