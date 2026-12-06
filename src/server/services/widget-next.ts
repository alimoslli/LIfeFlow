import { addDaysStr, todayIn } from "@/lib/dates";
import { widgetWords } from "@/lib/widget-line";
import { laterText, nextUpText, nextUpValidUntil, pickNextUp } from "@/lib/next-up";
import type { UserScope } from "@/server/db/with-user";
import { getAgenda } from "./calendar";

/**
 * What the iPhone home-screen widget shows: the same next real thing in the next 24 hours as Today's note (lib/next-up.ts), as one
 * plain line, and when that line stops being true. Nothing else leaves: no bills or amounts, no places (a place can be a home address),
 * no ids or links, and no private titles (lib/widget-line.ts).
 */
export type WidgetNext = {
  /** "Next: Calculus at 10:00 AM", "Now: Target shift until 9:00 PM", "Nothing in the next 24 hours · Next: ..." */
  line: string;
  /** "next" | "now" | "later" | "none": the widget picks its label from this. */
  state: "next" | "now" | "later" | "none";
  /** When the line stops being true (ISO), or null when it doesn't (nothing coming). */
  validUntil: string | null;
  /** When this was worked out (ISO): the widget says "as of ..." when it is old. */
  asOf: string;
};

export const WIDGET_NONE = "Nothing coming up";

export async function widgetNext(scope: UserScope, tz: string, now: Date = new Date(), opts: { moneyLock?: boolean } = {}): Promise<WidgetNext> {
  const today = todayIn(tz, now);
  const agenda = await getAgenda(scope, tz, today, addDaysStr(today, 7), { now });
  // A home screen is seen by others (lib/widget-line.ts): a place is never said, a title only when it is plainly ordinary (nothing about
  // money or health) and the Money lock is off; otherwise the kind of thing and its time.
  const items = agenda.map((i) => ({ ...i, ...widgetWords(i, opts.moneyLock === true), location: null }));
  const asOf = now.toISOString();
  const n = pickNextUp(items, now, tz);
  if (n) return { line: nextUpText(n, tz, now), state: n.state, validUntil: nextUpValidUntil(n, tz).toISOString(), asOf };
  const later = laterText(items, now, tz);
  if (later) return { line: later.text, state: "later", validUntil: later.item.startsAt.toISOString(), asOf };
  return { line: WIDGET_NONE, state: "none", validUntil: null, asOf };
}
