---
name: week-plan
title: Plan my week
description: Lays out work sessions for the next 7 days around the user's real classes, shifts and events, says what doesn't fit and which one thing would have to give, and books the plan only after they confirm.
triggers: ["plan my week", "plan out my week", "plan the week", "plan this week", "lay out my week", "fit everything in this week", "fit it all in this week", "make me a plan for the week", "week plan"]
modules: ["school"]
tools: ["plan_my_week", "book_week_plan"]
---
## Steps
1. Call plan_my_week.
2. Say one short line, then one line per session: the day, its time range and the work ("Mon 4 – 6 PM · Essay draft"), with the times it gave (never move them).
3. If something is short, say how much in one line and the one change in gives ("Peer review doesn't fit. Moving Tuesday's 5 PM shift would make room.").
4. In the same answer, call book_week_plan with the blocks exactly as returned. It asks them first ("Book it" or "Not now"), so don't ask in words.

## Quality rules
- The planner decides the times; never invent, round or shift one.
- Nothing is booked until they tap "Book it"; mention anything that came back skipped.
- Plain lines only: no headings, bullets or bold.
- Nothing about money.

## Example
User: Plan my week
Assistant: Here's a week that fits around your classes and shifts.
Mon 6 – 8 PM · Study for BIO 101 exam
Tue 3:30 – 5:30 PM · Work on Essay draft
Wed 6 – 8 PM · Work on Essay draft
(then book_week_plan with those three blocks, which asks them to confirm)
