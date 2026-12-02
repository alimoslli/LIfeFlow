# Root simplification audit (2026-12-02)

For the owner, through the COO. Read-only: nothing in the product was changed. No AI was called.

The owner's words: "Sometimes I feel we can fix things in the actual infrastructure of the app to make it easier to understand", and "prioritizing and simplifying and getting exactly what a user wants from our app as soon as possible."

**What I read:** CLAUDE.md, `docs/vision.md` (section 15), `docs/plan-v2.md`, `docs/PLAN.md` sections 2 to 4, the three newest research reports (2026-11-16, 2026-11-30, 2026-12-01), every page under `src/app/(app)/`, `src/lib/app-routes.ts`, `(app)/everything-data.ts`, `settings/doors-data.ts`, `components/shell/section-nav.tsx`, `next.config.ts` redirects, the schema (`src/server/db/schema.ts`), the services list, the tool list (128 tools) and the proactive runs.

**The person:** a college student who also works and has bills. Research (2026-11-16) says the one question they open the app with is "What do I have to do next, and what is due tonight or tomorrow?"

**The pattern behind most findings:** the app joins things well when it reads them. The agenda merges events, shifts, assignments and to-dos, and the line shows everything. But where things are written, kept and listed, each source got its own table, its own page and its own words. So the same kind of thing lives in two or three places that a person must tell apart, and the team keeps patching the places where they disagree. The fixes below move the join to the root: one list, one name, one truth, and the difference becomes a property.

Effort is in builder days and includes tests. "Owner's yes" follows CLAUDE.md: any change to how something works or looks needs it.

---

## Ranked findings (most confusion removed per day of work first)

### 1. Stop the daily "How did today go for your goals?" check-in (do first)

- **What confuses a person:** "Every evening it asks how I worked on my goals, and the Goals page asks it again, like homework about my homework."
- **Root cause:** the owner decided on 2026-11-06 (vision 15, item 11): "No daily 'how did you work toward your goals?' prompt. Progress comes from the data." The code still has it in three places:
  - the evening detector `goalCheckin` in `src/server/services/proactive/detectors.ts` (in `RUNS.evening`), worded as `goal_checkin` in `src/lib/jarvis-voice.ts` ("How did today go for your goals?");
  - the card `GoalCheckin` ("How did you work toward your goals today?") on Goals, `src/app/(app)/goals/personal-goals.tsx`, rendered by `goals/page.tsx`;
  - two tools, `goals_today` and `log_goal_checkin`, in `src/server/jarvis/tools/personal-goals.ts`, on the `goal_checkins` table (`services/goal-checkins.ts`).
- **Root fix:** take `goalCheckin` out of `RUNS`, remove the card and the two tools. Keep the table and its rows (export and deletion still cover them) until the owner says they can go.
- **What it removes:** one push a day, one card, two tools, one thing the person is asked to type.
- **Risk:** low. Someone who liked logging can still tell the skyling ("I ran 3 miles"), and `update_personal_goal` saves progress.
- **Effort:** 0.5 day.
- **Owner's yes:** yes (it removes a feature), but it only carries out his own 2026-11-06 decision.

### 2. One "what's due" list (do first)

- **What confuses a person:** "I told it 'study for the Bio quiz Thursday' and it's on To-dos but not on my Bio class; my Canvas homework is on School but not on To-dos. Where do I look for what's due?"
- **Root cause:** "something due" lives in three tables with three done flags, and each page reads only one:
  - `tasks` (with an optional `courseId`), listed only by To-dos (`src/app/(app)/tasks/page.tsx`, `listTasks`) and counted by the To-dos door (`openTaskCount` in `services/tasks.ts`);
  - `assignments` (course required), listed only by School's Due and a class's page (`school/page.tsx`, `school/courses/[id]/page.tsx`, `listAssignments`);
  - `calendar_events.done_at` (a delivery "due", owner 2026-11-18), on neither list.
  The agenda (`getAgenda` in `services/calendar.ts`) already reads tasks and assignments together, and Today's note (`lib/next-up.ts`) uses it. The lists never got that join. A to-do can also take a "Project", a second way to group school work that a student reads as the same as a class.
