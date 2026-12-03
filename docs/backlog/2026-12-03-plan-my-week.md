# Plan my week: what "done" means (owner's yes, 2026-12-03)

Decision record: `docs/adr/0038-week-planner.md`. Step 1 of `docs/backlog/2026-12-02-our-own-brain.md`.

## Behaviour
- "Plan my week" in the chat (or on Today's bar) lays out work sessions for the next 7 days from the person's real records:
  - their classes, shifts, events and timed exams;
  - the 8 hours of rest after a night shift;
  - the work due in the next 7 days (assignments, exams, quizzes, projects).
- The skyling says the plan by day, what doesn't fit and the one change that would make it fit. It offers to book; booking
  needs their Confirm and comes back with Undo.
- Our code picks every time; the skyling only words it and never moves one.

## Edge cases
- **Nothing due:** one line saying so.
- **A week that can't hold the work:**
  - the minutes short are said per piece;
  - "Everything fits if the Tuesday 5 PM shift moves", or "with longer days", or that no single change does it.
- **Study already booked** for a piece counts; enough booked means nothing more is planned for it.
- **Time taken since the plan:** that session is skipped at booking and said.
- **Someone else's work id:** refused.

## Out of scope (for now)
- A new screen or a button on Today or the Sunday look (needs the owner's yes on a picture).
- To-dos without a length.
- Learned lengths and study times.
- Money, of any kind.

## Switch
`PLAN_MY_WEEK=on`. Without it both tools answer "isn't available yet".
