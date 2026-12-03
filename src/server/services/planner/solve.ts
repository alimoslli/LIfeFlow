import { candidates, greedyPlan, readPlan, toLp, type PlanInput, type PlanResult } from "./model";

/**
 * Runs the week's problem through HiGHS (MIT, compiled to WebAssembly, ADR 0038), loaded once per server. A plan is the
 * solver's answer; when HiGHS can't prove the best one in time it still returns the best it found, marked not optimal.
 */
type Highs = { solve(lp: string, opts?: Record<string, unknown>): { Status: string; Columns: Record<string, { Primal: number }> } };
let loading: Promise<Highs> | null = null;

async function highs(): Promise<Highs> {
  loading ??= (async () => {
    const mod = (await import("highs")) as unknown as { default: (o?: unknown) => Promise<Highs> };
    return mod.default();
  })();
  return loading;
}

/** Seconds HiGHS may take on one solve before it hands back its best plan so far. */
export const SOLVE_SECONDS = 2;
/** Seconds for the whole plan: the plan and every what-if together (QA, 2026-12-03: one budget per tool call, not per solve). */
export const PLAN_SECONDS = 3;
/** Under this much time left, a what-if isn't started. */
const MIN_SOLVE_SECONDS = 0.25;

/**
 * One time budget for a whole plan: each solve gets what's left (at most SOLVE_SECONDS), and once it's used up the solver
 * answers null, so the caller stops asking (the first plan falls back to the first-free-slot rule, see week.ts).
 */
export function budgetedSolver(totalSeconds = PLAN_SECONDS, clock: () => number = () => performance.now()) {
  const end = clock() + totalSeconds * 1000;
  return async (input: PlanInput): Promise<PlanResult | null> => {
    const left = (end - clock()) / 1000;
    if (left < MIN_SOLVE_SECONDS) return null;
    return solvePlan(input, Math.min(SOLVE_SECONDS, left));
  };
}

export async function solvePlan(input: PlanInput, seconds = SOLVE_SECONDS): Promise<PlanResult> {
  const cands = candidates(input);
  if (!cands.length) return readPlan(input, cands, {}, true);
  const h = await highs();
  const res = h.solve(toLp(input, cands), { time_limit: seconds, mip_rel_gap: 0.001, output_flag: false });
  const values = Object.fromEntries(Object.entries(res.Columns ?? {}).map(([k, c]) => [k, c.Primal]));
  const plan = readPlan(input, cands, values, res.Status === "Optimal");
  if (plan.optimal) return plan;
  // cut off by the time limit (a busy server): never hand back less than today's first-free-slot rule would place
  const greedy = greedyPlan(input);
  return covered(input, greedy) > covered(input, plan) ? greedy : plan;
}

/** Minutes of each piece of work's need that a plan covers (more than it needs counts as what it needs). */
function covered(input: PlanInput, plan: PlanResult) {
  return input.work.reduce((m, w) => {
    const got = plan.placed.filter((p) => p.work === w.id).reduce((n, p) => n + p.minutes, 0);
    return m + Math.min(got, w.needMinutes);
  }, 0);
}
