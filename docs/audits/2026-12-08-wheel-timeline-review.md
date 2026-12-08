# Day wheel and timeline: read-only review (2026-12-08)

Read from code only (nothing run). Files: `src/server/services/day-clock.ts` (D), `src/components/day-clock/engine.ts` (E), `sky.ts` (S), `src/lib/day-clock.ts`, `src/server/services/calendar.ts` (C), `src/lib/next-up.ts`.

## 1. What it shows today

One read, `dayClockData` (D:82), feeds both. Window: 3 days back to 3 days ahead in full; days 4 to 60 ahead for events and assignments only; goals and milestones at any distance. Every item is `kind` block (start+end) or due (a moment). Times are wall-clock minutes from today's midnight in the person's zone.

| Item | Comes from | Closed wheel (12 h: 6 h each side of the time on top) | Open line | Tap on the line card |
|---|---|---|---|---|
| Class, event, meeting | calendar events (Google, Outlook, Canvas, typed) | rim stroke + tile, if timed and within the half | stop with icon, time, 2-line name | Edit sheet, Open in calendar |
| Shift | `work_shifts`, only days -3..+3 | same, work colour | same | Edit, Open work |
| Assignment, exam | class deadlines | tile (due or exam) if timed; none if all-day | stop; piles as "3 assignments" | Done, Edit, Open class |
| To-do | open tasks, at due time | tile if timed; late ones at now with a red edge | stop; undated ones in a row under "Someday" | Done, Edit (the to-do page) |
| Reminder | to-do's `remindAt`, only when 1 h+ before due | tile | stop (bell) | Done, Open |
| Done work | ticked to-dos, assignments | ticked tile (a star), at due time | ticked stop | open |
| Promise | `promises` open or kept | tile | stop | opens the chat |
| Day recap | health and habit rows of past days | none | stop at 23:58 of each past day (sleep, steps, active, habits, "came in") | opens Health |
| Purchases (Money lock open) | bank rows with the bank's own time | none, by design | one mark each + one "Spent $X" coin per day | See them |
| Bills, trials, pay, money goals | next 30 days only | none (all-day) | stop at the day's start, with amount | Open bills / Money |
| Holiday, day off | `holidays.ts`, calendar all-day breaks | none | stop with party icon | calendar |
| Goals, milestones | personal and money goals | none | stop on its day; undated under Someday | goals page |
| Stars | counted from finished things | "N stars today" at night, ticked tiles | ticked stops | n/a |

Also drawn: sunrise and sunset marks, steps, sleep, spent-today and a "Then ..." line on the face; day tiles (work, class, next due) under the day picker; "Now" pill with the skyling; a tap on empty line opens the Pin sheet at the nearest quarter hour.

Wheel taps: the whole wheel is one tap target (opens the line); a "+N" pile opens a list card on the line (E:1250). The wheel itself shows no per-tile card.

## 2. Gaps and bugs found in code

Ranked by how much a student would notice.

