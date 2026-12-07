import { NextResponse } from "next/server";
import { widgetCaller } from "@/server/auth/widget-auth";
import { withUser } from "@/server/db/with-user";
import { enforceRateLimit, errorResponse } from "@/server/http";
import { widgetDayForUser } from "@/server/services/widget-day";

export const dynamic = "force-dynamic";

/**
 * The day the iPhone widget, its Lock Screen widgets and the Live Activity show (services/widget-day.ts, contract v1). The widget calls
 * it with its own key (Bearer `lfw_...`, a public route in proxy.ts); the app's web view calls it with its session and gets the same
 * body. The key opens only this route, the tick route and its own removal. A key call does not count as opening the app.
 */
export async function GET(req: Request) {
  try {
    const who = await widgetCaller(req);
    await enforceRateLimit(`widget-day:${who.limitKey}`, 120, 3600);
    const day = await withUser(who.userId, (s) => widgetDayForUser(s));
    return NextResponse.json(day, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
