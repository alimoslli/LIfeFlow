import { NextResponse } from "next/server";
import { z } from "zod";
import { todayIn } from "@/lib/dates";
import { AI_CONSENT_NEEDED, aiAllowed } from "@/lib/ai-consent";
import { getSessionUser } from "@/server/auth/current-user";
import { getDb } from "@/server/db/client";
import { withUser } from "@/server/db/with-user";
import { markOnSky } from "@/server/services/on-sky";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError } from "@/server/http";
import { AiRefusedError } from "@/server/services/ai-gate";
import { recordError } from "@/server/services/error-reports";
import { readSchedulePhoto, ScheduleReadError } from "@/server/services/schedule-photo";
import { refusedStatus, screenImage, takeLook } from "@/server/services/screen";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const body = z.object({ image: z.string().max(4_400_000) });

/**
 * Reads a circled part of the person's screen (sees-your-screen, owner 2026-12-02): the picture is the part they drew a loop around, with
 * everything outside the loop painted white on their own device, already scaled down. It goes to the schedule reader once and is dropped:
 * never written anywhere. The answer is a proposal to check; nothing is saved here (that is `savePinAction`, after they say yes).
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    if (!aiAllowed(user.preferences)) throw new HttpError(403, AI_CONSENT_NEEDED);
    await enforceRateLimit(`screen-read:${user.id}`, 30, 3600);
    const parsed = body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "Invalid request");
    const image = screenImage(parsed.data.image);
    try {
      await takeLook(user);
    } catch (e) {
      if (e instanceof AiRefusedError) throw new HttpError(refusedStatus(e), e.message);
      throw e;
    }
    const read = await readSchedulePhoto(
      { filename: "screen.jpg", mimeType: image.mimeType, base64: image.base64, today: todayIn(user.timezone || "UTC") },
      { userId: user.id, door: "screen" },
      undefined,
      { deadlines: true, sharp: true },
    );
    // what is already on their sky is marked, so the card says so and leaves it out of the save (never treated as new)
    const proposal = await withUser(user.id, (s) => markOnSky(s, user.timezone || "UTC", read));
    return NextResponse.json({ ok: true, proposal }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof HttpError) return errorResponse(e);
    // fixed words and the kind of error only: nothing of the picture or the person's
    if (!(e instanceof ScheduleReadError))
      await recordError(getDb(), {
        source: "server",
        route: "screen.read",
        message: `Reading a circled part of the screen failed (${e instanceof Error ? e.name : "unknown"}).`,
      }).catch(() => {});
    return NextResponse.json({ error: e instanceof ScheduleReadError ? e.message : "I couldn't read that. Try circling a smaller part." }, { status: 503 });
  }
}
