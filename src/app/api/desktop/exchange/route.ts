import { NextResponse } from "next/server";
import { clientIp } from "@/server/auth/current-user";
import { exchangeDesktopCode } from "@/server/auth/desktop-connect";
import { getDb } from "@/server/db/client";
import { withUser } from "@/server/db/with-user";
import { enforceRateLimit, errorResponse, readLimitedBody } from "@/server/http";
import { audit } from "@/server/services/audit";

export const dynamic = "force-dynamic";

/**
 * LifeFlow for Mac trades its one-time code and PKCE verifier for its own session (ADR 0036). Public: the code (256 bits, single use, 60 s) and verifier are
 * the credential. Every refusal looks the same, and a used or wrong code is gone either way.
 */
export async function POST(req: Request) {
  try {
    const ip = await clientIp();
    await enforceRateLimit(`desktop-exchange:ip:${ip}`, 600, 900);
    let body: { code?: unknown; verifier?: unknown } | null = null;
    try {
      body = JSON.parse((await readLimitedBody(req, 2_000)) || "null");
    } catch {
      body = null;
    }
    const got = await exchangeDesktopCode(getDb(), body?.code, body?.verifier);
    if (!got) return NextResponse.json({ error: "That sign-in link has expired. Choose Connect in the app again." }, { status: 400 });
    await withUser(got.userId, (s) => audit(s, "user", "auth.login", undefined, { ip, method: "desktop" }));
    return NextResponse.json({ token: got.token, expiresAt: got.expiresAt.toISOString() });
  } catch (e) {
    return errorResponse(e);
  }
}
