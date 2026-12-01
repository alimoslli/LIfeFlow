import type { UserPreferences } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { listInsights } from "./insights";

/**
 * One real thing done before setup ends (first-run spec B5, owner's yes 2026-12-01). If the sky already holds a real idea with
 * a fix (booking an hour before a due date, using a free gap), setup offers it once: one tap does it through the same path as
 * every cloud (`doCloudAction`: it is filed as a message and run as "Do it", so Undo is the usual one). Only what the sky's own
 * ranked list says (our code, from their saved records); never made up, never money, and with nothing real there is no offer.
 */
export type FirstIdea = { ref: string; headline: string; why: string; label: string };

export async function firstIdea(scope: UserScope, tz: string, prefs: UserPreferences | undefined, now = new Date()): Promise<FirstIdea | null> {
  const found = (await listInsights(scope, tz, prefs, now)).find((i) => !i.money && i.action?.doIt && ["block", "message"].includes(i.action.doIt.kind));
  if (!found?.action) return null;
  return { ref: found.key, headline: found.headline, why: found.why, label: found.action.label };
}