- **Root fix, step 1 (reads only, no migration):** one service, `dueItems(scope, { courseId?, from, to, done? })`, built on the agenda's join. To-dos shows everything due (class work tagged with its class); a class's page and School's Due show its assignments and its to-dos; the To-dos door counts both. Ticking works as today, by origin. Drop "Project" from the to-do form (a class or nothing); keep the column.
  **Step 2 (later, its own yes):** assignments become to-dos with a `course` and a `kind` (assignment, exam, quiz), so one table and one done flag carry all of it.
- **What it removes:** the question "is it a to-do or an assignment?"; two lists that disagree; a count that leaves out homework; the Project field.
- **Risk:** low for step 1 (reads only). Step 2 touches Canvas sync, dedupe keys, stars (`assignment:`) and grades, so it is medium.
- **Effort:** step 1, 2 to 3 days; step 2, 4 to 6 days.
- **Owner's yes:** yes (what the pages show changes).

### 3. One map of places: one name per place, everywhere (do first)

- **What confuses a person:** "The door says Calendar, the page and the tab say Plan, the chat's link says Plan. The skyling linked me to 'What I remember', but Settings calls it 'What Ray knows'."
- **Root cause:** a place's name and address are written in four lists that drift apart:
  - `NAMES` in `src/lib/app-routes.ts` (the names chat links use) still has places that are gone or renamed: "Wealth", "Inbox", "Rules", "Milestones", "Plan", "What I remember";
  - the pills in `components/shell/section-nav.tsx` ("Calendar", "Classes", "Activity", "Profile");
  - the doors in `(app)/everything-data.ts` and `settings/doors-data.ts` ("Calendar", "What Ray knows", "Connected");
  - each page's `metadata.title` ("Plan", "Skyling", "Classes").
  The addresses follow the old code split, not the names: Health is `/habits` (and habits are on Goals), Updates is `/jarvis/says`, Calendar is both `/plan` (week) and `/calendar` (month), Money is `/money` with its parts under `/finances/*`, and `/settings/memory` redirects to `/jarvis/memory`, which redirects again to `/jarvis/profile#memory` (`next.config.ts`).
- **Root fix:** one registry of places (address, name, icon, which tab or door it sits under, its one status line) in `src/lib/places.ts`. Chat links, pills, doors, the phone's top bar titles and page titles all read it. Give places addresses that match their names (`/health`, `/updates`, `/calendar` for both views, `/money/bills`), with the old ones redirecting in one hop. A test fails when two lists name the same address differently.
- **What it removes:** four lists, six stale names, a double redirect, and every "which one is it?" between a door and its page.
- **Risk:** low. Old links keep working by redirect; e2e specs that look for titles need updating.
- **Effort:** 1.5 days.
- **Owner's yes:** the registry is engineering; the visible renames (Plan to Calendar, the chat's link names) need a quick yes.

### 4. Budgets: a concept with no home

- **What confuses a person:** "It says I'm over my Food budget and offers to move money from Fun. I never made a budget and can't find one anywhere."
- **Root cause:** the Budget page was removed (owner, 2026-11-10; `finances/budgets/page.tsx` now redirects), but the concept stayed underneath:
  - the `budgets` table;
  - five tools (`set_budget`, `budget_status`, `budget_check`, `suggest_budgets`, `apply_budget_plan`);
  - the `shift_budget` action on proactive messages (`services/proactive/respond.ts`, `detectors.ts` reads `budgetStatus`);
  - Today's chip "Review my spending this month against my budgets" (`_today/day-plan.tsx`);
  - chat suggestions "Move money between budgets" (`components/jarvis/suggestions.ts`).
  `docs/plan-v2.md` already says no "safe to spend" or daily allowance; Money runs on Available now and usual spending (`typicalDailySpend`).
