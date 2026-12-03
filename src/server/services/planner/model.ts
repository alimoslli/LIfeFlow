/**
 * The week planner's model (owner's yes, 2026-12-03; docs/backlog/2026-12-03-plan-my-week.md, ADR 0038). Pure: free time
 * and pieces of work in, the set of candidate work sessions and the optimisation problem out, and the answer read back.
 * No database, no model, no clock of its own; the service (week.ts) gathers the real records and books the yes.
 *
 * The problem, in words: lay out work sessions in the person's free time before each thing is due, so that
 * - no two sessions overlap (and none overlaps a class, a shift, an event, an exam, or the rest after a night shift),
 * - one piece of work gets at most one session a day (a gap between sessions on the same thing),
 * - a session is 60 to 120 minutes, on the half hour,
 * - a day holds at most `dayCapMinutes` of planned work,
 * - every piece gets the time it needs, or the shortfall is counted and said;
 * and among the plans that do that, prefer sessions inside the person's study hours, not the night before, and not late.
 */

export const SLOT_MINUTES = 30;
export const SESSION_LENGTHS = [60, 90, 120] as const;
/** The most planned work in one day, so a plan stays a plan a person can keep. */
export const DAY_CAP_MINUTES = 240;
/** A session ends at least this long before a deadline (time to hand it in). */
export const DUE_BUFFER_MINUTES = 60;
/** At most this many pieces of work go into one plan, the ones due soonest (QA, 2026-12-03: the problem's size stays small). */
export const MAX_WORKS = 15;

export type PlanWork = {
  id: string;
  /** What the session is called on the calendar ("Study for BIO 101 exam"). */
  title: string;
  dueAt: Date;
  /** The day it's due, in the person's zone; an exam or quiz gets no session that day. */
  dueDate: string;
  /** Exams and quizzes are studied for the days before, never on the day. */
  sitting: boolean;
  /** Minutes still needed (the estimate less any study already booked for it). */
  needMinutes: number;
};

/** Something that holds time: a class, a shift, an event, an exam, or the rest after a night shift (`of` the shift). */
export type Busy = { id: string; kind: string; title: string; startsAt: Date; endsAt: Date; of?: string };

export type PlanDay = {
  date: string;
  /** The hours of the day a session may use (from now, today). */
  window: { startsAt: Date; endsAt: Date };
  /** What already holds time that day. */
  busy: Busy[];
  /** The person's preferred hours that day (sessions inside them cost less). */
  preferred?: { startsAt: Date; endsAt: Date } | null;
};

/** The free stretches of a day: its window less everything busy. */
export function freeOf(day: PlanDay, without: Set<string> = new Set()) {
  const start = day.window.startsAt.getTime();
  const end = day.window.endsAt.getTime();
  const busy = day.busy
    .filter((b) => !without.has(b.id) && !(b.of && without.has(b.of)))
    .map((b) => [Math.max(start, b.startsAt.getTime()), Math.min(end, b.endsAt.getTime())] as const)
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  const free: { startsAt: Date; endsAt: Date }[] = [];
  let cursor = start;
  for (const [a, b] of busy) {
    if (a > cursor) free.push({ startsAt: new Date(cursor), endsAt: new Date(a) });
    cursor = Math.max(cursor, b);
  }
  if (end > cursor) free.push({ startsAt: new Date(cursor), endsAt: new Date(end) });
  return free;
}

export type Candidate = { key: string; work: string; date: string; startsAt: Date; endsAt: Date; minutes: number; slots: number[]; cost: number };

export type PlanInput = { days: PlanDay[]; work: PlanWork[]; dayCapMinutes?: number; /** busy items treated as moved (what-if) */ without?: Set<string> };

const MS = 60_000;

/** Every half hour that's free, numbered across the week; a candidate is a run of them. */
function gridOf(days: PlanDay[], without?: Set<string>) {
  const slots: { day: number; at: number }[] = [];
  for (const [d, day] of days.entries())
    for (const f of freeOf(day, without)) {
      const first = Math.ceil(f.startsAt.getTime() / (SLOT_MINUTES * MS)) * SLOT_MINUTES * MS;
      for (let t = first; t + SLOT_MINUTES * MS <= f.endsAt.getTime(); t += SLOT_MINUTES * MS) slots.push({ day: d, at: t });
    }
  const index = new Map(slots.map((s, i) => [s.at, i]));
  return { slots, index };
}

