import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { exchangeAppCode } from "@/server/auth/app-connect";
import { clientIp } from "@/server/auth/current-user";
import { SESSION_COOKIE, SESSION_TTL_MS } from "@/server/auth/sessions";
import { getDb } from "@/server/db/client";
import { withUser } from "@/server/db/with-user";
import { enforceRateLimit, errorResponse, readLimitedBody } from "@/server/http";
import { audit } from "@/server/services/audit";

export const dynamic = "force-dynamic";

/** The iPhone app trades the sheet's one-time code and its PKCE verifier for the app's own session cookie (app-connect.ts). Every refusal looks the same. */
export async function POST(req: Request) {
  try {
    const ip = await clientIp();
    await enforceRateLimit(`app-exchange:ip:${ip}`, 60, 900);
    let body: { code?: unknown; verifier?: unknown } | null = null;
    try {
      body = JSON.parse((await readLimitedBody(req, 2_000)) || "null");
    } catch {
      body = null;
    }
    const got = await exchangeAppCode(getDb(), body?.code, body?.verifier);
    if (!got) return NextResponse.json({ error: "That sign-in expired. Please try again." }, { status: 400 });
    (await cookies()).set(SESSION_COOKIE, got.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: got.expiresAt,
      maxAge: SESSION_TTL_MS / 1000,
    });
    await withUser(got.userId, (s) => audit(s, "user", "auth.login", undefined, { ip, method: "google-app" }));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
