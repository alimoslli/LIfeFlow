import { eq, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { users } from "../db/schema";
import type { UserScope } from "../db/with-user";

/**
 * Timing the first run (first-run spec B7, owner's yes 2026-12-01): when setup first opened, when the proof line was shown, and the
 * step they reached last. Numbers and the name of a step only: no content, nothing they typed, nothing from their records. It
 * lives on the account (`preferences.firstRun`) so it goes with the account when it is deleted or age-locked, and one small panel
 * on the admin App page reads it as counts and seconds. Each mark is one atomic update that keeps the first start and the first proof.
 */
export const FIRST_RUN_STEPS = ["meet", "about", "connect", "landed", "curious", "ask", "you", "read", "learn", "idea", "notify"] as const;
export type FirstRunMark = (typeof FIRST_RUN_STEPS)[number] | "proof";

export async function noteFirstRun(scope: UserScope, mark: string, now = new Date()) {
  const isProof = mark === "proof";
  if (!isProof && !(FIRST_RUN_STEPS as readonly string[]).includes(mark)) return;
  const at = now.toISOString();
  // keeps the first start and the first proof; the step is the latest one reached (a proof mark leaves it alone)
  const fr = sql`(${users.preferences} -> 'firstRun')`;
  const started = sql`coalesce(${fr} -> 'startedAt', to_jsonb(${at}::text))`;
  const patch = isProof
    ? sql`jsonb_build_object('startedAt', ${started}, 'proofAt', coalesce(${fr} -> 'proofAt', to_jsonb(${at}::text)))`
    : sql`jsonb_build_object('startedAt', ${started}, 'step', to_jsonb(${mark}::text))`;
  await scope.tx
    .update(users)
    .set({ preferences: sql`${users.preferences} || jsonb_build_object('firstRun', coalesce(${fr}, '{}'::jsonb) || ${patch})` })
    .where(eq(users.id, scope.userId));
}

export type FirstRunStats = {
  /** People whose setup opened at least once (standard accounts). */
  started: number;
  /** Of those, how many were shown the proof line. */
  proofs: number;
  finished: number;
  /** Seconds from the first Today load to the proof line, for people who got there. Null with nobody yet. */
  medianSecs: number | null;
  p90Secs: number | null;
  /** Share of proofs shown within the 90 second target, 0 to 100. */
  within90: number | null;
  /** People still in setup an hour after it opened, by the step they reached last. */
  stoppedAt: { step: string; n: number }[];
};

const q = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};

export async function firstRunStats(db: Database): Promise<FirstRunStats> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('statement_timeout', '5000', true)`);
    const [c] = (
      await tx.execute(sql`
        select count(*) as started,
               count(*) filter (where preferences -> 'firstRun' ->> 'proofAt' is not null) as proofs,
               count(*) filter (where preferences ->> 'onboarding' = 'done') as finished
        from users where account_kind = 'standard' and preferences -> 'firstRun' ->> 'startedAt' is not null`)
    ).rows as Record<string, string>[];
    const secs = (
      await tx.execute(sql`
        select extract(epoch from ((preferences -> 'firstRun' ->> 'proofAt')::timestamptz - (preferences -> 'firstRun' ->> 'startedAt')::timestamptz)) as s
        from users where account_kind = 'standard' and preferences -> 'firstRun' ->> 'proofAt' is not null limit 5000`)
    ).rows
      .map((r) => Number((r as { s: string }).s))
      .filter((n) => Number.isFinite(n) && n >= 0);
    const stopped = (
      await tx.execute(sql`
        select coalesce(preferences -> 'firstRun' ->> 'step', 'meet') as step, count(*) as n
        from users
        where account_kind = 'standard' and preferences ->> 'onboarding' = 'pending'
          and (preferences -> 'firstRun' ->> 'startedAt')::timestamptz < now() - interval '1 hour'
        group by 1 order by 2 desc`)
    ).rows as { step: string; n: string }[];
    return {
      started: Number(c?.started ?? 0),
      proofs: Number(c?.proofs ?? 0),
      finished: Number(c?.finished ?? 0),
      medianSecs: secs.length ? Math.round(q(secs, 0.5)) : null,
      p90Secs: secs.length ? Math.round(q(secs, 0.9)) : null,
      within90: secs.length ? Math.round((secs.filter((s) => s <= 90).length / secs.length) * 100) : null,
      stoppedAt: stopped.map((r) => ({ step: r.step, n: Number(r.n) })),
    };
  });
}
