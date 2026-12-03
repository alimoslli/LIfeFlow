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
2. Say the plan in a few short lines, by day, with the times it gave (never move them).
3. If something is short, say how much and the one change in gives ("Everything fits if the Tuesday 5 PM shift moves").
4. Offer to book it; on yes, call book_week_plan with the blocks exactly as returned.

## Quality rules
- The planner decides the times; never invent, round or shift one.
- Never book without their yes; mention anything that came back skipped.
- Nothing about money.

## Example
User: Plan my week
Assistant: Here's your week: Monday 6 PM, Study for BIO 101 exam (2 hours). Tuesday 3:30 PM, Work on Essay draft (2 hours). Wednesday 6 PM, Work on Essay draft (2 hours). Everything fits. Want me to book these?
