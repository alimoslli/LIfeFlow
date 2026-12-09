import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/current-user";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError, readLimitedBody } from "@/server/http";
import { AppleJwsError, readSignedTransaction } from "@/server/integrations/app-store";
import { recordTransaction } from "@/server/services/app-store";
import { ServiceError } from "@/server/services/errors";
import { appStoreProductIds } from "@/lib/paywall";

export const dynamic = "force-dynamic";

/**
 * The signed-in app sends the StoreKit 2 signed transaction (`{ signedTransaction }`, the JWS). Nothing in it is believed until Apple's
 * signature chain, our bundle and the person's own account token check out; then the entitlement is saved. Session only.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    await enforceRateLimit(`app-store-tx:${user.id}`, 30, 3600);
    let body: { signedTransaction?: unknown } | null = null;
    try {
      body = JSON.parse(await readLimitedBody(req, 64_000));
    } catch (e) {
      if (e instanceof HttpError) throw e;
    }
    let t;
    try {
      t = readSignedTransaction(body?.signedTransaction);
    } catch (e) {
      if (e instanceof AppleJwsError) throw new HttpError(400, "That purchase couldn't be verified.");
      throw e;
    }
    const allowed = appStoreProductIds();
    if (allowed.length && !allowed.includes(t.productId)) throw new HttpError(400, "That purchase couldn't be verified.");
    try {
      const r = await recordTransaction(user.id, t);
      return NextResponse.json({ ok: true, status: r.status, expiresAt: r.expiresAt?.toISOString() ?? null }, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      if (e instanceof ServiceError) throw new HttpError(403, e.message);
      throw e;
    }
  } catch (e) {
    return errorResponse(e);
  }
}
