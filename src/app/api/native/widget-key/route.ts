import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, ipFromHeaders } from "@/server/auth/current-user";
import { bearerOf } from "@/server/auth/widget-auth";
import { getDb } from "@/server/db/client";
import { withUser } from "@/server/db/with-user";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError, readLimitedBody } from "@/server/http";
import { audit } from "@/server/services/audit";
import { ServiceError } from "@/server/services/errors";
import { removeLiveTokensOfDevice } from "@/server/services/live-tokens";
import { createWidgetKey, DEVICE_RE, isWidgetKeyFormat, revokeWidgetKeyByRaw, revokeWidgetKeys } from "@/server/services/widget-keys";
import { eq, and, isNull } from "drizzle-orm";
import { widgetKeys } from "@/server/db/schema";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };
const bodySchema = z.object({ device: z.string().trim().regex(DEVICE_RE) });

async function bodyOf(req: Request) {
  try {
    return JSON.parse(await readLimitedBody(req, 1_000));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    return null;
  }
}

/**
 * The widget's own key, made by the signed-in app without the person doing anything (mirrors /api/apple-health/app-key). Session only:
 * a widget key can never make another key. The key is in the response body once (never a URL), goes straight to the App Group
 * through the app's plugin, and only its hash is kept. This phone's earlier keys stop working.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    if (bearerOf(req) !== null) throw new HttpError(401, "Not signed in"); // a key never asks for a key
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    await enforceRateLimit(`widget-key:${user.id}`, 10, 3600);
    const body = bodySchema.safeParse(await bodyOf(req));
    if (!body.success) throw new HttpError(400, "Invalid phone");
    const key = await withUser(user.id, async (s) => {
      const made = await createWidgetKey(s, body.data.device);
      await audit(s, "user", "widget.key_created"); // that one was made, never its value
      return made;
    });
    return NextResponse.json({ key }, { headers: NO_STORE });
  } catch (e) {
    return errorResponse(e instanceof ServiceError ? new HttpError(400, e.message) : e);
  }
}

/**
 * Sign-out in the app: the key removes itself (Bearer `lfw_...`, no session needed, so it works after the session ended). The answer
 * is the same whether or not it existed. With a session and no key it removes this person's keys (all, or one phone by `device`).
 */
export async function DELETE(req: Request) {
  try {
    assertSameOrigin(req);
    const raw = bearerOf(req);
    if (raw !== null) {
      if (!isWidgetKeyFormat(raw)) throw new HttpError(401, "Not signed in");
      await enforceRateLimit(`widget-key-revoke-ip:${ipFromHeaders(req.headers)}`, 120, 3600);
      await revokeWidgetKeyByRaw(getDb(), raw);
      return NextResponse.json({ ok: true }, { headers: NO_STORE });
    }
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    await enforceRateLimit(`widget-key-revoke:${user.id}`, 60, 3600);
    const body = bodySchema.safeParse(await bodyOf(req));
    await withUser(user.id, async (s) => {
      if (body.success) {
        await removeLiveTokensOfDevice(s, body.data.device); // sign-out: this phone's Live Activity tokens go with its key
        await s.tx
          .update(widgetKeys)
          .set({ revokedAt: new Date() })
          .where(and(eq(widgetKeys.userId, s.userId), eq(widgetKeys.device, body.data.device), isNull(widgetKeys.revokedAt)));
      } else await revokeWidgetKeys(s);
      await audit(s, "user", "widget.key_revoked");
    });
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (e) {
    return errorResponse(e);
  }
}
