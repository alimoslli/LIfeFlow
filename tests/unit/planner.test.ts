import { describe, expect, it } from "vitest";
import {
  candidates,
  freeOf,
  greedyPlan,
  toLp,
  whatGives,
  type Busy,
  type PlanDay,
  type PlanInput,
  type PlanResult,
  type PlanWork,
} from "@/server/services/planner/model";
import { budgetedSolver, solvePlan } from "@/server/services/planner/solve";

/** Plan my week (ADR 0038): the planner's rules, on made-up weeks in UTC so times read plainly. */
const at = (d: string, hm: string) => new Date(`${d}T${hm}:00Z`);
const DATES = Array.from({ length: 7 }, (_, i) => `2026-12-${String(7 + i).padStart(2, "0")}`);
let n = 0;
const busyOn = (d: string, s: string, e: string, kind = "class", title = kind): Busy => ({ id: `b${n++}`, kind, title, startsAt: at(d, s), endsAt: at(d, e) });
const day = (d: string, busy: Busy[] = [], window: [string, string] = ["09:00", "22:00"], preferred?: [string, string]): PlanDay => ({
  date: d,
  window: { startsAt: at(d, window[0]), endsAt: at(d, window[1]) },
  busy,
  preferred: preferred ? { startsAt: at(d, preferred[0]), endsAt: at(d, preferred[1]) } : null,
});
const work = (id: string, due: string, dueTime: string, need: number, sitting = false): PlanWork => ({
  id,
  title: id,
  dueAt: at(due, dueTime),
  dueDate: due,
  sitting,
  needMinutes: need,
});

/** Every rule a plan must keep, checked on its sessions. */
function kept(input: PlanInput, plan: PlanResult) {
  const s = plan.placed;
  for (const p of s) {
    expect([60, 90, 120]).toContain(p.minutes);
    const d = input.days.find((x) => x.date === p.date)!;
    expect(p.startsAt >= d.window.startsAt && p.endsAt <= d.window.endsAt).toBe(true);
    for (const b of d.busy) expect(p.endsAt <= b.startsAt || p.startsAt >= b.endsAt).toBe(true);
    const w = input.work.find((x) => x.id === p.work)!;
    expect(p.endsAt.getTime()).toBeLessThanOrEqual(w.dueAt.getTime() - 60 * 60_000);
    if (w.sitting) expect(p.date < w.dueDate).toBe(true);
  }
  for (let i = 0; i < s.length; i++)
    for (let j = i + 1; j < s.length; j++) {
      expect(s[i].endsAt <= s[j].startsAt || s[j].endsAt <= s[i].startsAt).toBe(true);
      expect(s[i].work === s[j].work && s[i].date === s[j].date).toBe(false);
    }
}

