import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { MONEY_LOCKED_LINE } from "@/server/auth/money-writes";
import { withPlaidSyncLock } from "@/server/db/job-lock";
import { withUser } from "@/server/db/with-user";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError } from "@/server/http";
import { exchangePublicToken, PlaidError, syncConnection } from "@/server/integrations/plaid";
import { audit } from "@/server/services/audit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const body = z.object({ publicToken: z.string().min(10).max(500), institutionName: z.string().max(200).nullish() });

/** Finishes Plaid Link: saves the connection, then runs the first sync. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await getSessionUser();
    if (!user) throw new HttpError(401, "Not signed in");
    // connecting or syncing a bank is a money write: refused while Money is locked (auth/money-writes.ts)
    if (await moneyLocked(user)) throw new HttpError(403, MONEY_LOCKED_LINE);
    const parsed = body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "Invalid request");
    await enforceRateLimit(`plaid-exchange:${user.id}`, 10, 600);
    try {
      const item = await withUser(user.id, async (s) => {
        const row = await exchangePublicToken(s, parsed.data.publicToken, parsed.data.institutionName ?? null);
        await audit(s, "user", "integration.plaid.connected", { type: "integration", id: row.id }, { institution: row.displayName });
        return row;
      });
      // First sync in its own transaction, so a slow bank never loses the saved connection.
      let synced = null;
      let note: string | null = null;
      try {
        const run = await withPlaidSyncLock(item.id, (live) => syncConnection(user.id, item.id, user.timezone, undefined, { live }));
        if (run.skipped) note = "Already syncing; your accounts will appear shortly.";
        else synced = run.value;
      } catch (e) {
        note = e instanceof PlaidError ? e.message : "The first sync will finish shortly.";
      }
      return NextResponse.json({ ok: true, name: item.displayName, synced, note });
    } catch (e) {
      if (e instanceof PlaidError) throw new HttpError(502, e.message);
      throw e;
    }
  } catch (e) {
    return errorResponse(e);
  }
}
