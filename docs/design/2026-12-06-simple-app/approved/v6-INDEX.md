# Round 6: concept pictures (PROPOSALS only; no product code, no commits, no pushes)

Folder: /tmp/claude-0/-workspace-LIfeFlow/f88947bb-17ba-59ee-934a-43df1518cad1/scratchpad/simple-app/v6/

This round came in two parts. Part 1: Today (9), the add control and sheet (8), one way to move (7). Part 2: calendar (1), recap (2), to-dos (3), goals (4), notifications (5), bills (6). Part 2 uses part 1's decisions as given: the add control at the dock's left end, the one top bar, horizon tabs, no page with an add button of its own.

## How these were made

Every phone is the real app: a local build of main with seeded demo accounts, the live page changed only where the proposal changes it. Today's sky, wheel, stops and skyling are drawn and laid out by the app's own code; for item 9 only layout numbers were changed in the real page (how tall the sky is, how much room the wheel gets), nothing was stretched or redrawn. Icons are the live pixel icons; buttons are the live button classes. iPhone frames (status area, Dynamic Island, home bar) are drawn around real screenshots taken at the size the app gets inside them. All names and numbers are sample data. No new wording names the app.

## Part 1: the pictures

| File | What it shows |
| --- | --- |
| 9a-today-normal-day.png | Today before and after at 375 x 667, 390 x 844 and 430 x 932, a normal day. |
| 9b-today-empty-day.png | The same three sizes on a day with nothing planned. |
| 9c-today-night.png | The same three sizes at night. |
| 9d-today-line.png | The day opened as the line, before and after, at 390 x 844. |
| 8a-add-control.png | The one add control: what it is built from, and its states as a strip (rest, pressed, the sheet starting, rising, open), light and dark. |
| 8b-add-everywhere.png | The same control in the same place on Today, Money, Goals (and its sheet) and the Calendar; the rejected place (the chat bar). |
| 8c-add-sheet-steps.png | The add sheet's three steps with the two fixes: what Ray found with no coloured dots, and the landed step said by Ray with a proper Undo. |
| 7a-navigation-today.png | The live app's mix of ways to move, six screens, untouched. |
| 7b-navigation-one-system.png | One system, shown four times: Ray's page, Money, School, a settings place. |
| 7c-navigation-dock.png | The same in dark, at Extra large text, and the one choice about the dock (Work). |

### 9. Today: what is weak now, one line each

- **Day:** the sky ends a third of the way down; the hero is a strip.
- **Night:** the dark sky is cut short and the words sit on a pale page.
- **A busy day:** the note is two centred lines of small type floating in white, with a blank band above the bar.
- **An empty day:** "Nothing in the next 24 hours" reads as nothing designed.
- **On the biggest phone:** the water's words and the note both show and say the same class twice.
- **Opened as the line:** fine; its window only gains height.

### 9. The touches

1. The sky takes about half the screen and runs behind the status area; "Today" and the two icons sit in the safe area.
2. The wheel is wider (about 334 px on a 390 phone instead of 298); the skyling grows with it by the app's own rule.
3. The water reaches down and holds what is on now (the live words, in the sky's own water colour, light ink at night).
4. The note is Ray's own words at the bar: Ray's picture, one line with the next thing's pixel icon, a quieter second line, one action in the quiet button style. Same design as the Updates speech.
5. The blank band is gone: sky, water, Ray, bar, dock.
6. The bar and the dock are one base, with the add control at the dock's left.

Rules that bend, and why: (a) "the middle, `--mid` tall, holds the note" becomes "the note sits with Ray at the bar", so the sky can have the room; an answer from the bar still opens above the bar. (b) So the screen does not say one thing twice, the water keeps "now" and drops its "Then" line; Ray says what is next. Every other Today rule holds: one screen, nothing to scroll to, nothing over anything, the note is the next real thing in 24 hours, no idea clouds, done work never reads as next.

Needs engineering care: the wider wheel leaves less room for a stop's words at the far right, so those words must go inside the arc near the edge (the pictures use the app's own placement and it held for these days).

Found on the way (live, not a proposal): on an empty day the sky's words tag a to-do due tomorrow as "TOMORROW · EXAM".

### 8. The add control

Built only from live parts: the talk button's shape and size (44 x 44), the sky buttons' night-ink face with its top light, ring and dithered pixel band, the sun button's chip gold, the live pixel plus at 16 px, the talk button's press (squish to 0.92, same spring) and the sun button's pixel sparks. It is the talk button's night twin, the same pair as the sky switch.

Where: the dock's left end, on every page. Rejected: the chat bar's left end, because the chat bar exists on two pages only and holds the talk button.

