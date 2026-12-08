import { NextResponse } from "next/server";
import { z } from "zod";
import { withPlaidSyncLock } from "@/server/db/job-lock";
import { getSessionUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { MONEY_LOCKED_LINE } from "@/server/auth/money-writes";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError } from "@/server/http";
import { ownsPlaidConnection, PlaidError, syncConnection } from "@/server/integrations/plaid";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const body = z.object({ id: z.string().uuid() });

/** Syncs one bank connection now. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    // connecting or syncing a bank is a money write: refused while Money is locked (auth/money-writes.ts)
    if (await moneyLocked(user)) throw new HttpError(403, MONEY_LOCKED_LINE);
    const parsed = body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "Invalid request");
    await enforceRateLimit(`plaid-sync:${user.id}`, 20, 600);
    if (!(await ownsPlaidConnection(user.id, parsed.data.id))) throw new HttpError(404, "Bank connection not found");
    try {
      const run = await withPlaidSyncLock(parsed.data.id, (live) => syncConnection(user.id, parsed.data.id, user.timezone, undefined, { live }), {
        live: true,
      });
      // Another sync of this bank (webhook or schedule) is running and will bring the data: not a failure.
      if (run.skipped) return NextResponse.json({ ok: true, synced: null, alreadySyncing: true });
      return NextResponse.json({ ok: true, synced: run.value });
    } catch (e) {
      if (e instanceof PlaidError) throw new HttpError(502, e.message);
      throw e;
    }
  } catch (e) {
    return errorResponse(e);
  }
}