describe("plan my week: the rules", () => {
  it("fits an easy week whole, around classes, inside the person's study hours when there's room", async () => {
    const input: PlanInput = {
      days: DATES.map((d) => day(d, [busyOn(d, "10:00", "12:00")], ["09:00", "22:00"], ["17:00", "22:00"])),
      work: [work("essay", DATES[4], "23:59", 240), work("quiz", DATES[2], "09:00", 60, true)],
    };
    const plan = await solvePlan(input);
    kept(input, plan);
    expect(plan.short).toEqual([]);
    expect(plan.optimal).toBe(true);
    for (const p of plan.placed) expect(p.startsAt.getUTCHours()).toBeGreaterThanOrEqual(17);
  });

  it("never studies for an exam on the exam's own day", async () => {
    const input: PlanInput = { days: DATES.slice(0, 3).map((d) => day(d)), work: [work("exam", DATES[1], "18:00", 180, true)] };
    const plan = await solvePlan(input);
    kept(input, plan);
    expect(plan.placed.every((p) => p.date === DATES[0])).toBe(true);
    // one session a day: 120 minutes on the only day before, 60 short
    expect(plan.short).toEqual([{ work: "exam", title: "exam", minutes: 60, dueAt: at(DATES[1], "18:00") }]);
  });

  it("keeps the rest after a night shift free", async () => {
    const d0 = DATES[0];
    const d1 = DATES[1];
    const shift: Busy = { id: "night", kind: "shift", title: "Night shift", startsAt: at(d0, "22:00"), endsAt: at(d1, "06:30") };
    const rest: Busy = { id: "rest", kind: "rest", title: "Rest", startsAt: at(d1, "06:30"), endsAt: at(d1, "14:30"), of: "night" };
    const input: PlanInput = { days: [day(d1, [shift, rest], ["09:00", "22:00"])], work: [work("lab", DATES[2], "23:59", 120)] };
    const plan = await solvePlan(input);
    kept(input, plan);
    expect(plan.placed.every((p) => p.startsAt >= at(d1, "14:30"))).toBe(true);
  });

  it("says plainly what doesn't fit when the work is due too soon", async () => {
    const input: PlanInput = { days: [day(DATES[0], [], ["09:00", "10:00"])], work: [work("report", DATES[0], "10:30", 120)] };
    const plan = await solvePlan(input);
    expect(plan.placed).toEqual([]);
    expect(plan.short[0].minutes).toBe(120);
    expect(await whatGives(input, plan, solvePlan)).toEqual({ rule: "nothing_fits", minutes: 120 });
  });

  it("finds the one shift that, moved, lets everything fit", async () => {
    // two days before a Wednesday-night deadline, both full but for one evening shift on Tuesday
    const [mon, tue] = DATES;
    const shift = busyOn(tue, "17:00", "22:00", "shift", "Target shift");
    const input: PlanInput = {
      days: [day(mon, [busyOn(mon, "09:00", "20:00")]), day(tue, [busyOn(tue, "09:00", "17:00"), shift])],
      work: [work("paper", DATES[2], "12:00", 240)],
    };
    const plan = await solvePlan(input);
    expect(plan.short.length).toBe(1);
    const g = await whatGives(input, plan, solvePlan);
    expect(g).toEqual({ rule: "shift_moves", busy: shift });
  });

  it("says when longer days would do it instead", async () => {
    const input: PlanInput = {
      days: [day(DATES[0])],
      work: [work("a", DATES[1], "23:59", 120), work("b", DATES[1], "23:59", 120), work("c", DATES[1], "23:59", 120)],
    };
    const base = await solvePlan(input);
    expect(base.short.length).toBe(1);
    expect(await whatGives(input, base, solvePlan)).toEqual({ rule: "longer_days", dayCapMinutes: 360 });
  });

  it("frees a shift's rest along with the shift in a what-if", () => {
    const d = day(DATES[0], [
      { id: "s", kind: "shift", title: "s", startsAt: at(DATES[0], "09:00"), endsAt: at(DATES[0], "10:00") },
      { id: "r", kind: "rest", title: "r", startsAt: at(DATES[0], "10:00"), endsAt: at(DATES[0], "18:00"), of: "s" },
    ]);
    expect(freeOf(d)).toEqual([{ startsAt: at(DATES[0], "18:00"), endsAt: at(DATES[0], "22:00") }]);
    expect(freeOf(d, new Set(["s"]))).toEqual([{ startsAt: at(DATES[0], "09:00"), endsAt: at(DATES[0], "22:00") }]);
  });

  it("offers no session past the deadline's hand-in hour", () => {
    const input: PlanInput = { days: [day(DATES[0])], work: [work("hw", DATES[0], "14:00", 60)] };
    expect(candidates(input).every((c) => c.endsAt <= at(DATES[0], "13:00"))).toBe(true);
  });
});

