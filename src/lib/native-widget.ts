/**
 * The home-screen widget (ios/App/SkylingsWidget). Inside the iPhone app the signed-in web view fetches GET /api/widget/next (the same
 * next-thing line Today's note says; no money, no place) and hands it to the local plugin `NativeWidget`, which keeps it in the App Group
 * and redraws the widget. Outside the app everything here does nothing.
 *
 * Widget v2 (owner's yes, 2026-12-07): the app also makes the widget its own key (`lfw_...`, POST /api/native/widget-key, handed straight
 * to the plugin and never kept in the page: only the time it was made is), hands over the day (GET /api/widget/day) and the pictures of
 * the wheel and timeline the real engine draws (src/lib/widget-render.tsx), and starts a Live Activity for a class or shift. The widget
 * then fetches its own day with the key. Sign-out removes the key, the day, the pictures and any Live Activity.
 */
import { isNativeApp, nativePlugin } from "@/lib/native-app";
import { stopLiveActivities, syncLiveActivity } from "@/lib/native-live";
import { FRAMES_EVERY_MS } from "@/lib/widget-frames";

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

const KEY_AT = "lf-widget-key-at";
const FRAMES_AT = "lf-widget-frames-at";
const DEVICE = "lf-widget-device";
// a new key at most once an hour: a password change or "sign out others" ends every key (this phone's too), and the next open after the hour makes a new one
const KEY_EVERY_MS = 3_600_000;
const KEY_RE = /^lfw_[A-Za-z0-9_-]{43}$/;

/** After a to-do is ticked on Today: the widget's day and pictures are made again at once. */
export const WIDGET_CHANGED = "lf:widget-changed";

/** This install's own name for its key: made once, kept on the phone, never anything about the person. */
export function widgetDevice(): string {
  try {
    let d = localStorage.getItem(DEVICE);
    if (!d || !/^[A-Za-z0-9._:-]{1,64}$/.test(d)) {
      d = `ios-${crypto.randomUUID()}`;
      localStorage.setItem(DEVICE, d);
    }
    return d;
  } catch {
    return "ios-unknown";
  }
}

/** Makes (or renews) the widget's key and gives it to the plugin with the page's own address. It lasts until sign-out or a password change. */
async function ensureKey(p: Plugin): Promise<void> {
  const at = Number(localStorage.getItem(KEY_AT) ?? 0);
  if (Date.now() - at < KEY_EVERY_MS) return;
  const res = await fetch("/api/native/widget-key", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ device: widgetDevice() }),
  });
  if (!res.ok) return;
  const body = (await res.json().catch(() => null)) as { key?: unknown } | null;
  if (typeof body?.key !== "string" || !KEY_RE.test(body.key)) return;
  await p.setKey({ key: body.key, host: window.location.origin });
  localStorage.setItem(KEY_AT, String(Date.now()));
}

type Day = { asOf: string; tz: string; skyling: { key: string; name: string }; items: unknown[] };

async function refreshDay(p: Plugin, withFrames: boolean) {
  const res = await fetch("/api/widget/day", { cache: "no-store" });
  if (res.status === 401) return void (await p.clear());
  if (!res.ok) return;
  const text = await res.text();
  let day: Day;
  try {
    day = JSON.parse(text) as Day;
  } catch {
    return;
  }
  await p.setDay({ json: text });
  void syncLiveActivity(day as never);
  if (!withFrames) return;
  const last = Number(localStorage.getItem(FRAMES_AT) ?? 0);
  if (Date.now() - last < FRAMES_EVERY_MS) return;
  localStorage.setItem(FRAMES_AT, String(Date.now())); // set first: a failed drawing is not tried again in a loop
  const { renderWidgetSet } = await import("@/lib/widget-render");
  const set = await renderWidgetSet(day as never);
  if (!set) return;
  if (set.native.length) {
    // the web view would not hand a drawing back (WebKit taints a canvas that holds an SVG foreignObject): the phone takes the same pictures
    // of /widget-frame itself, and the manifest and the faces and icons (plain canvas, never tainted) follow
    const live = nativePlugin("NativeWidget") as Plugin | undefined;
    try {
      const r = (await live?.renderFrames({ origin: window.location.origin, frames: set.native })) as { ok?: boolean; rendered?: number } | undefined;
      // a frame that timed out is skipped by the phone and the manifest cannot name a file that is missing: only a complete set is swapped in,
      // otherwise the widget keeps the set it has (or its plain sky)
      if (!r || r.ok !== true || !r.rendered) return;
    } catch {
      return;
    }
  }
  await p.setFrames({ manifest: set.manifest, files: set.files });
}

/** The person took the widget off this phone in Settings: nothing is made for it until they turn it on again. */
const OFF = "lf-widget-off";
export const widgetIsOff = () => {
  try {
    return localStorage.getItem(OFF) === "1";
  } catch {
    return false;
  }
};

async function refreshAll(p: Plugin) {
  if (widgetIsOff()) return;
  try {
    await ensureKey(p);
    await refreshDay(p, true);
  } catch {}
  await refresh(p);
}

/** On opening the app, coming back to it, after a tick, and every 10 minutes while it is in front. */
export function syncWidgetWhenOpen(): () => void {
  const p = plug();
  if (!p) return () => {};
  void refreshAll(p);
  const timer = window.setInterval(() => document.visibilityState === "visible" && void refreshAll(p), 10 * 60_000);
  const onVisible = () => document.visibilityState === "visible" && void refreshAll(p);
  const onChanged = () => {
    localStorage.removeItem(FRAMES_AT);
    void refreshAll(p);
  };
  document.addEventListener("visibilitychange", onVisible);
  const canListen = typeof window.addEventListener === "function";
  if (canListen) window.addEventListener(WIDGET_CHANGED, onChanged);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    if (canListen) window.removeEventListener(WIDGET_CHANGED, onChanged);
  };
}

/** Before sign-out: the widget's key goes (on the server and on the phone), the widget stops showing this person's day, and any Live Activity ends. */
export async function clearWidget() {
  const p = plug();
  if (!p) return;
  try {
    await fetch("/api/native/widget-key", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ device: widgetDevice() }),
    });
  } catch {}
  try {
    localStorage.removeItem(KEY_AT);
    localStorage.removeItem(FRAMES_AT);
    await stopLiveActivities();
    await p.clear();
  } catch {}
}

/** Settings › Notifications "Widget on this phone": Remove takes its key off (it stops working and the widget shows "Open Skylings"); it stays off until turned on. */
export async function removeWidgetFromThisPhone() {
  try {
    localStorage.setItem(OFF, "1");
  } catch {}
  await clearWidget();
}

export async function turnWidgetOnForThisPhone() {
  try {
    localStorage.removeItem(OFF);
    localStorage.removeItem(KEY_AT);
    localStorage.removeItem(FRAMES_AT);
  } catch {}
  window.dispatchEvent(new Event(WIDGET_CHANGED));
}
