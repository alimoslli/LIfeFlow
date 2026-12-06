/**
 * What the iPhone app keeps in its own storage (ios NativeAccountPlugin.swift), not the web page's, which the system may clear: which account
 * it holds things for, whether notifications were turned off here, and removals the server hasn't confirmed yet. Nothing here outside the app.
 */
import { isNativeApp, nativePlugin } from "@/lib/native-app";

type Call = (opts?: Record<string, unknown>) => Promise<Record<string, unknown>>;
const plug = () => (isNativeApp() ? (nativePlugin("NativeAccount") as Record<string, Call> | undefined) : undefined);

export type NativeFlags = { pushOff: boolean; pending: { health: boolean }; owedToken: string | null };

export async function nativeFlags(): Promise<NativeFlags> {
  try {
    const r = await plug()?.flags();
    const p = (r?.pending ?? {}) as Record<string, unknown>;
    return { pushOff: r?.pushOff === true, pending: { health: p.health === true }, owedToken: typeof r?.owedToken === "string" ? r.owedToken : null };
  } catch {
    return { pushOff: false, pending: { health: false }, owedToken: null };
  }
}
export const setPushOff = async (off: boolean) =>
  void (await plug()
    ?.setPushOff({ off })
    .catch(() => undefined));
/** A removal at the server is owed (or done) for the account signed in now. */
export const setPending = async (what: "health", on: boolean) =>
  void (await plug()
    ?.setPending({ what, on })
    .catch(() => undefined));
/** This phone's notification token is owed a removal at the server (it belongs to no account); null once the server has confirmed. */
export const setOwedToken = async (token: string | null) =>
  void (await plug()
    ?.setOwedToken(token ? { token } : {})
    .catch(() => undefined));
/** Whether the account signed in now differs from the one the app holds things for. Unknown counts as changed (take the token off to be safe). */
export async function accountChanged(account: string | null): Promise<boolean> {
  try {
    const r = await plug()?.check(account ? { account } : {});
    return r?.changed !== false;
  } catch {
    return true;
  }
}
