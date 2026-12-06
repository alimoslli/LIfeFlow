/**
 * What the iPhone app keeps in its own storage (ios NativeAccountPlugin.swift), not the web page's, which the system may clear: which account
 * it holds things for, whether notifications were turned off here, and removals the server hasn't confirmed yet. Nothing here outside the app.
 */
import { isNativeApp, nativePlugin } from "@/lib/native-app";

type Call = (opts?: Record<string, unknown>) => Promise<Record<string, unknown>>;
const plug = () => (isNativeApp() ? (nativePlugin("NativeAccount") as Record<string, Call> | undefined) : undefined);

export type NativeFlags = { pushOff: boolean; pending: { push: boolean; health: boolean } };

export async function nativeFlags(): Promise<NativeFlags> {
  try {
    const r = await plug()?.flags();
    const p = (r?.pending ?? {}) as Record<string, unknown>;
    return { pushOff: r?.pushOff === true, pending: { push: p.push === true, health: p.health === true } };
  } catch {
    return { pushOff: false, pending: { push: false, health: false } };
  }
}
export const setPushOff = async (off: boolean) =>
  void (await plug()
    ?.setPushOff({ off })
    .catch(() => undefined));
/** A removal at the server is owed (or done) for the account signed in now. */
export const setPending = async (what: "push" | "health", on: boolean) =>
  void (await plug()
    ?.setPending({ what, on })
    .catch(() => undefined));
