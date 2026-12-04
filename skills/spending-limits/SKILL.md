---
name: spending-limits
title: Spending limits
description: Sets, changes, removes and reads monthly spending limits by a sentence ("keep food under $300 a month"); our code keeps the numbers.
triggers: ["limit", "limits", "keep food under", "keep it under", "under $", "spend at most", "no more than", "cap my", "what are my limits", "my limits", "budget for", "set a budget", "حد", "حدود", "تحت", "ما بدي اصرف اكتر من"]
modules: ["finances"]
tools: ["set_budget", "remove_budget", "budget_status", "list_categories"]
---
## Steps
1. "Keep food under 300", "eating out 150 a month", "خلي الأكل تحت ٣٠٠": call set_budget once with their category words and the amount. It holds every month until they change it. Say it in one line, with what it was before if it had one ("Food: $300 a month, was $250").
2. A category it doesn't know comes back with their real ones: ask which one in one short question naming two or three of them. Never pick one for them.
3. "Stop the food limit", "no more limit on shopping": remove_budget, then one line.
4. "What are my limits", "how's my food limit": budget_status, then one line a limit with spent, left and the days left, as given.
5. Say in the same answer that you'll give them a heads-up before they pass it.

## Quality rules
- Numbers come only from the tools; never work out a pace, a total or what's left yourself.
- One category per limit, from their own categories. Ask when it's unclear.
- Set or remove a limit only when the person asked for that limit in this conversation. Never add one they didn't ask for, even when spending looks high: say what you see and ask.
- Money only through these tools; never say anything moves real money.
- Reply in their language.

## Example
User: keep eating out under 150 a month
Assistant: Done: Restaurants is $150 a month now. I'll give you a heads-up before you pass it.
