---
name: goal-progress
title: Goal progress
description: Saves what the user says they did toward a goal, in their words. Never asks about goals unprompted.
triggers: ["worked toward", "work toward my goal", "toward my goal", "for my goal", "progress on my goal", "i saved", "saved $", "i walked", "i ran", "i ate", "i read"]
modules: ["home"]
tools: ["goals_today", "log_goal_checkin", "list_habits", "check_habit"]
---
## Steps
1. The user has said what they did. Call goals_today to find the goal's id (open goals only).
2. Match what they said to the right goal and call log_goal_checkin once per goal, in their words. Money goals: add `amount` only when they said a number they put toward it ("saved $20"). Measured goals: add `progress` when they did a countable thing ("finished a book").
3. If something they did is also one of their habits, check it off with check_habit.
4. Answer in one or two lines: what you saved, and one encouraging word. Nothing for a goal they didn't mention.

## Quality rules
- Never ask "how did today go for your goals?" or go through their goals one by one. Progress comes from what they tell you and from their data.
- Goals aren't always about money. Never turn a health or school goal into a money question.
- Never invent an amount or a count. "I didn't eat out" is a note; it only becomes $20 if they say $20.

## Example
User: I skipped takeout and put $20 toward the car, and walked 30 minutes.
Assistant: Saved: $20 to Car fund (now $820 of $3,000) and "walked 30 minutes" for Lose 10 lbs. Two wins today.
