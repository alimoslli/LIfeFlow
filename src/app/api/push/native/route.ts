import { NextResponse } from "next/server";
import { getSessionUser, ipFromHeaders } from "@/server/auth/current-user";
import { getDb } from "@/server/db/client";
import { withUser } from "@/server/db/with-user";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError, readLimitedBody } from "@/server/http";
import { audit } from "@/server/services/audit";
import { nativeDeviceSchema, removeNativeDeviceByToken, saveNativeDevice } from "@/server/services/native-push";

export const dynamic = "force-dynamic";

async function bodyOf(req: Request) {
  try {
    return JSON.parse(await readLimitedBody(req, 2_000));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    return null;
  }
}

/** The iPhone app calls this after sign-in (and on each launch) with its APNs token: registers or refreshes it. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    await enforceRateLimit(`push-native:${user.id}`, 30, 3600);
    const parsed = nativeDeviceSchema.safeParse(await bodyOf(req));
    if (!parsed.success) throw new HttpError(400, "Invalid device");
    await withUser(user.id, async (s) => {
      await saveNativeDevice(s, parsed.data);
      await audit(s, "user", "notifications.native_device_added");
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/**
 * This phone leaves whoever it was registered to: on sign-out, "turn off here", and when the page finds the phone was last used by
 * another account (a session that expired). The token in the body is the proof, so it works without a session, and the answer is the
 * same whether or not a row existed. Limited per person when signed in, and per network when not.
 */
export async function DELETE(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    await enforceRateLimit(user ? `push-native:${user.id}` : `push-native-anon:${ipFromHeaders(req.headers)}`, user ? 30 : 60, 3600);
    const parsed = nativeDeviceSchema.pick({ token: true, platform: true }).safeParse(await bodyOf(req));
    if (!parsed.success) throw new HttpError(400, "Invalid device");
    await removeNativeDeviceByToken(getDb(), parsed.data);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