/** A seeded made-up student week: classes, a few shifts (some at night), and 6 to 12 pieces of work. */
function studentWeek(seed: number): PlanInput {
  let x = seed * 9301 + 49297;
  const rnd = () => (x = (x * 9301 + 49297) % 233280) / 233280;
  const days = DATES.map((d, i) => {
    const busy: Busy[] = [];
    if (i < 5 && rnd() < 0.8) busy.push(busyOn(d, "10:00", "11:30"));
    if (i < 5 && rnd() < 0.6) busy.push(busyOn(d, "13:00", "14:30"));
    if (rnd() < 0.4) busy.push(busyOn(d, "17:00", "21:00", "shift"));
    return day(d, busy, ["09:00", "22:00"], rnd() < 0.5 ? ["17:00", "22:00"] : ["09:00", "12:00"]);
  });
  const kinds = [60, 90, 120, 180, 240];
  const count = 6 + Math.floor(rnd() * 7);
  const work: PlanWork[] = Array.from({ length: count }, (_, k) => {
    const due = DATES[1 + Math.floor(rnd() * 6)];
    const sitting = rnd() < 0.25;
    return {
      id: `w${k}`,
      title: `w${k}`,
      dueAt: at(due, sitting ? "10:00" : "23:59"),
      dueDate: due,
      sitting,
      needMinutes: kinds[Math.floor(rnd() * kinds.length)],
    };
  });
  return { days, work };
}

/** Minutes of work really covered: a piece's sessions count up to what it needs. */
const minutes = (p: PlanResult, input?: PlanInput) =>
  input
    ? input.work.reduce(
        (a, w) =>
          a +
          Math.min(
            w.needMinutes,
            p.placed.filter((x) => x.work === w.id).reduce((m, x) => m + x.minutes, 0),
          ),
        0,
      )
    : p.placed.reduce((a, b) => a + b.minutes, 0);
/** A late start: a session on the day before (or the day of) its deadline. */
const lateStarts = (input: PlanInput, p: PlanResult) =>
  p.placed.filter((s) => {
    const w = input.work.find((x) => x.id === s.work)!;
    return Math.round((Date.parse(`${w.dueDate}T00:00:00Z`) - Date.parse(`${s.date}T00:00:00Z`)) / 86_400_000) <= 1;
  }).length;

describe("plan my week: beats today's first-free-slot rule", () => {
  it("on 20 made-up student weeks: never less work placed, no clashes, fewer late starts overall", async () => {
    let solverLate = 0;
    let greedyLate = 0;
    let solverMin = 0;
    let greedyMin = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const input = studentWeek(seed);
      const s = await solvePlan(input);
      const g = greedyPlan(input);
      kept(input, s);
      expect(minutes(s, input)).toBeGreaterThanOrEqual(minutes(g, input));
      solverMin += minutes(s, input);
      greedyMin += minutes(g, input);
      solverLate += lateStarts(input, s);
      greedyLate += lateStarts(input, g);
    }
    expect(solverMin).toBeGreaterThanOrEqual(greedyMin);
    expect(solverLate).toBeLessThan(greedyLate);
  }, 60_000);

  it("cut off by the time limit (a busy server), it still never places less than the first-free-slot rule", async () => {
    for (let seed = 1; seed <= 20; seed++) {
      const input = studentWeek(seed);
      const s = await solvePlan(input, 0.001);
      kept(input, s);
      expect(minutes(s, input)).toBeGreaterThanOrEqual(minutes(greedyPlan(input), input));
    }
  }, 60_000);
});

describe("plan my week: one time budget for the whole plan (QA, 2026-12-03)", () => {
  it("gives each solve what's left and answers null once it's used up", async () => {
    let now = 0;
    const solve = budgetedSolver(3, () => now);
    const input = studentWeek(1);
    expect(await solve(input)).not.toBeNull();
    now = 2_900; // 0.1 s left: no new what-if starts
    expect(await solve(input)).toBeNull();
  });

  it("what gives says nothing, rather than guess, when the time runs out", async () => {
    const [mon, tue] = DATES;
    const shift = busyOn(tue, "17:00", "22:00", "shift", "Target shift");
    const input: PlanInput = {
      days: [day(mon, [busyOn(mon, "09:00", "20:00")]), day(tue, [busyOn(tue, "09:00", "17:00"), shift])],
      work: [work("paper", DATES[2], "12:00", 240)],
    };
    const base = await solvePlan(input);
    expect(await whatGives(input, base, async () => null)).toBeNull();
  });

  it("builds the problem for a full 15-piece week quickly", () => {
    const input = studentWeek(3);
    const t = performance.now();
    toLp(input, candidates(input));
    expect(performance.now() - t).toBeLessThan(500);
  });
});
