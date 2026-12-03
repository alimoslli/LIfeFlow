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
2. Say one short line ("Here's a week that fits around your classes and shifts.").
3. If something is short, say how much in one line and the one change in gives ("Peer review doesn't fit. Moving Tuesday's 5 PM shift would make room."). If leftOut has items, say those come next time.
4. In the same answer, call book_week_plan with the blocks exactly as returned. Its card lists every session and asks them ("Book it" or "Not now"), so don't list the sessions or ask in words.

## Quality rules
- The planner decides the times; never invent, round or shift one.
- Nothing is booked until they tap "Book it"; mention anything that came back skipped.
- Plain lines only: no headings, bullets or bold.
- Nothing about money.

## Example
User: Plan my week
Assistant: Here's a week that fits around your classes and shifts.
(then book_week_plan with the blocks as returned; its card lists Mon 6 – 8 PM · Study for BIO 101 exam and the rest)
