# Skylings iPhone widget and Live Activity: concept pictures (design only, 2026-12-07)

For the COO, for the owner's yes or no. No product code changed, nothing committed. Sample data only: a made-up student, Tuesday 8 December 2026 (Calculus 10:00 to 10:50 AM, Chemistry 11:30 AM, a Target shift 1 to 9 PM, a lab report due 11:59 PM, a Study group 12:30 PM in the clash picture). All pictures are 2x PNGs.

Owner's direction (2026-12-07) followed: no wheel and no arc anywhere; the skyling is the star; never a bare countdown (clock times first: "Off at 9:00 PM", "Calculus until 10:50 AM"; a soft "in 24 min" only as a second, smaller line on the widgets); what helps next is always there.

## The pictures
1. `01-live-activity-shift.png`: work shift. Lock Screen banner (371 x 154 pt): "Target shift · off at 9:00 PM", a thin sky band where Ray (mug) walks along a horizon from 1 PM to 9 PM (its place is how far through you are; the walked part of the line is gold, the rest dashed; no numbers but the two end times), then "Then: Lab report due 11:59 PM" and "2 h 59 min free after work". Below it, the end moment ("Shift done!", Dreamy holding a star, "Tap to catch your star"). Dynamic Island: compact (skyling left, "Off 9 PM" right), minimal (skyling), expanded, and the end moment.
2. `02-live-activity-class.png`: the same for a class: "Calculus until 10:50 AM", Ray reading, "Next: Chemistry at 11:30 AM" and "40 min between classes". Compact "Til 10:50".
3. `03-small-widget.png` (158 x 158 pt): four moments: morning (Ray stretches, next Calculus 10:00 AM, in 24 min), in class (Ray reads), after a shift with a star waiting (a "Catch" chip, Dreamy up, lab report due), night (Dreamy asleep, tomorrow's first thing). The sky behind is the real colour for that hour and the skyling is the one `skylingAt` picks.
4. `04-large-widget.png` (338 x 354 pt): sky and skyling on top, the day as a flat line of pixel icons along the horizon in order (done ones dimmed and ticked, the skyling standing between done and next), times under them, "Catch your star" chip, Next with its time, a small "Talk" button with the skyling's face (opens a voice chat), three to-dos with 44 pt tick boxes (dashed squares mark the targets, for review only). Second state: a clash: grey rainy sky, a surprised skyling, one sentence and one "Fix it" button.
5. `05-lock-screen-widgets.png`: Lock Screen inline (234 x 26 pt) and rectangular (160 x 72 pt) in class and at night; the skyling's face where it fits, drawn as the white version the Lock Screen uses.

## Real, from the app's code, and what is drawn here
- Real: the skylings' pixels and poses (`pixels()`, idle, sip, read, stretch, sleep, surprised), the pixel icons (`pixelPaths` for the day's stops, `art.ts` for the tick box, star and chrome), the sky colours (`skyAt`), whose moment it is (`skylingAt`), sunrise and sunset (`sunTimes`, America/New_York: rise 7:05 AM, set 4:41 PM). Generator: `src/` (`lib.ts`, `pages.ts`, `pages2.ts`, `shot.mjs`, `run.sh`); `contrast.txt` has every word's size, contrast and fit.
- Drawn flat for this concept: the band, horizon line and rain; the phone, Dynamic Island and Lock Screen frames (generic, not Apple art); the font is Inter standing in for the system font. The old widget generator (`2026-12-06-simple-app/widgets-proposed/src/`) is not in the repo any more, so this one was written fresh in the same approach.
- Skyling pixels are 3 pt per cell in bands and the small and large widgets, 1.5 pt in the Dynamic Island and Lock Screen (whole device pixels at 2x; at 3x the 1.5 pt art needs its own export at 4 or 5 px per cell).

