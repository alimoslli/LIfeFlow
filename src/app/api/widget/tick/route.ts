import { NextResponse } from "next/server";
import { z } from "zod";
import { widgetCaller } from "@/server/auth/widget-auth";
import { withUser } from "@/server/db/with-user";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError, readLimitedBody } from "@/server/http";
import { ServiceError } from "@/server/services/errors";
import { users } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { tickWidgetTodo } from "@/server/services/widget-tick";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ id: z.string().max(80), done: z.boolean() }).strict();

/**
 * Ticks (or unticks) one of the person's own to-dos or assignments from the widget, through the same services Today uses, so stars
 * are the same. Bearer `lfw_...` or the app's session. 60 an hour per key. Ticking twice is the same as once; an id that is not the
 * caller's own is a plain 404 with nothing else said.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const who = await widgetCaller(req);
    await enforceRateLimit(`widget-tick:${who.limitKey}`, 60, 3600);
    let raw: unknown = null;
    try {
      raw = JSON.parse(await readLimitedBody(req, 1_000));
    } catch (e) {
      if (e instanceof HttpError) throw e;
    }
    const body = bodySchema.safeParse(raw);
    if (!body.success) throw new HttpError(400, "Invalid tick");
    try {
      const r = await withUser(who.userId, async (s) => {
        const [u] = await s.tx.select({ timezone: users.timezone }).from(users).where(eq(users.id, s.userId));
        return tickWidgetTodo(s, u?.timezone ?? "UTC", body.data.id, body.data.done);
      });
      return NextResponse.json({ ok: true, done: r.done, star: r.star }, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      if (e instanceof ServiceError && e.code === "not_found") throw new HttpError(404, "Not found");
      throw e;
    }
  } catch (e) {
    return errorResponse(e);
  }
}