/** Days between two YYYY-MM-DD dates. */
const dayGap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Every session that could be placed: free the whole way, before the deadline, never on a sitting's own day. */
export function candidates(input: PlanInput): Candidate[] {
  const { slots, index } = gridOf(input.days, input.without);
  const out: Candidate[] = [];
  for (const w of input.work) {
    if (w.needMinutes <= 0) continue;
    const latestEnd = w.dueAt.getTime() - DUE_BUFFER_MINUTES * MS;
    for (const s of slots) {
      const day = input.days[s.day];
      if (w.sitting ? day.date >= w.dueDate : day.date > w.dueDate) continue;
      for (const len of SESSION_LENGTHS) {
        const end = s.at + len * MS;
        if (end > latestEnd) break;
        const run: number[] = [];
        for (let t = s.at; t < end; t += SLOT_MINUTES * MS) {
          const k = index.get(t);
          if (k === undefined || slots[k].day !== s.day) break;
          run.push(k);
        }
        if (run.length * SLOT_MINUTES !== len) break;
        out.push({
          key: `${w.id}@${s.at}+${len}`,
          work: w.id,
          date: day.date,
          startsAt: new Date(s.at),
          endsAt: new Date(end),
          minutes: len,
          slots: run,
          cost: costOf(day, w, s.at, end),
        });
      }
    }
  }
  return out;
}

/**
 * What a session costs (lower is better): outside the study hours, the night before it's due, and late in the evening all
 * cost a little; nothing here outweighs placing the work at all.
 */
function costOf(day: PlanDay, w: PlanWork, start: number, end: number) {
  const halfHours = (end - start) / (SLOT_MINUTES * MS);
  let cost = 0;
  const p = day.preferred;
  const inside = p ? start >= p.startsAt.getTime() && end <= p.endsAt.getTime() : true;
  if (!inside) cost += 2 * halfHours;
  const before = dayGap(day.date, w.dueDate);
  if (before <= 1) cost += 3 * halfHours; // the night before (or the day of a deadline)
  const hour = new Date(start).getUTCHours(); // only its rank matters: later starts cost a touch more
  cost += hour / 100;
  return cost;
}

/** How much one minute of a piece of work left unplaced weighs: every minute about the same (so the most work fits), sooner deadlines only breaking ties. */
export const shortWeight = (w: PlanWork, firstDate: string) => 100 + 5 / (1 + Math.max(0, dayGap(firstDate, w.dueDate)));

/** The problem in CPLEX LP format, for HiGHS. */
export function toLp(input: PlanInput, cands: Candidate[]) {
  const cap = input.dayCapMinutes ?? DAY_CAP_MINUTES;
  const first = input.days[0]?.date ?? "";
  const v = (i: number) => `y${i}`;
  const lines: string[] = ["Minimize", " obj:"];
  const terms: string[] = [];
  cands.forEach((c, i) => terms.push(`${c.cost.toFixed(4)} ${v(i)}`));
  input.work.forEach((w, j) => {
    if (w.needMinutes > 0) terms.push(`${shortWeight(w, first).toFixed(4)} s${j}`);
  });
  lines.push(...wrap(terms.length ? terms : ["0 dummy"]));
  lines.push("Subject To");
  let n = 0;
  // grouped in one pass each (pushing, never copying a list per candidate)
  const bySlot = new Map<number, number[]>();
  const byWorkDay = new Map<string, number[]>();
  const byWork = new Map<string, number[]>();
  const byDay = new Map<string, number[]>();
  cands.forEach((c, i) => {
    for (const k of c.slots) push(bySlot, k, i);
    push(byWorkDay, `${c.work}|${c.date}`, i);
    push(byWork, c.work, i);
    push(byDay, c.date, i);
  });
  // one session per half hour
  for (const ids of bySlot.values()) if (ids.length > 1) lines.push(` c${n++}: ${ids.map(v).join(" + ")} <= 1`);
  // one session a day for each piece of work
  for (const ids of byWorkDay.values()) if (ids.length > 1) lines.push(` c${n++}: ${ids.map(v).join(" + ")} <= 1`);
  // enough time for each piece, never much more than it needs
  input.work.forEach((w, j) => {
    if (w.needMinutes <= 0) return;
    const ids = byWork.get(w.id) ?? [];
    const sum = ids.map((i) => `${cands[i].minutes} ${v(i)}`);
    lines.push(` c${n++}: ${[...sum, `s${j}`].join(" + ")} >= ${w.needMinutes}`);
    if (sum.length) lines.push(` c${n++}: ${sum.join(" + ")} <= ${w.needMinutes + SLOT_MINUTES}`);
  });
  // a day's planned work stays under the cap
  for (const ids of byDay.values()) lines.push(` c${n++}: ${ids.map((i) => `${cands[i].minutes} ${v(i)}`).join(" + ")} <= ${cap}`);
  if (n === 0) lines.push(" c0: dummy >= 0");
  lines.push("Bounds");
  input.work.forEach((w, j) => {
    if (w.needMinutes > 0) lines.push(` s${j} >= 0`);
  });
  if (cands.length) {
    lines.push("Binary");
    for (let i = 0; i < cands.length; i += 20)
      lines.push(
        `  ${cands
          .slice(i, i + 20)
          .map((_, k) => v(i + k))
          .join(" ")}`,
      );
  }
  lines.push("End");
  return lines.join("\n");
}

