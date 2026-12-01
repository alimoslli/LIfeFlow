import { and, asc, eq, gt, max, notLike } from "drizzle-orm";
import { auditEvents, skyRewards } from "../db/schema";
import type { UserScope } from "../db/with-user";

/**
 * What LifeFlow for Mac celebrates (ADR 0036): the real rewards the app already records in `sky_rewards` (a star for a to-do or
 * assignment ticked, a class, shift or plan claimed; a sun for a goal reached or a milestone), newest after a cursor. Nothing
 * is invented and nothing is a guess: if the app didn't earn it, it isn't here. A sun is the big moment, a star the small one,
 * as in the app (CLAUDE.md "Celebrations"). Money goals (their suns) are left out while the Money lock is closed.
 */
export type DesktopMoment = { id: string; kind: "star" | "sun"; size: "small" | "big"; label?: string; at: string };

/** Look a little before the cursor too: a reward saved by a request that was still open when the last look happened. */
const OVERLAP_MS = 10_000;
const MAX = 20;

const labelOf = (kind: string, key: string): string | undefined => {
  if (kind !== "sun") return undefined; // a star's tag only when it says what it was for: the app tags none for a tick
  if (key.startsWith("milestone:")) return "Milestone!";
  if (key.startsWith("goal:") || key.startsWith("money-goal:")) return "Goal reached!";
  return undefined;
};

/**
 * When the person's data last changed (the newest record the app keeps of any save, from the app, a widget or the skyling).
 * A time and nothing else: LifeFlow for Mac's windows refresh when it moves, so a change shows everywhere in a few seconds.
 */
export async function lastChangeAt(scope: UserScope): Promise<string | null> {
  const [r] = await scope.tx
    .select({ at: max(auditEvents.createdAt) })
    .from(auditEvents)
    .where(eq(auditEvents.userId, scope.userId));
  return r?.at ? new Date(r.at).toISOString() : null;
}

export async function momentsSince(scope: UserScope, since: Date, opts: { money: boolean }, now = new Date()) {
  const rows = await scope.tx
    .select({ id: skyRewards.id, kind: skyRewards.kind, key: skyRewards.key, earnedAt: skyRewards.earnedAt })
    .from(skyRewards)
    .where(
      and(
        eq(skyRewards.userId, scope.userId),
        gt(skyRewards.earnedAt, new Date(since.getTime() - OVERLAP_MS)),
        opts.money ? undefined : notLike(skyRewards.key, "money-goal:%"),
      ),
    )
    .orderBy(asc(skyRewards.earnedAt))
    .limit(MAX);
  const moments: DesktopMoment[] = rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    size: r.kind === "sun" ? "big" : "small",
    label: labelOf(r.kind, r.key),
    at: r.earnedAt.toISOString(),
  }));
  return { moments, now: now.toISOString(), changedAt: await lastChangeAt(scope) };
}
