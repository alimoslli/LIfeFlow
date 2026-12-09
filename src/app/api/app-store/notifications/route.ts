import { NextResponse } from "next/server";
import { ipFromHeaders } from "@/server/auth/current-user";
import { enforceRateLimit, errorResponse, HttpError, readLimitedBody } from "@/server/http";
import { AppleJwsError, readNotification } from "@/server/integrations/app-store";
import { applyNotification } from "@/server/services/app-store";

export const dynamic = "force-dynamic";

/**
 * App Store Server Notifications V2 (`{ signedPayload }`). Public route: nothing is done without a valid Apple signature chain, our
 * bundle id and a notification uuid. A repeat is acknowledged and does nothing; a person we don't know is recorded and ignored.
 * A bad signature gets 400 (Apple doesn't retry what it didn't send; ours is never a reason to retry); a real failure gets 500 so Apple retries.
 */
export async function POST(req: Request) {
  try {
    await enforceRateLimit(`app-store-notify:${ipFromHeaders(req.headers)}`, 600, 3600);
    let body: { signedPayload?: unknown } | null = null;
    try {
      body = JSON.parse(await readLimitedBody(req, 100_000));
    } catch (e) {
      if (e instanceof HttpError) throw e;
    }
    let n;
    try {
      n = readNotification(body?.signedPayload);
    } catch (e) {
      if (e instanceof AppleJwsError) throw new HttpError(400, "Invalid notification");
      throw e;
    }
    const outcome = await applyNotification(n);
    return NextResponse.json({ ok: true, outcome });
  } catch (e) {
    return errorResponse(e);
  }
}
