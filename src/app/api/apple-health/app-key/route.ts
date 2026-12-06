import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/with-user";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError } from "@/server/http";
import { audit } from "@/server/services/audit";
import { ServiceError } from "@/server/services/errors";
import { createAppHealthToken, revokeAppHealthTokens } from "@/server/services/health";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };

/**
 * The iPhone app's Apple Health key (docs/native-app-plan.md). Called by the app's own web view with the signed-in session, only
 * after the person taps "Connect Apple Health"; the key is in the response body (never a URL), is handed straight to the app's
 * native code over the Capacitor bridge, and is kept there in the Keychain. The ingest route's own limits and gates apply to it.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    await enforceRateLimit(`health-app-key:${user.id}`, 10, 3600);
    const { token } = await withUser(user.id, async (s) => {
      const made = await createAppHealthToken(s);
      await audit(s, "user", "health.app_key_created"); // that one was made, never its value
      return made;
    });
    return NextResponse.json({ key: token }, { headers: NO_STORE });
  } catch (e) {
    // a plain sentence the card shows, never a bare 500
    return errorResponse(e instanceof ServiceError ? new HttpError(409, e.message) : e);
  }
}

/** Disconnect or sign-out in the app: the app's key stops working. Its own limit, so a revoke is never refused because connecting was tried often. */
export async function DELETE(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    await enforceRateLimit(`health-app-key-revoke:${user.id}`, 60, 3600);
    await withUser(user.id, async (s) => {
      await revokeAppHealthTokens(s);
      await audit(s, "user", "health.app_key_revoked");
    });
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (e) {
    return errorResponse(e);
  }
}
