import { eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { users } from "../db/schema";
import { withUser } from "../db/with-user";
import { audit } from "../services/audit";
import { adminFor } from "./admin";
import { saveChallenge, takeChallenge } from "./challenges";
import { sessionSkippedSecondStep } from "./sessions";

/**
 * A phone with no passkey yet signs in to Headquarters through LifeFlow (owner's yes, 2026-12-01). The main address mints a
 * single-use handoff for an owner whose session did the full two steps; the HQ address takes it once and starts its own session.
 * Only the hash is stored (auth_challenges), it lives 60 seconds and is bound to the user.
 */
export const HANDOFF_TTL_MS = 60_000;

export class HandoffError extends Error {}

/** Mints a handoff for the owner behind `sessionToken`. Refuses anyone who isn't an admin, and a session that skipped the second step. */
export async function mintHqHandoff(db: Database, userId: string, sessionToken: string) {
  if (!(await adminFor(db, userId))) throw new HandoffError("Not allowed.");
  if (await sessionSkippedSecondStep(db, sessionToken)) throw new HandoffError("Not allowed.");
  const { token } = await saveChallenge(db, "hq-handoff", "handoff", userId, HANDOFF_TTL_MS);
  // Like the take on the other side: a hand-off is a sign-in step, so it leaves a trace (no token, nothing secret).
  await withUser(userId, (s) => audit(s, "user", "auth.hq_handoff_minted", undefined, {}));
  return token;
}

/** Spends a handoff (once) and returns the owner it was for, or null if it is unknown, used, expired, or no longer an admin. */
export async function takeHqHandoff(db: Database, token: string | null | undefined): Promise<{ userId: string } | null> {
  const ch = await takeChallenge(db, "hq-handoff", token);
  if (!ch?.userId) return null;
  // Suspended or removed since: adminFor says no.
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, ch.userId));
  if (!u || !(await adminFor(db, u.id))) return null;
  return { userId: u.id };
}
