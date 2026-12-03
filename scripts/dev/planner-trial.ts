// Timed trial for ADR 0038: a 15-item student week through HiGHS on a cold start. Run: npx tsx scripts/dev/planner-trial.ts
import { greedyPlan, type PlanDay, type PlanWork } from "@/server/services/planner/model";
import { solvePlan } from "@/server/services/planner/solve";
const at = (d: string, hm: string) => new Date(`${d}T${hm}:00Z`);
const dates = Array.from({ length: 7 }, (_, i) => `2026-12-${String(7 + i).padStart(2, "0")}`);
// classes 10-12 and 14-15:30 on weekdays, shifts 17-22 on Mon, Wed, Fri, Sat 12-20
const busy: Record<string, [string, string][]> = {};
dates.forEach((d, i) => {
  busy[d] = [];
  if (i < 5) busy[d].push(["10:00", "12:00"], ["14:00", "15:30"]);
  if ([0, 2, 4].includes(i)) busy[d].push(["17:00", "22:00"]);
  if (i === 5) busy[d].push(["12:00", "20:00"]);
});
const days: PlanDay[] = dates.map((d) => {
  return {
    date: d,
    window: { startsAt: at(d, "09:00"), endsAt: at(d, "22:00") },
    busy: busy[d].map(([s, e], k) => ({ id: `${d}-${k}`, kind: "class", title: "x", startsAt: at(d, s), endsAt: at(d, e) })),
    preferred: { startsAt: at(d, "17:00"), endsAt: at(d, "22:00") },
  };
});
const work: PlanWork[] = Array.from({ length: 15 }, (_, i) => {
  const due = dates[Math.min(6, 1 + (i % 6))];
  const sitting = i % 5 === 0;
  return {
    id: `w${i}`,
    title: `Work ${i}`,
    dueAt: at(due, sitting ? "10:00" : "23:59"),
    dueDate: due,
    sitting,
    needMinutes: sitting ? 180 : [60, 90, 120, 240][i % 4],
  };
});
async function main() {
  const t0 = performance.now();
  const plan = await solvePlan({ days, work });
  const t1 = performance.now();
  await solvePlan({ days, work });
  const t2 = performance.now();
  const greedy = greedyPlan({ days, work });
  const sum = (p: { placed: { minutes: number }[] }) => p.placed.reduce((a, b) => a + b.minutes, 0);
  console.log(
    JSON.stringify({
      coldMs: Math.round(t1 - t0),
      warmMs: Math.round(t2 - t1),
      optimal: plan.optimal,
      solverMinutes: sum(plan),
      greedyMinutes: sum(greedy),
      need: work.reduce((a, w) => a + w.needMinutes, 0),
      solverShort: plan.short.length,
      greedyShort: greedy.short.length,
    }),
  );
}
main();