function push<K>(m: Map<K, number[]>, k: K, i: number) {
  const list = m.get(k);
  if (list) list.push(i);
  else m.set(k, [i]);
}

/** LP lines are kept short; HiGHS reads a term per token. */
function wrap(tokens: string[]) {
  const out: string[] = [];
  let line = "";
  for (const t of tokens) {
    const next = line ? `${line} + ${t}` : `  ${t}`;
    if (next.length > 200) {
      out.push(line);
      line = `  + ${t}`;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export type Placed = Candidate & { title: string };
export type PlanResult = {
  placed: Placed[];
  /** Pieces of work that don't fully fit, with the minutes left over. */
  short: { work: string; title: string; minutes: number; dueAt: Date }[];
  /** True when the solver proved this is the best plan under the rules. */
  optimal: boolean;
};

/** Reads the chosen sessions back from the solver's column values. */
export function readPlan(input: PlanInput, cands: Candidate[], values: Record<string, number>, optimal: boolean): PlanResult {
  const placed = cands
    .map((c, i) => ({ c, on: (values[`y${i}`] ?? 0) > 0.5 }))
    .filter((x) => x.on)
    .map(({ c }) => ({ ...c, title: input.work.find((w) => w.id === c.work)!.title }))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  return { placed, short: shortfalls(input, placed), optimal };
}

export function shortfalls(input: PlanInput, placed: Pick<Candidate, "work" | "minutes">[]) {
  return input.work
    .map((w) => ({ w, got: placed.filter((p) => p.work === w.id).reduce((a, p) => a + p.minutes, 0) }))
    .filter(({ w, got }) => w.needMinutes > 0 && got < w.needMinutes)
    .map(({ w, got }) => ({ work: w.id, title: w.title, minutes: w.needMinutes - got, dueAt: w.dueAt }));
}

/**
 * Today's rule, kept as the yardstick the solver must beat: each piece in deadline order takes the first free stretch of
 * an hour or more each day, up to two hours, until it has its time.
 */
export function greedyPlan(input: PlanInput): PlanResult {
  const cap = input.dayCapMinutes ?? DAY_CAP_MINUTES;
  const all = candidates(input);
  const usedSlots = new Set<number>();
  const usedDay = new Map<string, number>();
  const placed: Placed[] = [];
  for (const w of [...input.work].sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())) {
    let left = w.needMinutes;
    for (const day of input.days) {
      if (left <= 0) break;
      const options = all
        .filter((c) => c.work === w.id && c.date === day.date && c.slots.every((k) => !usedSlots.has(k)))
        .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || b.minutes - a.minutes);
      const pick = options.find((c) => c.minutes <= Math.max(60, left + SLOT_MINUTES) && (usedDay.get(day.date) ?? 0) + c.minutes <= cap);
      if (!pick) continue;
      pick.slots.forEach((k) => usedSlots.add(k));
      usedDay.set(day.date, (usedDay.get(day.date) ?? 0) + pick.minutes);
      placed.push({ ...pick, title: w.title });
      left -= pick.minutes;
    }
  }
  placed.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  return { placed, short: shortfalls(input, placed), optimal: false };
}

/** The one rule that would have to give for everything to fit, worked out by trying each in turn. Facts only. */
export type Gives = { rule: "shift_moves"; busy: Busy } | { rule: "longer_days"; dayCapMinutes: number } | { rule: "nothing_fits"; minutes: number };

/**
 * When a week doesn't fit: try moving one shift (nearest the work that's short first, at most `tries`), then letting a day
 * hold more planned work. Returns the first change that places everything, or that nothing single does. `base` is the plan
 * already solved (never solved twice); `solve` gives null once the time for the whole plan is used up, and then nothing is
 * said about what gives rather than a guess.
 */
export async function whatGives(input: PlanInput, base: PlanResult, solve: (i: PlanInput) => Promise<PlanResult | null>, tries = 4): Promise<Gives | null> {
  if (!base.short.length) return null;
  const firstDue = Math.min(...base.short.map((s) => s.dueAt.getTime()));
  const shifts = input.days
    .flatMap((d) => d.busy)
    .filter((b) => b.kind === "shift" && b.startsAt.getTime() < firstDue)
    .sort((a, b) => Math.abs(firstDue - a.startsAt.getTime()) - Math.abs(firstDue - b.startsAt.getTime()))
    .slice(0, tries);
  for (const shift of shifts) {
    const r = await solve({ ...input, without: new Set([...(input.without ?? []), shift.id]) });
    if (!r) return null;
    if (!r.short.length) return { rule: "shift_moves", busy: shift };
  }
  const bigger = (input.dayCapMinutes ?? DAY_CAP_MINUTES) + 120;
  const r = await solve({ ...input, dayCapMinutes: bigger });
  if (!r) return null;
  if (!r.short.length) return { rule: "longer_days", dayCapMinutes: bigger };
  return { rule: "nothing_fits", minutes: base.short.reduce((a, s) => a + s.minutes, 0) };
}