- **Root fix:** cut before you add. Heads-ups about spending speak in usual spending ("Food is $60 above a usual month"), never against a budget. Remove the five tools, the `shift_budget` action, the chip and the suggestions. Keep the table and rows for export until the owner says delete.
- **What it removes:** a hidden concept, 5 tools, 1 money action, 2 prompts.
- **Risk:** low to medium. The spending-pace heads-up must be re-tested so it still fires on real overspending.
- **Effort:** 1.5 days.
- **Owner's yes:** yes (removes a feature). The other choice, giving budgets a home, would add a page, which plan-v2 says not to do.

### 5. The skyling in one place

- **What confuses a person:** "My skyling has a tab, a 'Ray' door in More, a 'Ray' door in Settings, a 'What Ray knows' door in Settings and an 'Updates' door. Which one changes how it talks, and which shows what it told me?"
- **Root cause:** the skyling was split by code module, not by need:
  - the tab `/jarvis` (the chat and its cloud);
  - `/jarvis/profile` (status, memory, and four tiles that send you back into Settings), reached from More (`everything-data.ts`);
  - `/settings/jarvis` (name, look, how it talks), reached from Settings (`settings/doors-data.ts`) and from the cog on Updates;
  - "What Ray knows" in Settings, which redirects into the profile page;
  - `/jarvis/says` (Updates, plus what it filed from email), reached from More.
  On a laptop the same split shows as three pills: Chat, Updates, Profile.
