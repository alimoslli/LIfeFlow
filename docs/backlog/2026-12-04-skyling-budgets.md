# Budgets through the skyling (no Budget page)

Owner, 2026-12-04, through the COO: "yes for all", after "for 5, yes, we need the budgeting" and "we still need an app that helps you budget". The plan he agreed: you set a limit by telling the skyling ("keep food under $300 a month"), it warns you before you go over, it helps you save, and the fix is one tap with Undo. There is still no Budget page (owner, 2026-11-10).

## What is there today (2026-12-04)

- `budgets` rows are one month each (`month`, `limit_cents`, unique per user, month and category). Nothing carries a limit into the next month, so "under $300 a month" quietly stops on the 1st.
- Tools: `set_budget` (this month only), `budget_status`, `budget_check`, `suggest_budgets`, `apply_budget_plan`. Nothing removes a limit. All are behind the Money lock (`MONEY_TOOLS`).
- Warnings: `budgetWarnings` (forecast.ts) feeds Money's heads-ups, the briefing and `budget_check`. The only proactive detector is `spendingPace`: a category's week against its usual week, not against the limit.
- The fix: the `shift_budget` action moves room between two limits on "Do it", with Undo. It writes this month's rows.
- Where it went (Money, one tap deeper) shows each top category's spend, with no limit.

## What done means

### 1. A limit is set, changed and removed by a sentence

- "Keep food under 300", "eating out 150 a month", "خلي الأكل تحت ٣٠٠" all save a **standing monthly limit** for that category: this month and every month after, until it is changed or removed.
- The category comes only from the person's own categories through `resolveCategory`/`matchCategory` (never a guess). An unknown name saves nothing and returns the real list.
- Changing is the same sentence with a new amount. The tool says what it was before ("Food: $300 a month, was $250").
- Removing ("stop the food limit", "no more limit on shopping") ends it from this month on. Earlier months keep what they had.
- "What are my limits" answers from the records: each limit, spent this month, what's left and the days left. All numbers come from our code.
- Tools are chat-only and behind the Money lock. Voice keeps saying budgets are easier in the chat: the voice tool list is full (21 of 21) and a test forbids `set_budget` on calls.
- Arabic works because the model passes the category and amount to the tool. The skill's evals include Arabic prompts.

### 2. Where a limit is seen, without a page

- **Where it went** (Money, one tap deeper): a category with a limit reads "$212 of $300" in place of the bare amount, plainly. No percent, no bar, no slider. *This changes how a screen looks: a picture goes to the COO for the owner's yes before it ships.*
- **Money's heads-ups** keep showing a limit that is over or heading over (they already do; now they keep working in later months).
- In the chat: "what are my limits".
- Not in "What <name> knows": that page is memories, and limits are money (they'd show under the Money lock rules there too). Kept out to keep it simple.

### 3. Warned before, not after

- New detector `budgetPace` (facts only):
  - **heading over**: from day 5 of the month, the pace of this month's real spending in that category passes the limit before the month ends (`budgetPace`'s projection above 105% of it). The projection is `limitPace` (planning.ts): spent plus the day-to-day rate for the days left, where that rate leaves out purchases of a tracked bill (rent on day 6 is not a pace) and any single purchase over 40% of the limit. Facts: category, limit, spent, left (can be 0), days left, projected over. At most once per limit per week (key `budget_pace:<category>:<week start>`).
  - **over**: spent passed the limit. Facts: category, limit, spent, over by, days left. Once per limit per month (key `budget_over:<category>:<month>`), and the heading-over one stops for that limit that month.
- Wording in `lib/jarvis-voice.ts`, no guilt words ("slipping", "blew", "missed"), the amount left and the days left named: "Food is on pace to pass $300 this month. $88 left for 12 days."
- Priority 76 (heading over) and 78 (over), so the note is pushed (pushes take 75 and up).
- Topic `money`: under the Money lock the push says only "Money heads-up" (`pushText`), nothing on the lock screen.
- Runs with the existing money runs (midday and after a bank sync), like `spendingPace`.

### 4. The fix: one tap, with Undo

- When another limit has room this month, the card offers to move it: "Move $40 from Shopping to Food this month?" (`shift_budget`: only on "Do it", the card states the exact amount, Undo puts both back).
- "Room" is what that limit will really have left: its limit less its projected spend for the month, never below what it has already spent.
- The move is **this month only**: the standing limits stay as they were for next month.
- With no room anywhere, the card opens the chat with the question typed (as today), never a made-up fix.
- "Do it" works the room out again by the same rule (`limitRoom`) and refuses if it's no longer there, refuses a card from another month, and locks the message row so two taps move it once.
- It never moves real money and never touches a bank.
- Set, change or remove only when the person asked for that limit in the conversation (tool rules and the skill, `tests/unit/budget-limits-policy.test.ts`); every save says the limit carries on every month.

### 5. Numbers

- All from our code: `budgetStatus`/`budgetPace`. The model only words them.
- Spending counts what `netSpendingByCategory` counts today: expenses less refunds, pending charges included, transfers out (so moves between their own accounts never count). Income is never counted, so it can't make room before it lands.

## Edge cases

- A new month with no rows of its own reads the standing limits carried from the last month that had them.
- A limit is never deleted: ending one writes a removed row (`removeBudget`), so an earlier carry can't come back. The unused delete and form actions are gone, and a budget can't be moved to the trash.
- Removing a limit in a month where it was only carried writes a "removed" row for that month, so it stops from then on.
- A move this month on a carried limit writes this month's row with the moved amount and keeps the standing amount for later months.
- A limit on a parent category counts its subcategories (as today).
- A category deleted by the person deletes its limits (cascade, as today).
- Under 5 days into a month: no heading-over warning (too little to go on), but "over" still fires.
- A limit of $0 is allowed ("no takeout this month"): any spending is over.
- The Money lock is on: tools refuse, pushes say only "Money heads-up", Today shows none of it.

## Out of scope

- A Budget page, bars, percentages or sliders on the main view.
- Weekly or yearly limits (monthly only).
- Setting limits by voice (chat only for now, see 1).
- Counting money sent to people (Zelle, Venmo) in a category: transfers stay out, as today.
- Moving real money, rounding up, auto-saving.

## Build order

1. Migration `0093_budget_carry` (`when` 1801200000000): `budgets.carry_cents` (what carries into later months, null = nothing) and `budgets.removed`. Only a limit set for the current month carries on (and only where the category has no carry yet); older one-month rows stay in their month (QA money review, 2026-12-04).
2. `effectiveBudgets` (planning.ts): for a month, its own row, else the last earlier row's carry. `budgetStatus` and every reader use it. `setStandingLimit`, `removeLimit`, `setMonthLimit` (the move).
3. Tools: `set_budget` standing with what it was, new `remove_budget`, `budget_status` as "what are my limits". Skill and evals (English and Arabic).
4. Detector `budgetPace` with the move, wording, tests.
5. Where it went: "$212 of $300", after the picture's yes.
