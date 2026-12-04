import { sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { voiceModelStats } from "../db/schema";

/**
 * Live voice per model, for the owner's comparison of a lighter model (2026-12-04; ADR 0035 addendum). One counter row per UTC day and
 * model, written when a call ends: numbers only, no person and no conversation, so the Admin page reads it without touching anyone's rows.
 */
export async function countVoiceCall(db: Database, c: { model: string | null; seconds: number; cost: number | null; failed: boolean }, now = new Date()) {
  if (!c.model) return;
  try {
    const priced = !c.failed && c.cost != null;
    const day = now.toISOString().slice(0, 10);
    const secs = Math.max(0, Math.round(c.seconds));
    const add = {
      calls: 1,
      failed: c.failed ? 1 : 0,
      seconds: secs,
      pricedCalls: priced ? 1 : 0,
      costMicros: priced ? Math.max(0, Math.round(c.cost!)) : 0,
      pricedSeconds: priced ? secs : 0,
    };
    await db
      .insert(voiceModelStats)
      .values({ day, model: c.model, ...add })
      .onConflictDoUpdate({
        target: [voiceModelStats.day, voiceModelStats.model],
        set: {
          calls: sql`${voiceModelStats.calls} + ${add.calls}`,
          failed: sql`${voiceModelStats.failed} + ${add.failed}`,
          seconds: sql`${voiceModelStats.seconds} + ${add.seconds}`,
          pricedCalls: sql`${voiceModelStats.pricedCalls} + ${add.pricedCalls}`,
          costMicros: sql`${voiceModelStats.costMicros} + ${add.costMicros}`,
          pricedSeconds: sql`${voiceModelStats.pricedSeconds} + ${add.pricedSeconds}`,
        },
      });
  } catch (e) {
    console.error("[voice-stats] could not count the call", e instanceof Error ? e.name : typeof e);
  }
}

export type VoiceModelRow = {
  model: string;
  calls: number;
  talkMinutes: number;
  /** Dollars of the calls that have a measured cost; null = none measured ("Not measured"). */
  costDollars: number | null;
  /** Every call that ended well was priced (else the cost covers only the priced ones). */
  allPriced: boolean;
  /** Dollars per talk minute of the priced calls; null when not measured. */
  perMinute: number | null;
  failed: number;
};

/** The last 7 UTC days (today included) per model. The model's name is for the owner's comparison on the Admin page only. */
export async function voiceByModel(db: Pick<Database, "execute">, now = new Date()): Promise<VoiceModelRow[]> {
  const since = new Date(now.getTime() - 6 * 86_400_000).toISOString().slice(0, 10);
  const { rows } = await db.execute<{
    model: string;
    calls: string;
    failed: string;
    seconds: string;
    priced_calls: string;
    cost_micros: string;
    priced_seconds: string;
  }>(sql`
    select model, sum(calls) as calls, sum(failed) as failed, sum(seconds) as seconds, sum(priced_calls) as priced_calls,
           sum(cost_micros) as cost_micros, sum(priced_seconds) as priced_seconds
    from voice_model_stats where day >= ${since}::date group by model order by sum(calls) desc, model`);
  return rows.map((r) => {
    const pricedCalls = Number(r.priced_calls);
    const calls = Number(r.calls);
    const failed = Number(r.failed);
    const cost = Number(r.cost_micros) / 1_000_000;
    const pricedMin = Number(r.priced_seconds) / 60;
    return {
      model: r.model,
      calls,
      talkMinutes: Math.round((Number(r.seconds) / 60) * 10) / 10,
      costDollars: pricedCalls > 0 ? cost : null,
      allPriced: pricedCalls > 0 && pricedCalls === calls - failed,
      perMinute: pricedCalls > 0 && pricedMin > 0 ? cost / pricedMin : null,
      failed,
    };
  });
}
