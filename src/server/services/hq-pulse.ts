import { count, eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { aiBudgets, users } from "../db/schema";
import { timed } from "../hq/validate";
import { errorsLast24h, overview } from "./admin";
import { companyKey, companyLimits, companyMonth } from "./ai-limits";
import { priceCoverage } from "./ai-prices";
import { inLine } from "./waitlist";

/**
 * The three numbers on HQ's Home (owner, 2026-11-30: spend, people, app health at a glance). Counts only, from the
 * company's own records: never a person's name or content, never an estimate. Spend is what the app's AI really cost
 * this month, and only when prices are set; without them it says it isn't measured (ADR 0035: an unknown cost is never 0).
 */
export type HqPulse = {
  spend: { measured: true; cents: number; limitCents: number } | { measured: false };
  people: { total: number; newThisWeek: number; activeToday: number; waiting: number };
  health: { newErrorKinds: number; hits: number };
};

export async function hqPulse(db: Database, now: Date = new Date()): Promise<HqPulse> {
  const [o, errs, extra] = await Promise.all([
    overview(db),
    errorsLast24h(db),
    timed(db, async (tx) => {
      const [w] = await tx.select({ n: count() }).from(users).where(inLine());
      const [m] = await tx
        .select({ used: aiBudgets.used, held: aiBudgets.held })
        .from(aiBudgets)
        .where(eq(aiBudgets.key, companyKey(companyMonth(now), "micros")));
      return { waiting: w?.n ?? 0, micros: m ? Number(m.used) + Number(m.held) : 0 };
    }),
  ]);
  const spend: HqPulse["spend"] = priceCoverage().dollarsCounting
    ? { measured: true, cents: Math.round(extra.micros / 10_000), limitCents: Math.round(companyLimits().monthMicros / 10_000) }
    : { measured: false };
  return {
    spend,
    people: { total: o.users, newThisWeek: o.new7d, activeToday: o.active24h, waiting: extra.waiting },
    health: { newErrorKinds: errs.kinds, hits: errs.hits },
  };
}

const dollars = (cents: number) => (cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`);

/** The words on each tile: one big line, one small line under it. */
export function pulseLines(p: HqPulse): { spend: [string, string]; people: [string, string]; health: [string, string] } {
  const { total, newThisWeek, activeToday, waiting } = p.people;
  const peopleSub = [newThisWeek ? `${newThisWeek} new this week` : null, `${activeToday} here today`, waiting ? `${waiting} waiting` : null];
  const kinds = p.health.newErrorKinds;
  return {
    spend: p.spend.measured ? [dollars(p.spend.cents), `of ${dollars(p.spend.limitCents)} this month`] : ["Not yet", "Not measured"],
    people: [`${total}`, peopleSub.filter(Boolean).join("\n")],
    health:
      kinds === 0
        ? ["All good", "No errors today"]
        : [`${kinds} ${kinds === 1 ? "error" : "errors"}`, `seen ${p.health.hits} ${p.health.hits === 1 ? "time" : "times"} today`],
  };
}
