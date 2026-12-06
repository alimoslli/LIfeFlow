import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { withUser } from "@/server/db/with-user";
import { enforceRateLimit, errorResponse, HttpError } from "@/server/http";
import { widgetNext } from "@/server/services/widget-next";

export const dynamic = "force-dynamic";

/**
 * The line the iPhone home-screen widget shows (services/widget-next.ts). Session only, no token: the app's own web view calls it with
 * its signed-in session and hands the answer to the widget through an App Group; the widget itself holds no credential at all.
 * `getSessionUser` already gives nobody to the waitlist, a suspended or deleted account and an under-13 lock.
 */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    await enforceRateLimit(`widget-next:${user.id}`, 120, 3600);
    const moneyLock = await moneyLocked(user); // the Money lock on: the widget says only the kind and the time
    const next = await withUser(user.id, (s) => widgetNext(s, user.timezone ?? "UTC", new Date(), { moneyLock }));
    return NextResponse.json(next, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