Per-page add buttons: Goals' "+ Goal", Transactions' "Add", the Calendar's "Add", Bills' "Add a bill", School's "Add course" and "Add assignment", Ray's "Capture" all go; the sheet puts the page's own kind first. The To-dos "Add a to-do, in your own words" line stays (typing into a list).

### 7. One way to move: the rules

1. **The dock:** the main places, plus the add control. Always there, clear of the home bar.
2. **Sections:** horizon tabs directly under the top bar, the same size on every page. Pills are retired.
3. **Sheets:** a detail, a setting, or adding comes up from below with a grab handle.
4. **One top bar:** search and settings on the right, everywhere. The round back button on the left only when deeper than a dock place; a swipe from the left edge does the same.

Places and their sections: Today (none, one screen). Ray: Chat, Your week, Updates, Profile. Money: Overview, Activity, Bills, Accounts. School: Classes, Due, Notes. More: Calendar, To-dos, Goals, Work, Health (a sheet). Settings: the gear's sheet, each door a step inside it.

The dock stays Today, Ray, Money, School, More. One choice for the owner: for a person with a job and no classes, the fourth place is Work (7c). Work as a sixth place was rejected: seven controls with the add control.

The orange dot is the demo account's "Sample data" mark. People never see it; it leaves the top bar.

## Sample or unproven

- Ray's lines on Today are sample wording built from the live note's facts.
- The photo result in 8c is made up.
- Not tested with people: finding the add control in the dock; six things in the dock at Extra large (it fits in 7c, tightly).
- Ray's page loses its own top bar; "Earlier chats" and "New chat" as two words inside Chat is a first idea.
- School's content in 7b is the live page, not redesigned.
- Motion is shown as stills.

## Part 2: the pictures

| File | What it shows |
| --- | --- |
| 1-calendar.png | A real month grid with day numbers. The week you are in is open (big cells: each thing as its pixel icon and one word, in the day's order); the other weeks are small rows with one block per thing. Another week opened; a busy day's sheet; dark; and a second option with no opening. |
| 2-recap.png | The recap as one flow, Time and Money in the same design: the half-wheel for where it went, the skyline for which days, clouds for what is coming. Time (top and scrolled), Money (top and scrolled), dark. |
| 3-todos.png | The star header kept, the stacked list gone. The tabs are the days with their counts. A normal day: each star carries its to-do's name. A heavy day (10): the stars as the count, names in two columns. Details as a sheet. Dark. |
| 4-goals.png | Ray on the way to a flag on a cloud: gold path behind, dots ahead. Three goals, seven goals (one screen), the Money lock on, the Done tab (where the sun and its reflection went), dark. |
| 5-notifications.png | Plain: five groups with the sky switch, then "Quiet from 10:00 PM to 7:00 AM" and "At most 3 a day" as sentences with times you tap. Light and dark. |
| 6-bills.png | Round 5's clouds-on-their-way version, kept. Two fixes: Bills is a section of Money (horizon tabs), and its own add button is gone. Light and dark. |

### Notes on part 2

- **Calendar.** No arc and no sky drawing on top. The second option (every week the same height, icons only) is shown and not recommended: 31 days of icons is busier and a day holds four at most.
- **Recap.** Where = the half-wheel, drawn like the app's wheel (dotted track, solid parts, plain words inside). When = the skyline (one block is one hour, or $100), Ray on the heavy day. Coming = clouds.
- **To-dos.** The rule shown: up to 5 to-dos in a day, each star carries its name; more than 5, the names sit under the stars in two columns. Done is the last tab.
- **Goals.** The sun with its reflection is kept for the Done tab: a goal you reached is a risen sun, which is what the app already gives for it. Tap a goal and Ray stands on it.
- **Bills.** Not weak; only the two fixes above.

### Part 2: sample or unproven

- All data is the demo account's. Made up: the heavy to-do day and the done to-dos; five of the seven goals and the two reached ones; the five notification groups (live has two switches here); weeks of the month beyond the demo's real two.
- Recap: "You worked 16 hours. $620 landed Nov 27" needs a real landed deposit matched to the job; "waking week" is taken as 112 hours and needs a rule.
- Calendar: a day with more than four things shows four (the sheet has the rest); the small word under each icon needs a check at Extra large text.
- To-dos: more than about 12 in one day would scroll; long names are cut to one line in the two columns.
- Goals: Ray's exact place on the curve for very small or nearly finished goals; more than about seven goals scroll.
- Notifications: saving on tap needs a small undo line.
- Not tested with people: tapping a star to tick, tapping a week to open it.

## To render again

The local app ran on port 3140 against its own database (budgetflow_v4pics) with five seeded demo accounts in different time zones (day, normal day, night). It is stopped now.
