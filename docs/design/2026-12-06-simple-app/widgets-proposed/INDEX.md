# Skylings widget: concept pictures (design only, 2026-12-06)

For the COO, for the owner's yes or no. No product code changed, nothing committed. Sample data only (a made-up student). All pictures are 2x PNGs in this folder.

## The idea in one line
The Mac's "my day box" (364 x 382 pt, the closed wheel plus "Up next" with ticks, `src/components/desktop/desktop-clock.tsx`) becomes a WidgetKit widget. The biggest iPhone size, systemLarge, is 364 x 382 pt on a Max phone (338 x 354 on a standard one), so the iPhone large widget and the Mac one are the same widget at the same size. Smaller sizes say less, never something else.

## What each picture shows
1. `01-large-hero-four-days.png`: the large widget on a real-looking iPhone home screen in four moments: morning (Dawn), busy afternoon (Ray), night (Dreamy, asleep), and an empty day (calm: the skyling, "Your day is open", one way in). Sky at the real hour and sunset (sun times from `sunTimes` for a US Eastern zone); the day's arc with stops as the day clock's pixel icons; the next thing; the rest in time order with each item's icon; done work shows ticked at its time and never reads as next.
2. `02-large-privacy-three-ways.png`: same afternoon with (a) today's rule, (b) a "Show names on my widgets" setting on, (c) the Money lock on.
3. `03-large-tick-and-taps.png`: before and after ticking a to-do from the widget, the 44 x 44 pt tick targets drawn dashed, and what the three kinds of tap do.
4. `04-scaled-down-sizes.png`: medium and small on a home screen, the three Lock Screen sizes, StandBy (normal and night mode). Captions say what each drops.
5. `05-mac-large-and-extra-large.png`: a Mac desktop with the large (364 x 382) and extra large (728 x 382) widgets and the live floating skyling.
6. `06-large-light-dark-tinted-clear.png`: light, dark, tinted, clear.
7. `07-all-sizes-compared.png`: every size at true scale on one page, with a keeps/drops table.

The generator is in `src/` (`pages.ts` makes the pages, `shot.mjs` photographs them); `contrast.txt` has the measured text contrasts.

