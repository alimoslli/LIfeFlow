/** Least time between two reads of Today when the person comes back to it (a sync may have landed meanwhile). */
export const COME_BACK_MS = 60_000;

/**
 * Calls `refresh` when the page becomes visible or the window gets focus again, at most once per `COME_BACK_MS`; never on a
 * timer. Returns the cleanup. `nowMs` is injectable for tests.
 */
export function watchComingBack(refresh: () => void, nowMs: () => number = Date.now, target: Document = document, win: Window = window) {
  let last = nowMs();
  const check = () => {
    if (target.visibilityState === "hidden") return;
    const t = nowMs();
    if (t - last < COME_BACK_MS) return;
    last = t;
    refresh();
  };
  target.addEventListener("visibilitychange", check);
  win.addEventListener("focus", check);
  return () => {
    target.removeEventListener("visibilitychange", check);
    win.removeEventListener("focus", check);
  };
}
