/**
 * The Live Activity for a class or a shift (owner's yes, 2026-12-07, picture 10). The iPhone app's plugin `NativeLive` shows it; this is
 * the page's side: it starts one when the app is open during a class or shift (or within 15 minutes of its start) and none is running,
 * ends it at its end with the star moment ("Shift done! Tap to catch your star"), and posts the tokens the server needs to start and
 * update one by push (/api/native/live-token). Only the day's plain titles are used (services/widget-day.ts): nothing private reaches the
 * Lock Screen. Outside the app everything here does nothing.
 */
import { isNativeApp, nativePlugin } from "@/lib/native-app";

type Call = (opts?: Record<string, unknown>) => Promise<unknown>;
type Live = Record<string, Call> & { addListener?: (event: string, fn: (e: Record<string, unknown>) => void) => Promise<unknown> };
const plug = () => (isNativeApp() ? (nativePlugin("NativeLive") as unknown as Live | undefined) : undefined);

export const START_EARLY_MS = 15 * 60_000;

type DayItem = { id: string; kind: string; title: string; startsAt: string; endsAt: string | null; done: boolean };
type LiveDay = { skyling: { key: string }; items: DayItem[]; then: string | null };

/** The class or shift to show right now: on now, or starting within 15 minutes; never one that is done or has no end. */
export function liveCandidate(items: DayItem[], now: number): DayItem | null {
  return (
    items
      .filter((i) => (i.kind === "class" || i.kind === "shift") && !i.done && i.endsAt)
      .filter((i) => {
        const s = Date.parse(i.startsAt);
        const e = Date.parse(i.endsAt!);
        return e > s && now >= s - START_EARLY_MS && now < e;
      })
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0] ?? null
  );
}

/** "Shift done! Tap to catch your star": the end moment's words. */
export const endMoment = (kind: string) => `${kind === "shift" ? "Shift" : "Class"} done! Tap to catch your star`;

const DEVICE_KEY = "lf-widget-device";
const device = () => {
  try {
    return localStorage.getItem(DEVICE_KEY) || "ios-unknown";
  } catch {
    return "ios-unknown";
  }
};
const post = (body: Record<string, unknown>) =>
  fetch("/api/native/live-token", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => undefined);

let listening = false;
let handles: { remove?: () => unknown }[] = [];
async function listen(p: Live) {
  if (listening || !p.addListener) return;
  listening = true;
  try {
    handles.push(
      (await p.addListener("pushToStartToken", (e) => {
        if (typeof e.token === "string") void post({ device: device(), pushToStartToken: e.token });
      })) as { remove?: () => unknown },
    );
    handles.push(
      (await p.addListener("updateToken", (e) => {
        if (typeof e.token === "string" && typeof e.activityId === "string") void post({ device: device(), activityId: e.activityId, updateToken: e.token });
      })) as { remove?: () => unknown },
    );
  } catch {
    listening = false;
  }
}

let current: { activityId: string; id: string; kind: string; title: string; startsAt: string; endsAt: string; skylingKey: string } | null = null;
let endTimer = 0;

async function endCurrent(p: Live) {
  const c = current;
  if (!c) return;
  current = null;
  window.clearTimeout(endTimer);
  try {
    await p.end({ activityId: c.activityId, ended: true, startsAt: c.startsAt, endsAt: c.endsAt, skylingKey: c.skylingKey, then: endMoment(c.kind) });
  } catch {}
}

/** Called each time the day is fetched: starts, keeps and ends the one Live Activity. */
export async function syncLiveActivity(day: LiveDay): Promise<void> {
  const p = plug();
  if (!p) return;
  try {
    await listen(p);
    if (current && Date.parse(current.endsAt) <= Date.now()) await endCurrent(p);
    const want = liveCandidate(day.items, Date.now());
    if (!want) return;
    const status = (await p.status()) as { enabled?: boolean; running?: number; activityId?: string };
    if (!status?.enabled) return;
    const start = {
      kind: want.kind,
      title: want.title,
      startsAt: want.startsAt,
      endsAt: want.endsAt!,
      then: day.then ?? undefined,
      skylingKey: day.skyling.key,
    };
    if (status.running) {
      // one is already up (this page may have started it, or a push did): keep its words true
      if (current?.id === want.id) await p.update({ activityId: current.activityId, ...start });
      return;
    }
    const r = (await p.start(start)) as { activityId?: string };
    if (!r?.activityId) return;
    current = {
      activityId: r.activityId,
      id: want.id,
      kind: want.kind,
      title: want.title,
      startsAt: want.startsAt,
      endsAt: want.endsAt!,
      skylingKey: day.skyling.key,
    };
    window.clearTimeout(endTimer);
    endTimer = window.setTimeout(() => void endCurrent(p), Math.max(1000, Date.parse(want.endsAt!) - Date.now() + 500));
  } catch {}
}

/** Sign-out: every Live Activity ends at once, with no words left on the Lock Screen. */
export async function stopLiveActivities(): Promise<void> {
  // the token listeners belong to the signed-in account: they come off here, and the next account's sign-in registers its own
  for (const h of handles)
    try {
      await h.remove?.();
    } catch {}
  handles = [];
  listening = false;
  const p = plug();
  current = null;
  window.clearTimeout(endTimer);
  try {
    await p?.end({});
  } catch {}
}