1. **All-day events read as "Due".** `toClockItem` sets `kind: end != null ? "block" : "due"` (D:47), so every all-day event (birthday, trip, "Spring break", a connected-calendar day off) is kind "due". The line label says "Due" (E:243) and the card says "Due by the end of the day" (E:~1124). The unit test pins it (`day-clock.test.ts:104`). Holidays are the only all-day items made "block" (D:112). Fix: use `handIn`/`isDueEvent` to decide due, else "All day".
2. **The face says "due" for things that are not due.** When nothing is in the next 24 h, "Later" picks the next all-day item and words it "due" unless it is a bill, goal or exam (E:462 to 465). Result: "Thursday · due" over "Thanksgiving Break", a birthday, a payday word ok but a holiday is not. Same family as 1.
3. **Overdue assignments vanish after 3 days.** `getAgenda` drops assignments with `dueAt < rangeStart` (C:389), and the clock's start is today minus 3. An open assignment 4+ days late is on no wheel, line or tile, while an open to-do stays "late at now". Inconsistent and it hides the most urgent student item.
4. **Shifts exist only for 3 days ahead.** The far read excludes shifts (D:89, comment says routine). A posted schedule for next week is invisible on the line and in "Next"; only /work shows it. Classes that repeat 3+ times are also hidden past day 3, which is intended, but shifts are not routine for hourly workers.
5. **An overnight shift or late event loses its tile after midnight.** `dayTiles` places by start day only (E:861, 868, 881). At 2 AM a shift that began at 10 PM has no "At work till 6:30" tile on Today, though the rim stroke is there. Same for a class or work block when viewing the next day.
6. **All-day items are never on the wheel.** The wheel filters `!allDay` (S:602). A day off, a bill due today, a payday, an all-day exam or deadline, a goal day: nothing on the closed wheel. Only the face's single "Later" line or one "Due" day tile can mention them. A person on Thanksgiving break sees a normal wheel.
7. **Day tiles show one item per kind.** One work tile, one class tile, one next-due tile (E:866 to 905). Three classes, two shifts, a bill and an assignment on the same day: the extra ones appear only by opening the line. A bill also competes with assignments for the single "due" tile (bills use `cat: "due"`, D:207).
8. **Multi-day all-day events show on day one only.** `end` is null for all-day (D:46), so a 5-day trip is one stop on its first day. Day-off breaks get "Through Fri" in the subtitle (D:42) but still one stop. An event that began before the window starts left of the week.
9. **Money horizon is 30 days while plans are 60.** Bills, trials, pay (D:205) stop at 30; a bill on day 45 is missing from the line while a flight that day shows.
10. **Face and note can disagree.** The face's "Next" (E:454) counts any timed, not-done item including promises and reminders and ignores `blocksTime`; Today's note uses `pickNextUp` (`next-up.ts`) with its own rules and deadlines. Both are on Today, so two "next" answers can differ.
11. **Only the first live item is "Now".** `faceNow` takes the first block that is on now (E:448); a class overlapping a shift or an event is silent. No clash mark on the rim (two overlapping strokes just paint over each other, S:274).
12. **Dead-end taps.** Bills have no "paid"; promises open a chat question instead of a Kept / Not done pair; a recap stop only opens Health; a spent coin goes to the list page, not the purchase; the "Someday" area cannot be pinned onto (E:1870).
13. **Staleness.** Data refreshes only on the page's own revalidate or `onNewDay` (day-clock.tsx:141). Other changes (a sync landing, a card tick done elsewhere) show on the next navigation. The "Spent so far" coin sits at the minute of the read (D:~350) and the late/ticked state only follows the device clock. Acceptable, but a sync that lands while Today is open never appears until refresh.
14. **Many items in one hour.** In the week, stops are grouped only on the exact same minute (E:556). Ten to-dos at ten different minutes make ten 104 px stops (about 1000 px of line for one hour). The line scales gap with time but never collapses a crowd by hour. On the wheel, tiles beyond two lanes pile to the nearest tile ("+N") and the pile only opens a list on the line.
15. **Long names.** Line names clamp to 2 lines of ~96 px (`.dc-n-n`), wheel tiles clip to 14 letters; day tiles ("In class: ...") are not clipped in JS and rely on `fitChips` ellipsis. The full title shows only on the card. Fine, but two similarly named classes ("BIO 105 Lab", "BIO 105 Lec") can look the same.
16. **Time zones.** Wall-clock minutes are used for display and ordering (D:30), so across a DST change a block's drawn length can be off by an hour; the line and "now" use the same convention, so nothing visibly breaks. Travel across zones is not handled (the zone is a single setting). Low risk.
17. **Empty day.** `empty` is true only with no non-holiday items and no steps (D:~243). A day with nothing planned but a goal or Someday to-do shows a wheel with no "free day" statement; the face says "Nothing planned yet" under the tag "Next 3 days" even when a goal or deadline is further out.

## 3. Ideas, ranked by value to a student

1. **FIX** Show late and overdue work honestly: keep open assignments on the line however late, and show an "Overdue" count tile (items 3 and 7).
2. **FIX** Make all-day items read right: "All day", "Day off", "Birthday", never "Due" (items 1 and 2).
3. **FIX** Show shifts for the whole posted schedule (14 days) on the line and in "Next" (item 4).
4. **FIX** Mark a day off on the wheel (a soft "No classes" label on the sky), using data already read (`isDayOff`) (item 6).
5. **FIX** Give overnight blocks a tile after midnight by matching on "running now", not start day (item 5).
6. **FIX** Say plainly when two things overlap (class and shift, two events): a small clash mark on the rim and the stop, from facts already known.
7. **CHANGE** Draw free gaps (45+ minutes between classes and shifts, already computed in `briefing/sky-rules.ts`) as quiet space on the rim and the line with "1 h free: study?" and the existing Block it action.
8. **CHANGE** Show tonight's and tomorrow's workload as one quiet word on the day name ("Light", "Busy", "Packed") from item counts the line already uses for its hills (E:307).
9. **CHANGE** Let the wheel tile list open on tap (a sheet of what is on in the next 6 hours) instead of always opening the whole line.
10. **FIX** Let a bill card say "Paid" and a promise card say "Kept / Didn't happen" (existing services), so the card ends the job.
11. **CHANGE** Show the week's due-date cluster ("3 things due Thu") on the day picker chips, the same count the pile logic already makes.
12. **CHANGE** Draw sleep as a night block (start to end) once Health sends times, and today's habits still to do as small stops, instead of recaps only for past days.
13. **FIX** Extend bills, trials and pay to the same 60 days as plans, or say "next 30 days" on the line (item 9).
14. **CHANGE** Collapse a crowded hour into one stop with "+N" by hour in the week, as already done further out (item 14).
15. **FIX** Refresh Today when a sync lands (a push on completion) so wheel and line follow the data (item 13).

Nothing here needs a new data source; items 6, 7, 8, 11, 12 and 14 change how it looks and need the owner's yes on a picture.
