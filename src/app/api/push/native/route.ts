import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/with-user";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError, readLimitedBody } from "@/server/http";
import { audit } from "@/server/services/audit";
import { nativeDeviceSchema, removeNativeDevice, saveNativeDevice } from "@/server/services/native-push";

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
    try {
      await withUser(user.id, async (s) => {
        await saveNativeDevice(s, parsed.data);
        await audit(s, "user", "notifications.native_device_added");
      });
    } catch (e) {
      // Row-level security refused it: this phone's token still belongs to another account (it was never signed out there).
      const code = (e as { code?: string; cause?: { code?: string } }).cause?.code ?? (e as { code?: string }).code;
      if (code === "42501") throw new HttpError(409, "This phone is linked to another LifeFlow account.");
      throw e;
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

/** The app calls this on sign-out, before the session ends: this phone stops getting this account's notifications. */
export async function DELETE(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    await enforceRateLimit(`push-native:${user.id}`, 30, 3600);
    const parsed = nativeDeviceSchema.pick({ token: true, platform: true }).safeParse(await bodyOf(req));
    if (!parsed.success) throw new HttpError(400, "Invalid device");
    await withUser(user.id, (s) => removeNativeDevice(s, parsed.data));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