## Layout of the large widget, top to bottom
Sky and arc (the closed wheel, drawn flat), a horizon, then the water: "NEXT", the next thing with its icon, its time and "in 2 h 20 min", then 3 rows, then "+N later today". Each row: pixel icon (a to-do's icon is its tick box), words, time. A tap on a row opens that stop; a tap on a box ticks; anywhere else opens Today.

## 44 pt tick targets (owner's addition b)
To-do rows are 44 pt tall with a 44 pt wide tick slot. That cuts the large widget from 4 rows to 3 plus a "+N later today" line (still 4 on a Max phone is not possible either: 382 pt only adds 28 pt). The picture is drawn that way. Medium has no ticks (two 44 pt rows do not fit next to the next-thing block), so it shows plain rows.

## Apple's sizes and rules (read from Apple's own pages, 2026-12-06)
Sources: HIG Widgets https://developer.apple.com/design/human-interface-guidelines/widgets (read from its page data `.../tutorials/data/design/human-interface-guidelines/widgets.json`); WidgetFamily https://developer.apple.com/documentation/widgetkit/widgetfamily; Keeping a widget up to date https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date; Adding interactivity https://developer.apple.com/documentation/widgetkit/adding-interactivity-to-widgets-and-live-activities; Linking to app scenes https://developer.apple.com/documentation/widgetkit/linking-to-specific-app-scenes-from-your-widget-or-live-activity; Liquid Glass and accented rendering https://developer.apple.com/documentation/widgetkit/optimizing-your-widget-for-accented-rendering-mode-and-liquid-glass; removable backgrounds https://developer.apple.com/documentation/widgetkit/displaying-the-right-widget-background.

**iPhone home screen sizes (pt), HIG "iOS dimensions" table:**

| Screen (portrait) | Small | Medium | Large | Circular | Rectangular | Inline |
|---|---|---|---|---|---|---|
| 430 x 932 (Max) | 170 x 170 | 364 x 170 | 364 x 382 | 76 x 76 | 172 x 76 | 257 x 26 |
| 393 x 852 (standard, used in the pictures) | 158 x 158 | 338 x 158 | 338 x 354 | 72 x 72 | 160 x 72 | 234 x 26 |
| 375 x 667 (smallest, SE) | 148 x 148 | 321 x 148 | 321 x 324 | 68 x 68 | 153 x 68 | 225 x 26 |
Other rows exist (428, 414, 390, 375 x 812, 360, 320). The same table lists 375 x 812, 360 x 780 as 155 / 329 x 155 / 329 x 345.
- Contexts: small, medium, large on iPhone Home Screen and Today View; extra large is not supported on iPhone (iPad, Mac, Vision Pro only). Accessory circular, rectangular, inline: iPhone Lock Screen.
- StandBy: two small widgets side by side, scaled up, background removed; night mode renders monochrome red. CarPlay uses the same small widget.
- Content margins: 16 pt standard, 11 pt tighter, smaller on the Mac desktop and the Lock Screen. Text 11 pt or larger.
- Styles: light and dark are full colour; clear and tinted (iOS home screen) render the widget in the "accented" mode, which removes the background, desaturates, tints primary and accented content white and adds Liquid Glass for clear. A widget should: put its background in `containerBackground(for: .widget)`, read `widgetRenderingMode`, mark the accent group with `widgetAccentable`, render images with `widgetAccentedRenderingMode(.desaturated)` (not full colour, which Apple says is for media art), and not rely on colour alone. Lock Screen and StandBy night use the "vibrant" mode.
- Interactive: Button and Toggle backed by App Intents in small, medium, large, extra large (and accessory sizes per Apple's list). `perform()` runs in the widget's process by default, the timeline reloads after every interaction, buttons are inactive on a locked phone. Rows that open the app are `Link`s (small and larger) plus one `widgetURL`.
- Refresh: a budget, typically 40 to 70 reloads a day for a widget the person often views (about every 15 to 60 minutes), entries at least about 5 minutes apart, free while the app is in the foreground, `reloadTimelines` from the app.

**Could not confirm from Apple's pages:**
- Any Mac desktop point size. The HIG has no Mac table (its other tables are iOS, iPadOS, visionOS, watchOS). The Mac pictures use the iPhone Max sizes (364 x 382, the size the existing desktop box already uses) and an ASSUMED extra large of 728 x 382 (twice the large's width). The HIG iPad extra large is 726 x 350 or 795 x 378.5, different.
- The iPhone 16 Pro / 17 Pro / Max screens (402 x 874, 440 x 956): not in the HIG table, so their widget sizes are unknown.
- StandBy's exact scaled size, the widget corner radius (Apple gives none; 22 pt on phone and 20 pt on Mac, the desktop box's, were used), and whether the ADR's claim that "an interaction does not count against the refresh budget" is true. Apple's page only says an interaction guarantees a timeline reload.

## What is sample data and what is drawn how
- All people, classes, shift, assignments, times: made up (Tuesday 8 December 2026; Calculus, Chemistry, a Target shift, two to-dos, "Study group").
- Real, from the app's code: the five skylings' pixels (`pixels()`), the pixel icons (`pixelPaths`, `art.ts`), the sky's colour stops (`skyAt`), whose-moment rule (`skylingAt`), sun times (`sunTimes`).
- Drawn flat for this concept, not from the wheel's engine: the arc (a schematic of the closed wheel's sun path, 6 AM to midnight by day, sunset to sunrise at night), the horizon and the water. The phone, Mac, Lock Screen and StandBy frames are generic illustrations, not Apple art; the app icons beside the widget are blank placeholders. The font is Inter standing in for the system font.

## Findings
- **For the builder (contrast, owner's addition a):** the existing small and medium widget (`ios/App/SkylingsWidget/SkylingsWidget.swift`) draws white text over its day gradient. White on #5A9AE0 is 2.9:1 and on #2A76D0 is 4.6:1 (needs 4.5; checked in `contrast.txt`), and the golden-hour and dawn stops are worse. The design fixes it by keeping the sky for the picture and setting every word on the "water" under the horizon: the sky's top colour deepened until the muted text reaches 4.6:1 (measured 5.6 to 12.1:1 in every picture, `contrast.txt`). The gold "NEXT" label is checked the same way. This applies to the small and medium widgets that exist today.
- Clear and tinted: contrast over a clear (glass) widget is up to the system and the wallpaper; we can only keep text white, solid greys and a soft shadow. Unproven until tried on a device.
- The stops on the arc cannot all show on a 300 pt arc: crowded ones become small dots and the list carries every item.
- On-arc icons for to-dos reuse the day clock's blue check, which can be mistaken for the green "done" check. Probably worth a different icon on the widget only; not decided here.

## Interactivity: what a tick really costs
Today the widget holds no sign-in (docs/native-app-plan.md on `ios/native-health-widget`: the signed-in web view hands the widget one line through the App Group; the widget makes no request). A tick must reach the server from the widget's own process, so it needs:
1. A scoped, revocable widget token (a new hash-stored key like the Apple Health key, allowed to tick to-dos and read the day's rows, nothing else), minted by the signed-in app and kept in the shared Keychain access group (needs the App Group and Keychain Sharing capabilities on the paid Apple account).
2. A tick endpoint (idempotent `done: true/false` by item key, the same service as the card's Done, star included, with its own rate limit), and an App Intent in the widget that calls it, then reloads the timeline.
3. Sign-out, password change, suspension, the under-13 lock and deletion must revoke the token (the same rules as the Health key), and the widget must show the plain "Open Skylings" state when the token is gone.
4. Because the widget would then fetch itself, it can refresh the day on its own timeline, and that counts as "opening the app" for the 7-day idle rule unless decided otherwise.
**First step, no token:** the read-only large widget: the same pictures, rows that open the stop, and no tick boxes (a to-do shows its box icon as a plain picture). The app keeps handing the widget a richer snapshot (the day's rows, privacy-checked) through the App Group. The widget cannot celebrate with sound or a burst; with a tick it would get a jumping skyling and a star for about 5 minutes through dated entries (picture 3).

## Rules checked
No money on any widget and nothing private with the Money lock on (picture 2, right). Pixel icons only, the night is the soft moonlit blue, no boxes or gloss on the full-colour widget, nothing overlaps (crowded stops become dots), text 11 pt or larger and at least 4.6:1 on its background in the full-colour styles. "Skylings", never "LifeFlow" or "assistant". Today's rules for what is next: time order, done and ended work never next.

## Decisions for the owner (at most 3)
1. **Which first: read-only large widget, or the large widget with ticks?**
   Recommendation: build the read-only large widget first (it matches the Mac box's look and rows, needs no new sign-in, and replaces the small and medium widget that fails contrast), and ship ticks only after a separate yes for the widget token, because a token on the phone is a new credential and it needs the paid Apple account's Keychain Sharing.
2. **"Show names on my widgets": add the one setting?**
   Recommendation: yes, default off. Off keeps today's rule (course and job names only; events and to-dos read "Something" and "To-do"), on says plainer titles but still hides anything with money or health words, and the Money lock always makes everything generic. A day full of "Something" and "To-do" is weak, and the setting lets the person who lives alone choose names while the default protects everyone else.
3. **Which sizes to offer?**
   Recommendation: offer large (the hero, same as the Mac box), small (skyling plus the next thing) and the Lock Screen inline and rectangular lines; skip medium, which is the weakest (no arc, no ticks), skip the circular ring at first, and offer the Mac's extra large only after a Mac is available to confirm its size.
