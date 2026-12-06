/**
 * The home-screen widget (ios/App/SkylingsWidget). Inside the iPhone app the signed-in web view fetches GET /api/widget/next (the same
 * next-thing line Today's note says; no money, no place) and hands it to the local plugin `NativeWidget`, which keeps it in the App Group
 * and redraws the widget. The widget holds no session and makes no request, so it is only as fresh as the last time the app was open
 * (and it says "as of" when the line is old). Outside the app everything here does nothing.
 */
import { isNativeApp, nativePlugin } from "@/lib/native-app";

type Call = (opts?: Record<string, unknown>) => Promise<unknown>;
type Plugin = Record<string, Call>;
const plug = () => (isNativeApp() ? (nativePlugin("NativeWidget") as Plugin | undefined) : undefined);

const STATES = ["next", "now", "later", "none"];
export type WidgetLine = { line: string; state: string; validUntil: string | null; asOf: string };

/** The answer's four fields and nothing else, or null: the plugin never sees anything the endpoint didn't say. */
export function widgetLineFrom(x: unknown): WidgetLine | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (typeof o.line !== "string" || !o.line.trim() || o.line.length > 300) return null;
  if (typeof o.state !== "string" || !STATES.includes(o.state)) return null;
  if (typeof o.asOf !== "string" || Number.isNaN(Date.parse(o.asOf))) return null;
  if (o.validUntil !== null && (typeof o.validUntil !== "string" || Number.isNaN(Date.parse(o.validUntil)))) return null;
  return { line: o.line, state: o.state, validUntil: o.validUntil, asOf: o.asOf };
}

async function refresh(p: Plugin) {
  try {
    const res = await fetch("/api/widget/next", { cache: "no-store" });
    if (res.status === 401) return void (await p.clear());
    if (!res.ok) return; // keep what the widget has; it says "as of" itself
    const line = widgetLineFrom(await res.json().catch(() => null));
    if (line) await p.setNext({ ...line });
  } catch {}
}

/** On opening the app, coming back to it, and every 10 minutes while it is in front. */
export function syncWidgetWhenOpen(): () => void {
  const p = plug();
  if (!p) return () => {};
  void refresh(p);
  const timer = window.setInterval(() => document.visibilityState === "visible" && void refresh(p), 10 * 60_000);
  const onVisible = () => document.visibilityState === "visible" && void refresh(p);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** Before sign-out: the widget stops showing this person's day. */
export async function clearWidget() {
  try {
    await plug()?.clear();
  } catch {}
}
