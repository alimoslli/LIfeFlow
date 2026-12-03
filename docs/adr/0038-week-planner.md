# ADR 0038: The week planner ("Plan my week")

Date: 2026-12-03. Status: built behind a switch (`PLAN_MY_WEEK=on`), held for the COO's review.

## Context
The owner (2026-12-02): LifeFlow can't be "just an OpenAI API"; what people pay for has to be what our code does. He said yes
to step 1 of `docs/backlog/2026-12-02-our-own-brain.md` on 2026-12-03 through the COO: our code decides the week's plan from
the person's real records, the skyling only words it, every placement has Undo, nothing about money, and nothing moves
without the person's tap.

## Decision
- One planning module, `src/server/services/planner/`:
  - `model.ts` (pure): candidate sessions and the problem as a 0-1 integer program, the plan read back, which one rule gives,
    and today's first-free-slot rule as the yardstick.
  - `solve.ts`: HiGHS through the `highs` package.
  - `week.ts`: the person's week in, a plan out (read only), and booking a yes.
- **The rules.**
  - No session overlaps another, a class, a shift, an event, a timed exam, or the 8 hours of rest after a night shift.
  - A piece of work gets at most one session a day; a session is 60 to 120 minutes on the half hour.
  - A session ends an hour before its deadline; an exam or quiz is never studied for on its own day.
  - A day holds at most 4 hours of planned work.
  - Each piece gets its estimated time, or the shortfall is counted.
- **What it prefers**, as small costs that never outweigh placing work: the person's own study hours, not the night before,
  not late.
- **Which rule gives**, when not everything fits. Re-solve with one shift moved (the four nearest the first short deadline),
  then with 6-hour days. Say the first change that fits everything, or that no single change does.
- **The solver is HiGHS** (MIT, WebAssembly, `highs@1.15.4` pinned).
  - Timed trial (`scripts/dev/planner-trial.ts`): a 15-item student week, 0.7 s on a cold start including loading the solver,
    0.35 s warm, proven optimal.
  - OR-Tools CP-SAT would need a separate Python function; the trial met the 1-second target without it.
- **How long work takes** is a starting estimate by kind until ADR 0023's learned model "how long their work really takes"
  exists: exam 3 h; project or big written work 4 h; assignment or lab 2 h; quiz, reading, discussion or other 1 h. Study
  already booked for the same work counts against it.
- **The skyling.**
  - `plan_my_week` (read only) and `book_week_plan` are in the calendar group, with the `week-plan` skill.
  - `book_week_plan` always asks for Confirm, even with autonomy on. Undo comes from the chat's Undo, because it is in
    `UNDOABLE_TOOLS`.
  - Each booked session is checked again: the work is theirs and open, the time is in this week and still free, and the
    title comes from their record.

## Done means (from the plan), and the proof
- It beats today's first-free-slot rule (`tests/unit/planner.test.ts`, 20 seeded student weeks): never less work covered, no
  clashes, fewer late starts overall.
- It is tested on tight weeks (which shift would move, longer days), impossible weeks (nothing fits) and night-shift weeks
  (rest kept free). `tests/integration/plan-week.test.ts` covers real records, booking, a session whose time was taken since,
  and someone else's work.

## Not yet
- The first surface, a "Plan my week" button in the Sunday look and on the skyling's page, needs the owner's yes on a
  picture.
- Not built yet: to-dos with a length, days the person keeps free, and the learned lengths and study times (ADR 0023,
  step 2 of the plan).