## Apple's sizes: confirmed and not
Confirmed from Apple's HIG Live Activities page (https://developer.apple.com/design/human-interface-guidelines/live-activities, "iOS dimensions") and the ActivityKit page (https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities): on a 393 x 852 screen compact leading and trailing are each 52.33 x 36.67 pt, minimal 36.67 to 45 x 36.67, expanded 371 x 84 to 160, Lock Screen 371 x 84 to 160 (430 x 932: 408 wide, compact 62.33); the system may truncate above 160 pt (the banner here is 154); standard Lock Screen margin 14 pt; limited-width presentations (landscape) must fit a 28 x 28 pt circle, so there only the skyling shows and the trailing text is dropped. Home and Lock Screen widget sizes (158, 338 x 354, 160 x 72, 234 x 26 on a 393 screen) come from the 2026-12-06 read of the HIG widgets page.
Not confirmed: the Dynamic Island's own pill width (126 pt drawn here is the camera cut-out of the Pro phones from memory, not from Apple's page); the expanded presentation's real inner layout regions around the camera; the widget corner radius (22 pt used); the Lock Screen widgets' exact tint (the white face is an approximation of the vibrant mode); and the sizes for the newest phones (402 and 440 wide), which Apple's table does not list.

## Rules checked
- Wording: "Skylings" or the skyling's own name only; no LifeFlow, assistant, Jarvis or companion. No money or health words on any widget (the sample has none). Pixel icons only, no system emoji. Night is the soft moonlit blue (the sky and the widget "water" come from `skyAt` and a deepened top colour; the Dynamic Island is system black, which we cannot change).
- Text 11 pt or larger and at least 4.5:1: every word measured in `contrast.txt` (lowest 6.2:1; the Lock Screen boxes are measured on an estimate of the glass over the wallpaper, so unproven on a device). Nothing overlaps; one cut-off found in the first pass ("Tomorrow: Chem lab 9 AM") was shortened. Words sit on a solid colour, never on the sky gradient (the same fix as the 2026-12-06 widgets).
- No countdown on its own: the only "in 24 min" is a smaller second line next to the real time. Done work shows ticked at its time and never reads as next.

