/**
 * Today's note is about one thing on the day (a class, a shift, a delivery); a tap opens that thing's own card on the
 * line, not another page (test students, 2026-11-16: "Next: BIO 105 …" opened the Calendar's month grid). The note
 * carries `/?stop=<id>`; on Today it's a window event the day clock listens to, anywhere else a link that opens Today.
 */
export const SHOW_STOP = "lf:show-stop";
/** The same, but only turns the line to the stop and marks it (no card): the first-run proof, whose note must stay in view. */
export const LOOK_STOP = "lf:look-stop";

/**
 * A stop's id in the widget's links: the agenda key with anything but letters, digits, ":", "_" and "-" turned into "_" (an agenda key
 * carries a date like 2026-12-07T16:00:00.000Z). The iPhone app opens only stop ids of that shape (`^[A-Za-z0-9:_-]{1,120}$`), and the day
 * clock finds the stop by either form (`canonicalStop`).
 */
export const safeStopId = (key: string) => key.replace(/[^A-Za-z0-9:_-]/g, "_").slice(0, 120);

export const stopHref = (id: string) => `/?stop=${encodeURIComponent(id)}`;

/** The stop a note's link names, or null for any other link. */
export function stopOf(href: string | undefined | null): string | null {
  if (!href?.startsWith("/?stop=")) return null;
  return decodeURIComponent(href.slice("/?stop=".length));
}

/** Shows the stop on Today when the day clock is on the page; returns false when it isn't (then follow the link). */
export function showStop(href: string | undefined | null): boolean {
  const id = stopOf(href);
  if (!id || typeof window === "undefined" || !document.querySelector('[data-testid="day-clock"]')) return false;
  window.dispatchEvent(new CustomEvent(SHOW_STOP, { detail: id }));
  return true;
}

/** Turns Today's line to the stop and marks it, without opening its card; false when the day clock isn't on the page. */
export function lookAtStop(href: string | undefined | null): boolean {
  const id = stopOf(href);
  if (!id || typeof window === "undefined" || !document.querySelector('[data-testid="day-clock"]')) return false;
  window.dispatchEvent(new CustomEvent(LOOK_STOP, { detail: id }));
  return true;
}