- **Root fix:** the tab is the skyling's one place. Its header opens one sheet, "About Ray", holding who it is (name, look, how it talks), what it knows, and what it noticed and filed (today's Updates). More loses the "Ray" and "Updates" doors (Updates keeps its unread count on the tab's badge). Settings loses "Ray" and "What Ray knows". Old addresses redirect.
- **What it removes:** 2 pages, 4 doors, 2 laptop pills, and a loop of links between Settings and the profile.
- **Risk:** low to medium. `isChatPage`'s no-prefetch rule and the chat session's tests must stay green with a sheet on the chat page.
- **Effort:** 2 to 3 days.
- **Owner's yes:** yes (how it looks, and a picture first).

### 6. Work fills itself from what is connected

- **What confuses a person:** "My bank shows my Target paycheck, but Work says 'Pay that came in: nothing' until I type it. My shifts are in Google Calendar, but Work lists them as 'client work' and counts no hours."
- **Root cause:** work data has its own tables that connections never write:
  - `paychecks` are created only by the Work form, the chat (`add_paycheck`) and a pay stub filed from email (`services/inbox/index.ts`). A bank deposit from the employer never becomes one, though `paychecks.transaction_id` exists to link them;
  - `work_shifts` come from typing, a schedule photo or `set_up_schedule`; a synced calendar never writes one. Work's page shows calendar events of kind `work` in a separate "client work" list (`work/page.tsx`, `clientWork`), and `workTodayLine` (`services/next-up.ts`) and hours read shifts only.
  CLAUDE.md says "never ask the user to log or type money in".
- **Root fix:** Work reads, it doesn't ask. "Pay that came in" is bank deposits that match a job's name (the same matching Money uses), each one shown once whether or not a paycheck row exists; a typed paycheck only adds hours and gross pay to its deposit. A connected calendar event the person confirms once as "this is my Target shift" (by title) is read as a shift from then on: it counts in hours, "Work today" and stars. Client work for a side business stays as it is.
- **What it removes:** typing paychecks the bank already has; two lists for one kind of work time; Work and Money disagreeing about pay.
- **Risk:** medium. Matching must never call a transfer or a Zelle "pay" (the own-moves rules in `services/finance/own-moves.ts` apply), and pay is shown, never predicted (hourly pay stays unpredicted).
- **Effort:** 3 to 4 days.
- **Owner's yes:** yes.

### 7. Bills: one truth, not three to reconcile

- **What confuses a person:** "Bills shows a list, then 'Found in your bank: Confirm' with the same Netflix, and email asks 'Same bill?'. Isn't the app supposed to know?"
- **Root cause:** a bill can come from three places that must be matched by name:
  - `recurring_items` rows (typed, from chat, or saved from a detection);
  - bank series found live (`suggestRecurring`, `bankSeries` in `services/finance/planning.ts`), shown as "Found in your bank" with a Confirm button (`finances/bills/page.tsx`);
  - bills filed from email (`services/inbox/index.ts`), which ask "Same bill?" when they can't tell.
  PLAN section 3 lists the patches: "Bills counts found charges ... so it agrees with Money", and the open fix "money totals vs forgiving name matching".
- **Root fix:** the bank's repeating charges are the bills by default, with nothing to confirm. `recurring_items` keeps only what the person changed or the bank can't see: a rename, "this isn't a bill", a usage note, a trial date, or a bill paid in cash or by a card that isn't connected. Email adds dates and amounts to an existing bill and asks only when there is no bank match at all. Every total (Today, Money, Bills, the 30 days) reads one `billsFor(scope, range)`.
- **What it removes:** the Confirm step, the second list on Bills, most "Same bill?" questions, and the name-matching patches.
- **Risk:** medium. A wrong series becomes a bill without a tap, so the "not a bill" control must be one tap on every bill, and person-to-person payments stay out (`personPaymentApp`).
- **Effort:** 3 to 4 days.
- **Owner's yes:** yes.

### 8. One way the skyling notices things

- **What confuses a person:** "The note, the clouds, Updates, the morning brief and a push all tell me things. Some are the same thing worded differently, some are only in one place, and I can't tell which one I'm meant to read."
- **Root cause:** the noticing grew in layers, each with its own shape and its own words for how serious it is:
  - stored messages: `jarvis_messages`, written by 30 detectors in `services/proactive/detectors.ts`, worded in `lib/jarvis-voice.ts` (43 kinds), shown in Updates and pushed;
  - the briefing: `src/server/briefing/` (its own `Insight` type, tones "attention / heads-up / good");
  - `services/sky-insights.ts` + `lib/sky-insights.ts` (`SkyInsight`, weather "clear / grey / storm"), mixing live briefing rules with stored messages;
  - `services/insights.ts` + `lib/insights.ts` (another `Insight` type, tones "tip / heads_up / storm") with `insights/sky.ts` wrapping the sky list again;
  - `services/insight-facts.ts` + `lib/insight-clouds.ts` (`InsightFact`), `services/cloud-facts.ts` + `lib/idea-clouds.ts` (`IdeaCloud`, weather "tip / heads-up / storm");
  - Today's note (`lib/next-up.ts`, `lib/sky-note.ts`, a fifth tone set) and the morning brief line;
  - `services/ideas.ts`, used only by tests since the Ideas page was redirected.
  About 2,700 lines. Today's page calls `getBriefing`, `skyInsights`, `nextUpNote`, `morningBriefLine`, `workTodayLine`, `ideaClouds` and `runProactive` to choose one line and a few clouds. Each new idea must pick a layer, and "don't say it twice" is checked by hand between them (`noteId`, `said`, `topics`).
- **Root fix:** one noticing pipeline and one shape. Every detector and live rule returns a `Notice` (fact, why, one step, source, tone from one set of three, when it matters, money flag). Each surface is a filter over that one list: the note takes the next real thing in 24 hours, the clouds take the top ideas, Updates is what was stored, a push is a stored notice that passes the push rules. Dedupe happens once, by key. Delete `services/ideas.ts`.
- **What it removes:** 4 of 5 tone vocabularies, 3 duplicate types, most of the "don't repeat the note" code, and the question of where new noticing goes.
- **Risk:** medium to high: many tests (cloud contrast, sky insights, next-up, proactive engine) pin today's behaviour. Do it behind tests that compare old and new output on the situation library first.
- **Effort:** 6 to 8 days.
- **Owner's yes:** not for the plumbing if every surface says the same as today; yes before any surface changes.

### 9. One kind of goal, with a measure

- **What confuses a person:** "To add a goal I get two forms, one for money and one for everything else. Habits are a separate section, 'Done' is milestones, and the things I promised tonight aren't anywhere."
- **Root cause:** what vision 15, item 11 calls "one list for everything" is six tables: `personal_goals`, `financial_goals` (+ `goal_contributions`), `habits` (+ `habit_checks`, including money habits "save" and "no_spend"), `goal_checkins`, `life_milestones`, `promises`. The Goals page stitches them together (`goals/page.tsx`): the "Add a goal" sheet shows `NewPersonalGoal` and `NewMoneyGoal` one after the other, so the person classifies, which the vision says never to ask. The skyling has two tool sets (`create_goal` vs `create_personal_goal`). Promises have no list at all.
- **Root fix:** one goal record with a measure: done or not, a number (12 books), money (linked to an account, behind the Money lock), or a rhythm (a habit, with its checks). Added by one sentence, or one form whose fields follow what was typed. Milestones stay as "Done" (reached goals plus the life story). Promises stay their own small thing (tonight, kept by the person's answer), but get one line on Goals ("You said you'd ...") so they are findable.
- **What it removes:** the second form, a classification step, two parallel tool sets, and the habits/goals split.
- **Risk:** medium to high: a data migration across money and non-money goals, the Money lock, stars and suns (`goal:`, `money-goal:`), and the export.
- **Effort:** 5 to 7 days.
- **Owner's yes:** yes.

### 10. Use the Canvas calendar a student already follows in Google

- **What confuses a person:** "Setup asks me to find a 'Calendar Feed link' in Canvas, but my Canvas is already in my Google Calendar, which I just connected."
- **Root cause:** Google's followed calendars are read only for days off (`syncFollowedDaysOff`, `CALENDAR_LIST_SCOPE` in `integrations/google.ts`, owner 2026-11-18: "nothing else from those calendars reaches the sky"). So a Canvas feed a student subscribed to in Google is ignored, and setup (`_today/setup-today.tsx`) asks for the link by hand.
- **Root fix:** when a followed Google calendar is a Canvas feed (its name or event links point at the school's Canvas), offer one tap: "Your Canvas is in Google. Use it?" Its events then come in as they would from the Calendar Feed link; `calendar-merge.ts` already keeps one copy when both arrive.
- **What it removes:** the hardest setup step for the students who already did this, and a second Canvas connection.
- **Risk:** low to medium: it widens what is read from followed calendars, so it needs the privacy page and the Google card to say so.
- **Effort:** 2 days.
- **Owner's yes:** yes (he limited followed calendars to days off).

---

## Five things NOT to change (they already work)

1. **Today's note is the next real thing in the next 24 hours** (`lib/next-up.ts`, `services/next-up.ts`). It answers the student's one question, follows research rule 2 (2026-11-16), and the testers' "answered what I came for" went from 25 to 29 of 48 looks. Finding 8 must keep its output identical.
2. **The agenda's read-time merge** (`getAgenda` in `services/calendar.ts`, `services/calendar-merge.ts`): every source keeps its own row and the person sees one item. Findings 2, 6 and 10 build on it instead of copying data.
3. **Money's first screen is Available now**, with the Money lock and "Can I afford" decided by our code (`affordability()` in `services/finance/insights.ts`). Plain, honest, and the model never invents a number.
4. **One chat for the day**, shared by Today's bar and the skyling's tab (`lib/chat-session.ts`). To the person it is simply "my chat today"; the hard parts stay hidden.
5. **Settings as doors with a status line, and Notifications with a few switches** (`settings/doors-data.ts`, `settings/notifications/page.tsx`). It does not expose the 43 message kinds as toggles. Finding 5 makes it shorter, not different.

---

## For the owner as yes / no (the COO will word these)

| # | Change | Days | Do first |
|---|---|---|---|
| 1 | Stop the daily goal check-in (your 2026-11-06 decision) | 0.5 | yes |
| 2 | One "what's due" list across To-dos and School | 2 to 3 | yes |
| 3 | One name per place everywhere | 1.5 | yes |
| 4 | Cut budgets, the concept with no page | 1.5 | |
| 5 | The skyling in one place (tab + one "About" sheet) | 2 to 3 | |
| 6 | Work fills itself: pay from the bank, shifts from the calendar | 3 to 4 | |
| 7 | Bills: the bank's charges are the bills, no Confirm step | 3 to 4 | |
| 8 | One way the skyling notices things (engineering) | 6 to 8 | |
| 9 | One kind of goal, with a measure | 5 to 7 | |
| 10 | Use the Canvas calendar already in Google | 2 | |
