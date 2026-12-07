# The Calendar by weeks (owner's pick, 2026-12-06)

The owner's words: "we should be going by weeks ... the whole screen shows my one week ... I can also scroll to see the upcoming weeks and the weeks that went by", "that first look would be the perfect way to see that week and what you have, and be able to even plan it in your head", and no colour codes or "M11"-style labels. Of three pictures (A Monday to Sunday, B the next 7 days, C real weeks with today first) he picked **C** ("Go with C"). Pictures: `docs/design/2026-12-06-calendar-weeks/`; built screenshots in `built/`.

The approved month grid (v6-1) was built first and held: on a busy month it read as "so many numbers and stacks".

## The rule (code: `src/lib/calendar-week.ts`, tested in `tests/unit/calendar-week.test.ts`)
- **A week is a real week**: the person's own week start (`preferences.weekStartsOn`, Monday unless they chose Sunday), in their time zone, the same weeks as "Plan my week", the Sunday look and "this week" everywhere else. Titles in words: This week, Next week, Last week, else "Week of Jan 11", with the span ("Dec 7 to 13").
- **One week fills the screen; a swipe moves one week** (scroll snap). Four weeks back and eight ahead are in reach (`WEEKS_BACK`, `WEEKS_AHEAD`); `?week=<any day>` opens any week (it brings its own window). Arrows beside the title do the same for a mouse or keyboard; "This week" comes back when you're elsewhere.
- **In the week you're in, today leads**: the days already gone fold into one line ("Earlier this week: 7 classes, 4 shifts and 2 things due"), a tap opens them. When fewer than 3 days are left (`NEXT_WHEN_LEFT`), next week's first 3 days follow under "Next week starts" (`NEXT_SHOWN`).
- **A day is one row in plain words**: the day's short name and date ("Tue, Dec 8"; today says "Today", in the sun's ink), then each thing as its pixel picture, its name (a shift is "Work"; names cut at 22 characters) and its time ("10 AM", "4 to 9 PM", "due 11:59 PM", "all day"). Up to 4 things; a fuller day shows 3 and "and N more". "Free" when empty. Holidays show by name. Days gone are faded; done things struck through.
- **One line sums up the week** from real records only: classes, shifts, exams/quizzes, things due and other plans, and the full day; in the week you're in, what's left ("This week is nearly done. Thursday was the full day; nothing is left today.").
- **A tap on a day opens its sheet** from below: each thing with its place and time, a tap edits it (events, classes, shifts, assignments; to-dos open their page), "See this day on your sky". The sheet keeps an "Event" add button until the one add control ships in the top bar (picture v6-8), then it goes.
- `/plan` (the address the dock and reminders open) shows this same page. No Week/Month tabs, no month grid, no timeline on top.

## Not in this change
- The add control and sheet (v6-8) replace the sheet's "Event" button when the navigation branch has merged.
- No drag-to-move between days (the old grid had it on laptops); moving is in each thing's editor.
