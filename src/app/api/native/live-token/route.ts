import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/server/auth/current-user";
import { bearerOf } from "@/server/auth/widget-auth";
import { withUser } from "@/server/db/with-user";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError, readLimitedBody } from "@/server/http";
import { liveTokenSchema, removeLiveActivity, saveLiveToken } from "@/server/services/live-tokens";
import { DEVICE_RE } from "@/server/services/widget-keys";

export const dynamic = "force-dynamic";

async function bodyOf(req: Request) {
  try {
    return JSON.parse(await readLimitedBody(req, 2_000));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    return null;
  }
}

/** The iPhone registers a Live Activity token (push-to-start, or one running activity's update token). Session only, never a widget key. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    if (bearerOf(req) !== null) throw new HttpError(401, "Not signed in");
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    await enforceRateLimit(`live-token:${user.id}`, 60, 3600);
    const parsed = liveTokenSchema.safeParse(await bodyOf(req));
    if (!parsed.success) throw new HttpError(400, "Invalid token");
    await withUser(user.id, (s) => saveLiveToken(s, parsed.data));
    return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}

/** A Live Activity ended on the phone. */
export async function DELETE(req: Request) {
  try {
    assertSameOrigin(req);
    if (bearerOf(req) !== null) throw new HttpError(401, "Not signed in");
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    await enforceRateLimit(`live-token:${user.id}`, 60, 3600);
    const parsed = z
      .object({
        device: z.string().trim().regex(DEVICE_RE),
        activityId: z
          .string()
          .trim()
          .regex(/^[A-Za-z0-9-]{1,64}$/),
      })
      .safeParse(await bodyOf(req));
    if (!parsed.success) throw new HttpError(400, "Invalid token");
    await withUser(user.id, (s) => removeLiveActivity(s, parsed.data.device, parsed.data.activityId));
    return NextResponse.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