## Findings and cautions for whoever builds it
- Live Activities update from the app or a push, not from the widget; "the skyling walks" means a new dated state at the start, and while the activity lives the band can be drawn by the system's own timeline (`ProgressView(timerInterval:)` gives a moving bar but not a moving character), so the skyling's spot would step every few minutes or be driven by pushes. Not yet decided; needs the builder to confirm what a Live Activity can animate without pushes.
- The end moment needs the star to be real: it shows only if a star for that shift is waiting (`claimStars`), and tapping opens Today where it is claimed, as today.
- The shift's start and end come from the saved shift or a connected calendar, never a guess; a class from the calendar. Which skyling stands there is the person's own choice, or whoever is up by the sky; in the evening that is Twinkle, in the pictures Dreamy after 9 PM and Ray by day.
- "Fix it" and tick boxes in a widget need the widget token described in the 2026-12-06 widget INDEX (interactions run in the widget's process); without it they only open the app.
- Talk opens a voice chat: it needs the same permission asking as the app's voice and counts as opening the app.

## Decisions for the owner (at most 3)
1. Yes to the Live Activity for a shift and a class (pictures 1 and 2)? Recommendation: yes; it is the cutest and most useful new thing here and needs no new sign-in (the app starts it).
2. Small widget first (picture 3) and the Lock Screen lines (picture 5), then the large widget (picture 4) after the widget-token decision from 2026-12-06? Recommendation: yes, in that order.
3. "Talk" on the large widget: keep it, or leave voice to the app? Recommendation: keep it; it is one tap and uses the skyling's face.

# Round 2 (2026-12-07, later): look like real iOS widgets, with the wheel and the timeline back

> Superseded by Round 3 below: pictures 06 to 12 were replaced in place, and the schematic gauge ring described in this section is gone (the widgets now use renders of the app's real engine). The notes on flip and step still hold.

The owner's note: round 1 read like a web page shrunk down (cards inside cards, chips, boxed rows) and the Lock Screen boxes were bland. Round 1 (01 to 05) is kept; round 2 is 06 to 12.

## What changed in the approach
- One full-bleed background per widget (the sky's own colour, deepened), no inner cards or chips, one big word and small secondary text, round tick circles and hairline rows, round buttons, one capsule button. Inter stands in for SF. Corner radius 22 pt (home), 24 pt (Live Activity) and 20 pt (rectangular Lock Screen) and the 16 pt and 14 pt margins are conventions, not numbers Apple gives for widgets (only the 14 pt Live Activity margin is in the HIG).
- The wheel is back in a form that works at widget size: a gauge ring for the waking day (6 AM to midnight, gap at the bottom, like Apple's Activity and Battery gauges). Ticks or pixel icons are the stops, the white arc runs to now, a thin gold arc inside is the sun's path, and the skyling stands in a sky disc in the middle (small, medium) or its face sits in the ring (Lock Screen). The large widget uses the app's own half wheel (four hours either side, the skyling at the top, stops on the rim) and the day as a thin strip below it.
- The timeline is back as the other face of the same widget: a flat line of stops in order, the skyling standing on the one it is at.

## The pictures
6. `06-lock-screen-round2.png` (the priority): two full Lock Screens (a photo-like wallpaper in class, the moonlit-blue wallpaper at night) with real pairings (inline plus a rectangular and two circulars), then every option on both wallpapers. Circular 1: day ring with the skyling's face. 2: ring toward the next thing with its icon and time. 3: big time on the ring with a small face. Rectangular 1: mini timeline (next thing bold then regular, a thin line of the next four hours with dots for stops and the face as the now marker). 2: big time with a small ring. 3: class or shift progress with the face as the knob. Inline: a pixel glyph and the next thing, "Off at 9:00 PM", or what is still due. Drawn as vibrant mode does: white at three opacities (96, 78, 50 percent), no colour, face and icons as white versions. Options are magnified (circular 2x, rectangular 1.6x, inline 1.5x).
7. `07-small-widget-round2.png`: two options (A wheel with the name in large type; B big time like Apple's Calendar widget), morning and night.
8. `08-medium-widget.png`: the wheel on the left; Next in big type and the next two stops as a short timeline.
9. `09-large-widget-round2.png`: half wheel with the skyling, a round 44 pt Talk button with the skyling's face, two round 44 pt arrows, Next, the day strip, three tickable rows (round tick circles, hairlines, no boxes), and the rainy clash with one capsule "Fix it" button.
10. `10-live-activity-round2.png`: native styling: a small title, "Off at 9:00 PM" big, a progress line with the skyling as the knob, "Then: ..." smaller; the end moment; the class version; Dynamic Island compact, expanded and minimal.
11. `11-small-flip-and-step.png` and 12. `12-large-flip-and-step.png`: face 1 (wheel) and face 2 (flat timeline) side by side with a "tap" mark, then three step frames (now, the next stop, the stop after it).

## Flip and step
Spinning or dragging isn't possible in an iPhone widget; flip and step are what Apple allows. A tap runs an App Intent (a button) and the widget draws the next state from a timeline entry.
- Flip: the whole wheel is the tap target (small and large); it flips to today's flat timeline and back. Which face is showing must be a value the intent writes to shared storage; the widget reloads after the tap.
- Step: two round arrow buttons (44 pt on the large widget, 32 pt on the small widget's timeline face; the small wheel face has none). A tap moves the skyling to the previous or next stop, on the wheel (it turns so that stop is at the top) or on the timeline, and the words show that stop's name and time. The arrows dim at the ends.
- Flip and step change only what is shown, so they could ship without the widget token that ticks and Fix it need (see the 2026-12-06 INDEX). Not confirmed on a device: that an intent-driven re-render feels fast enough, and the timeline reload budget.

## What I could not make look native
- Real SF type and system vibrancy: Inter is a stand-in, and the Lock Screen's blur and tint are flat white opacities over a drawn wallpaper (the photo-like one is a gradient, not a photograph).
- The Lock Screen circular's real background is Apple's own; I drew a 16 percent white disc.
- Pixel art at 1.5 pt per pixel is whole device pixels at 2x only; at 3x it needs its own export.
- Tinted, clear and Liquid Glass Home Screen styles were not redrawn in round 2.
- Live Activities cannot animate the skyling on their own; it steps with each update or push.
- The 3 "step" frames of the small widget use the same pose for each stop; the app has a "point" pose that could be used later.

## Round 2 checks
- Contrast: every word is measured in `contrast.txt` against its background (Lock Screen text is white at its opacity blended with the wallpaper's lightest part under the widget); lowest 4.6:1, all at least 11 pt, nothing cut off or overlapping in the final pass. Only "Skylings" or the skyling's name, no money or health words, pixel icons only, the night is the moonlit blue.
- Generator: `src/lib.ts` (shared), `pages.ts` and `pages2.ts` (round 1), `pages3.ts` (round 2), `shot.mjs`, `run.sh`.


# Round 3 (2026-12-07, later): the app's REAL wheel and timeline, and a polish pass

Pictures 06 to 12 are replaced in place. 01 to 05 (round 1) are unchanged.

## The wheel and the timeline are now the app's own
The owner: "the timeline and wheel aren't the same from the app". The earlier gauge ring and arc were my drawings, so they are gone. I bundled the real day clock (`src/components/day-clock/day-clock.tsx`, `engine.ts`, `sky.ts`, `companion.ts`, `pixel-icons.ts`, mounted as the Mac box mounts it, with only the router, server actions, toast and sheets stubbed) into a page with esbuild and rendered it in Chrome with the clock set to each moment (`src/real/build.mjs`, `harness.tsx`, `shoot.mjs`, `renders.mjs`; the renders and their page colours are in `src/real/renders/`). Everything that is sky, clouds, stars, the wheel and its sun path, the coloured dots on the horizon, the stop icons, the "+1" piles, the open line with its hill and valley, the "now" pill, the skyling and its pose is the engine itself, not a copy.
- Small (158 x 158): the top 100 pt is a render at 2x its CSS size, shown at half size (the engine needs about 190 css px of height to fit the skyling above the wheel, which a small widget does not have), so every skyling pixel is a whole point at 2x. Both faces are real: the closed wheel (07 top row) and the open line (07 bottom row). The engine's own small text (stop labels, the line's day names, the "Today" word of the closed sky, the Today button and day names) is hidden at that scale because it would be about 6 pt; the words are the widget's native text under the horizon.
- Medium (338 x 158): the left 140 x 158 is the engine rendered at its own size (its minimum wheel radius is 70, so it just fits). Right: native text.
- Large (338 x 354): the top 338 x 176 is the engine at 1x (its own stop labels, the "+1" badge, the real sky). The open line (face 2) is the real line. Step frames are the real wheel rendered with the clock set to the stop's time (the app would render the engine "turned" to that time, which is what its own turn does).
- Lock Screen (06): too small for the engine, so a faithful simplification, said exactly: the closed wheel's arc over its horizon line with its dots (the colour dots are white at the vibrant opacities), the stops as dots on the arc, the skyling's face at the top (white version), the filled arc to now; the open line's gentle hill with the stops as dots and the skyling's face on it. Not simplified: the real skyling pixels and the real stop icons. Simplified: no sky colours (vibrant mode has none), no clouds or stars, no sun-path orange (white instead), no pile badges, the time scale (one arc 6 AM to midnight).
- Live Activity (10): not the engine; the progress fill uses the app's sun-path orange (#f5a524) and the skyling is the real pixel sprite. The Dynamic Island is system black.
- Rain: the engine draws rain only for a storm cloud with a real reason; the clash picture uses the engine's real surprised skyling (the `clash` prop) and no rain.

## Light and dark
The app follows the system theme, so the day widgets are the light theme (the engine's frosted ground, dark ink #0f1a2a) and the night ones the dark theme (the moonlit blue family). Text sits on the colour the render ends in (sampled, `src/real/bg.py`), never on the sky.

## What the critique found, and what I did (picture by picture, each widget looked at alone at 3x)
The first Round 3 pass was my own gauge-based widgets, which I looked at before the owner's correction; the list below covers both the polish asks and what I found.
- Lock circular 1 (day ring): the face was not centred by its pixels, the ticks differed in length and spacing, the gap was not guaranteed at 6 o'clock. Now: the face is cropped to its own pixels and centred on the circle's middle (`tight()`), and the ring is replaced by the mini wheel (the app's arc) with all stop dots the same size. The arc's large-arc flag was wrong at first (a flat dome) and was fixed.
- Lock rectangular 1: labels not centred under their dots, the face low and left of the line. Now: labels are centred by a transform on the dot's x, the face stands on the line at its start (its boots on the line), the title and line share the left edge (12 pt), baselines of name and time match.
- Lock rectangular 2: the little wheel at the right was a smudge and overlapped "PM". Now a clean 44 pt ring with the next stop's icon, and the big time is 28 pt so nothing touches.
- Lock circular 3: the time overlapped the arc. Now the arc sits above its horizon and the time sits below it.
- Lock inline: the glyph was 12 pt next to 14 pt text; now 24 pt pixel glyphs (whole multiples) with the same left edge.
- Small: stop icons crowded the left of the ring and the text ran into the wheel (round 2). Now the engine's own wheel is full width on top, text under the horizon on one left edge (16 pt); two type sizes (15 and 11); the long "in 1 h 10 min" line had been cut off and now fits.
- Medium: "Lab report", "Chem lab" and times were cut off; the wheel was clipped. Now the wheel is rendered at its own minimum size, rows have a flexible name column, three sizes (28, 17, 13), equal 28 pt row spacing.
- Large: the white ring around the skyling (a knob and a tap ripple) is gone. Arrows are vertically centred on the arc's middle and mirror each other, both circles 40 pt with 44 pt targets, aligned to the 16 pt margin; the Talk button sits on the same 16 pt top inset and the same right margin; "Next", the list and its tick circles share one left edge; hairlines start at the text, not the circle; stop times use one format ("1:00 PM"); only sizes 17, 13 and the engine's own labels; the clash state drops the duplicate "Next" line and keeps one capsule button.
- Everywhere: one corner radius for all home widgets (22 pt), a 16 pt content margin, equal row spacing, icons at whole multiples (24 or 12 pt for the 12 x 12 icons, 2x for faces on Lock Screen, 1x for markers), no inner cards or chips, the same skyling size within a widget (the small widget's wheel necessarily draws it smaller than the large one's, because the engine scales it to the wheel).
- Live Activity (10): the knob was not centred on the progress line. Now the skyling is centred on the end of the fill with its boots on the line, the title, big phrase and "Then" lines share the left edge, and the Island's top row is vertically centred. Compact and expanded use the same sprite.
- Contrast: muted text on the dark ground was 4.4:1; now at least 4.6:1 everywhere (contrast.txt), all text 11 pt or more.

## Known limits of Round 3
- In the large widget's timeline face the glass Talk button covers the line's top-right corner (the engine draws stops there). If that matters, the line face could be rendered 56 pt narrower on the right.
- The engine's own text under 11 pt is hidden in the small widget. Medium and large show it at its real size.
- Step frames use the engine with the clock set to the stop (a turned wheel is that); a "look" frame on the line uses the engine's own `look()`.
- Tinted, clear and Liquid Glass styles were not redrawn.

## For the builder: SwiftUI cannot run our canvas JS
Two ways to get the app's look into a widget:
- (a) Port the drawing to SwiftUI. The engine is about 2,000 lines plus `sky.ts` (1,200), the skyling sprite code and the icon art. Each part would be rewritten and kept in step with every later change to the web look.
- (b) Have the app render the wheel and line images with the real engine in its web view and hand them to the widget through the App Group, one image per state (face, time, step frame, day or night). This is how these pictures were made (a headless page with the real engine).
My view: (b) is the only way to keep it identical, and it keeps the look from drifting when the sky changes. Costs: the widget shows pictures made when the app last ran, so the app (or a background refresh, which Apple limits) must pre-render the frames the widget may need (now, plus a few steps each way, both faces, at 2x and 3x) and refresh them; flip and step then just pick the next stored image and its text, with no network. Render at 3x for 3x phones (these pictures use 2x). If the app has not run for a while the widget should show its last image with the plain "Open Skylings" state, not a wrong time. Use (a) only for the Lock Screen's simplified wheel and line (small, drawn from numbers), which is easy to port and needs no pictures.

## How to re-render
`node src/real/build.mjs && node src/real/renders.mjs && python3 src/real/bg.py` (from the repo root; needs Chrome) renders the engine, then `sh src/run.sh <dir>` makes the pictures. `src/solo.mjs` renders every widget alone at 3x for a close look.
