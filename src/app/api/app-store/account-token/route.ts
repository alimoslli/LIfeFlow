import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/current-user";
import { errorResponse, HttpError } from "@/server/http";
import { accountTokenFor } from "@/server/services/app-store";

export const dynamic = "force-dynamic";

/** The uuid the app passes to StoreKit as `appAccountToken` when this signed-in person buys. Session only. */
export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    return NextResponse.json({ appAccountToken: await accountTokenFor(user.id) }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
