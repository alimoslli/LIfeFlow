import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { withUser } from "@/server/db/with-user";
import { enforceRateLimit, errorResponse } from "@/server/http";
import { lastChangeAt, momentsSince } from "@/server/services/desktop-moments";

export const dynamic = "force-dynamic";

/**
 * The feed LifeFlow for Mac polls (ADR 0036): what the app has really earned since `since` (stars and suns from its own records).
 * Without `since` it only says what time the server thinks it is, so a window that just opened never replays the past.
 */
export async function GET(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    await enforceRateLimit(`desktop-moments:${user.id}`, 60, 60);
    const raw = new URL(req.url).searchParams.get("since");
    const since = raw ? new Date(raw) : null;
    if (!since || Number.isNaN(since.getTime()))
      return NextResponse.json({ moments: [], now: new Date().toISOString(), changedAt: await withUser(user.id, (s) => lastChangeAt(s)) });
    const money = !(await moneyLocked(user));
    return NextResponse.json(await withUser(user.id, (s) => momentsSince(s, since, { money })));
  } catch (e) {
    return errorResponse(e);
  }
}
