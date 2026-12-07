/**
 * Starts the iPhone app's native services for the account that is really signed in. On every open the web view asks who it is signed in as
 * (/api/native/account: a short hash of the user id, or nobody) and tells the app; when that is not the account the app holds Apple Health,
 * the widget line and the notification choice for, the app forgets them (NativeAccountPlugin.swift) and nothing is started for a signed-out
 * phone. If the answer can't be had (offline, a server error) nothing is changed this time. Outside the app it does nothing.
 */
import { isNativeApp, nativePlugin } from "@/lib/native-app";
import { syncAppleHealthWhenOpen } from "@/lib/native-health";
import { accountChanged } from "@/lib/native-flags";
import { removeThisPhoneFromServer, retryOwedRemoval, syncNativePush } from "@/lib/native-push";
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
let starting = false;

/** Signed-out pages: nobody to start anything for, so no account check runs there (each check can wait on the phone for seconds). */
const SIGNED_OUT_PAGES = ["/login", "/signup", "/forgot-password", "/reset-password", "/welcome", "/waitlist", "/app-return"];
const onSignedOutPage = (path: string) => SIGNED_OUT_PAGES.some((p) => path === p || path.startsWith(`${p}/`));

/**
 * Starts the services once the page is really signed in, and only once. Called on every page change and every return to the app:
 * signing in lands on Today without reloading the page, so starting only when the page first loaded (signed out) left the widget,
 * the notification token and Apple Health's sync off until the app was closed and opened again (owner's device run, 2026-12-07).
 * Never on the sign-in, sign-up and waitlist pages, where nobody is signed in.
 */
export function ensureNativeServices(path?: string): void {
  if (!isNativeApp() || running || starting) return;
  if (onSignedOutPage(path ?? window.location?.pathname ?? "")) return;
  starting = true;
  const stop = startNativeServices((started) => {
    starting = false;
    if (started) running = stop;
  });
}

/**
 * On sign-out (a navigation, not a reload): stop everything started for that account, so the next person's sign-in runs the full
 * account check, tells the app who they are and starts afresh for them, instead of finding the last account's services still running.
 */
export function stopNativeServices(): void {
  running?.();
  running = null;
  starting = false;
}

/** For tests: forget that the services started. */
export const resetNativeServicesForTests = stopNativeServices;
