# LifeFlow for Mac: what done means

Owner's yes, 2026-12-01: "I want to see this in real life ... pristine, functionality perfect, looks exactly like the app." macOS first, Windows later.

## What it is
A small app that keeps the person's own skyling on their screen, with the day's wheel and timeline floating beside it. It is the same LifeFlow: the windows are web pages from the real app (`/desktop/...`), built from the app's own skyling, wheel, timeline and reply components and the same services. Nothing is re-drawn or invented for the desktop.

## Parts (each ends in a working, tested state)
1. Sign in once. The app opens LifeFlow's own sign-in in the person's browser, so passkeys, two-step and every rule in CLAUDE.md "Sign-in security" apply unchanged. After sign-in the person taps "Connect" on `/desktop/connect`; the site mints a single-use, 60 second, hashed code bound to them and to a PKCE challenge the app sent first, and hands it back over `lifeflow://auth`. The app sends the code with its verifier to `/api/desktop/exchange` and gets its own session, kept in Electron's session store. Sign out in the menu bar ends it at the server.
2. The skyling window: transparent, frameless, always on top, draggable, remembers its place, click-through except the character. A click opens a chat bubble; messages use `/api/jarvis/chat` with all its limits and the AI gate. Answers show in the app's own reply card. It thinks while answering and waves when done.
3. Floating wheel and timeline windows: the real day clock from the same services as Today, refreshed on focus and every minute, interactive; a tap on a stop opens it in LifeFlow.
4. Moments: a to-do ticked, a star claimed or something saved (anywhere) makes the skyling celebrate and plays the app's own star or sun animation, fed by a small authenticated feed over existing records.
5. Polish: menu bar pixel sun (Show skyling, Wheel, Timeline, Open LifeFlow, Start at login, Sign out); reduced motion keeps reactions; night look; crisp at 2x; windows keep clear of the menu bar and Dock.
6. Builds: a manual GitHub Actions workflow builds an unsigned macOS zip. Signing is described in `docs/desktop/SHIP.md`.

## Edge cases
- A code is used once, expires in 60 seconds, needs the matching verifier, and is refused for a session that skipped the second step. Wrong verifier or reuse gives the same neutral answer.
- A desktop session is marked as one that skipped the second step, so it never opens `/admin` or HQ and can't mint another connection.
- Waitlist, under 13 lock, suspension and deletion apply as for any session (the session layer decides, not the app).
- Offline or signed out: windows show a calm "Connect LifeFlow" state, never made-up content. Money stays behind the Money lock.
- The wheel and timeline never show data the web app would hide.
- Reduced motion: reactions still play, nothing else moves.

## Out of scope now
Windows and Linux builds, code signing and notarization, auto update, a Dock icon, widgets in the system's own widget gallery, any new AI path.

## Added 2026-12-01 (ADR 0036 addendum)
The page is the widget (one corner radius, the sky to every edge), ticking and opening stops from the widgets with the app's own actions and Undo, changes showing everywhere within seconds, and live voice with the skyling's mouth following its audio (microphone only, only after a tap).

## Added 2026-12-02: calm, one box, press and drag (owner, after living with it on a MacBook Air)
What he found: the panels covered a busy desktop, couldn't be moved where he wanted, stayed on top of every other app, moved whenever the pointer or a trackpad passed over them ("very hard to navigate"), and cost frames. What changed:

**One box, one size.** The wheel and the timeline are no longer two windows with sizes. There is ONE window, "my day box": Today's wheel that opens into Today's timeline, the same `DayClock`, data and actions as the app (`/desktop/box`; the old `/desktop/wheel` and `/desktop/timeline` redirect to it for an older shell). 364 x 382 pt, macOS's large widget, the size where the closed wheel, its words and the next thing fit with room, and the open line has room for the day picker, the tiles and one stop card (the small and medium sizes cut things off or hid the card; the square is the only one that needed neither).
- In the box: turn the wheel, tap it to open into the line, slide the line, the day picker, tiles, "Back to now", fold it, a stop's card with Done (a star and Undo, the app's own action), "Open in <place>", "Next" and "Open in LifeFlow" under the closed wheel.
- Not in the box (opens LifeFlow, or isn't there): Edit (it opens that stop in LifeFlow), "Pin something" (hidden: a sheet doesn't fit a small window and once stayed open, cut off), the separate to-do list (the card's Done covers a tick; "not too much, not too little"). Nothing is ever cut off; a sheet is never drawn in the box.

**Press and drag only.** The wheel turns, the line slides and the window moves only under a press and drag, plus clear taps (open, a stop, a button). A pointer passing over it and a trackpad or mouse wheel passing it move nothing (`data-press-only`, engine `PRESS_ONLY`: the wheel and the line's own scroll are stopped). The empty frame (the top edge with its close button, the sides, the bottom) carries the whole window with a grab cursor, grabbing while it moves (`panel-drag.ts`: one move per frame, lands on the tidy grid).

**Calm and optional.** Only the skyling shows by default, for new installs and for installs that had turned the wheel and timeline on automatically (turned off once, `calm.cjs`). The skyling's one-time hint says the box comes from its right-click menu. The box is a widget, not a companion: an ordinary window level, so other apps cover it, on every desktop (Space). The skyling is the companion: on top by default, with "Keep <name> on top" in its right-click menu and in Settings. Both follow the person to every desktop.

**Nothing can be lost.** Closing a window hides it and says once, in plain words, how it comes back (a dialog, `HIDDEN_NOTE`). Opening LifeFlow again brings back whatever is set to show, and the skyling in any case, and opens the menu. The Settings door "On your Mac" (`/settings/mac`) sends `lifeflow://show?skyling=1&box=1&top=1` links; the shell reads only those three names with an exact "1" or "0", ignores everything else, needs a signed-in app and never navigates a window from a link (`parseShowLink`). A web page can't see the app, so the door words each switch as two actions ("Show on my desktop" / "Hide"), never a lit toggle; it also holds the download (`MAC_APP_DOWNLOAD_URL`, a placeholder path until the zip has a public home). "Start at login" is on by default for a new, packaged install. Quit is only in the menu and says what it does.

**Frames.** These windows use no `backdrop-filter` (the app's glass blur is turned off inside `.lf-desktop`), animate transform and opacity only, hold every animation and the sky's timers still while nobody is looking at or touching the window (`use-panel-idle.ts`: pointer over it, focus, or touched in the last 6 s), and look less often (moments every 15 s, page every 5 minutes) while idle. The cost that mattered: the rain and snow layers moved a background by `background-position`, repainting the whole layer every frame; they now move by transform. Measured with `desktop/tests/perf.mjs` (Electron under a 2880 x 1800 virtual display, 2x): the wheel window had 86 of 148 frames over 20 ms and 51.8% of a core untouched, and 40 of 128 over 20 ms in a drag; the box has none over 20 ms in either, and about 3% untouched.

## Sees your screen (owner's yes, 2026-12-02; design pending his okay on the pictures)
Pictures: `docs/design/2026-12-02-sees-your-screen/` (00 to 11, drawn from the app's own skyling engine, pixel icons and clouds; made-up sample data only; `src/` rebuilds them). Owner's standard: "pristinely built ... don't over-engineer ... simple and works on all devices ... works perfectly." We take the idea (a helper that sees what you point at), never another app's look, words or controls (`docs/research/2026-12-01-heyclicky-first-run.md` section 11).

### What it is
Ask the skyling and it looks at your screen, once, for that one question. It never looks unasked. One moment, three places:
- **Mac app:** hold a key and talk, or press and hold the skyling. Looks at the screen under the pointer, or only the part you circle.
- **Laptop browser:** no global key. Press and hold the skyling or the "Look at my screen" button; the browser asks which screen or window to share, every time.
- **Phone:** a phone can't share its screen, so the same moment runs on a screenshot or photo they attach: attach, circle with a finger, the same card.

### The key, and why
**Hold Right Option (⌥).** Held alone for 350 ms it calls; releasing it ends the look. Pressing any other key during that time cancels, so Option accents still type.
- Why not Option+Space (the COO's first idea): it is Alfred's and often Raycast's default, and it types a hidden non-breaking space into any text box. Control+Space switches keyboard language (many students have two). Command+Space is Spotlight, Option+Command+Space is Finder search.
- Why a bare modifier: it types nothing and clashes with no app's shortcut.
- The cost: Electron's `globalShortcut` has no key-up, so holding needs a key-state watcher (a small native listener), which macOS gates behind **Input Monitoring**, a third permission after screen and microphone. It only sees that Right Option is down, never which letters are typed (the listener drops everything else at once; a test proves it).
- If they decline it: press and hold the skyling, or "Look at my screen" in the menu bar. Nothing else changes. The key is fixed for now (no key setting).

### Flow and states (one state machine in the shell, `look-state.cjs`, shown by the picture numbers)
`rest` → `called` (key held 350 ms, or skyling pressed 350 ms: picture 01) → `looking` (listening, edge glow, "Ray is looking at your screen. Let go to stop.") → optional `circling` (picture 03/04) → `released` (key up: capture stops, glow fades; picture 02) → `reading` (skyling thinks) → `answering` (mouth moves, reply card; Put-on-sky card, picture 05) → `rest`. Cancel from anywhere with Esc or by letting go before 350 ms (nothing is captured, nothing is sent).
- **Call (01):** the skyling rises from its horizon like the sun; the screen edge glows softly (`pointer-events: none`, transform and opacity only, an amber inset glow); the words you say show as you say them; a pill under the menu bar says it is looking. The pill and the glow are the always-visible indicator: no look without them.
- **Looking ends on release (02):** one frame is taken at release (not a stream), the glow fades.
- **Circle (03, 04):** press-and-drag draws the cloud lasso (sun-colour line with ink edge, a little cloud at the pen). Let go of the drag and the loop closes itself. Two buttons stay under it: "Use whole screen" and the words you speak or type. No circle drawn means the whole screen.
- **Pin this (05):** after a circle, "Pin this" (or saying "pin this", matched by a fixed word list, anything else is a question) reads that part with the existing schedule-from-a-picture reader and shows what it found: "4 shifts this week. Put them on your sky?", one row per item, rows can be fixed or dropped, "Put them on my sky" saves, "Not now" throws it away.
- **Landing (06):** yes saves through `setUpSchedule` with the app's normal Undo; the day box and timeline refresh through the existing moments feed; the new item glows for 2 seconds; the skyling plays the star (`cheerSkylings`, the star only; a sun only when really earned).
- **Connect the dots (07):** see below.
- **Point (08):** see below.
- **Reduced motion:** the glow and the rise appear and fade without moving; the skyling's reactions still play (the one exception in CLAUDE.md "Motion"); the flight along the arc does not move, the skyling is at the spot with a fade.
- **Errors, in plain words, never raw:** permission missing ("Ray can't look yet. You can still tell Ray what's on your screen, or attach a screenshot."), nothing readable ("I couldn't read that. Try circling a smaller part."), limit reached (the app's existing limit wording with the date it opens), offline ("Connect LifeFlow").

### Connect the dots out loud (picture 07)
Facts come from our own code, never the model: the agenda and `tonight` for what is on that day, the sky rules' free-gap finder (`briefing/sky-rules.ts`, gaps of 45 minutes or more) for room, and the due dates just read from the circle. The rule: a new due item whose evening (or the night before) holds a shift or class that leaves under 3 free hours gets one offer: the largest free block before it, up to 3 hours, in the evening. The line is a fixed template with real day names and times (in `lib/jarvis-voice.ts`), so it costs nothing and cannot invent. "Block 6 to 9 PM" runs the existing booking with Undo. With no free time found, or no clash, nothing is said. The model is not asked.

### Pointing (picture 08)
When the answer is about a place on the picture, the reply carries a normalized point (0 to 1, in the picture's own frame) from a client-side-only tool `point_at_screen` (no effect except drawing, added only to a turn that has a look, listed in its own tool group). The shell maps it to screen pixels with the capture's bounds, clamps it inside them, and the skyling flies a small bezier arc from its home to that spot (700 ms), rings it and points (a new `point` pose, the one new drawing; the arm is drawn in code on the 24 x 24 grid). It goes home after 6 seconds, on any click, or on Esc. Never a guess: a point outside the captured area is dropped; for Pin this, the rows' boxes come from the reader.

### Personality (picture 11)
Poses stay drawn in code. Ray bounces in and points with a bounce; Goldie glides in slowly and points steadily; Twinkle pops in with a twinkle and sparkles trail the arc (stars, never across the face); Dreamy rises slowly, speaks softly and yawns at night (`sleep` frames at the end of a long look). The mouth moves from the audio level (the existing `talk` frames); it thinks and listens with the existing poses; it plays the star when something it helped with gets done (a pinned item ticked, or a block kept). Which skyling is up follows `skylingAt`, as everywhere.

### What is sent to the AI, kept, and thrown away
- **Sent:** only the circled area (the loop's bounding box, with everything outside the loop painted plain white before it leaves the shell) or, when nothing is circled, the whole picture of the chosen display or window. Downscaled so the long side is at most 1280 px, JPEG quality 0.8 (about 150 to 250 KB). Plus the person's words, as for any chat turn. One display only; LifeFlow's own windows are left out of the capture (`setContentProtection(true)` on them).
- **Not kept:** the picture lives only in memory in the shell and in the one request. No file is written, no temp file, nothing in the database, not in `ai_usage`, `jarvis_runs`, error reports or logs (numbers only). The chat history keeps the words and a line "(looked at your screen)", never the picture. After the answer or on cancel, the buffer is dropped.
- **Not trained on:** the request goes out with storage off (`store: false`) on the same provider path as every other call, and nothing from a look is ever used for training; the AI-permission box in Settings applies (no look without it, asked first in the same words as chat).
- **No memory from a look:** a look never writes a memory, a goal or anything else on its own. Only what they say yes to on a card is saved, through the usual services.
- **Money and private pages:** they asked, so it reads; nothing from it is saved except what the card shows and they approve, and it is not offered under a Money lock as a way to read money (the Money lock stays on for Jarvis money tools; a look of a bank page answers with words only, saves nothing money-shaped).
- The privacy page, Settings and the first-time card say all of this in the same plain words.

### Cost per look (ADR 0035 applies; prices from settings only, never hard-coded)
- A question about the screen = one normal chat turn plus one picture: about 1,100 input tokens for the picture at 1280 x 800 (a circled part is cheaper), plus the usual context. It runs on the main model (reading a screen is never a "low" turn: `effort.ts` must not choose the small model when a picture is attached), so plan on about 1.5 to 2 times one normal chat turn.
- A Pin this = one reading of the circled part by the existing schedule reader (the same cost as the setup picture), and no chat turn.
- Connecting the dots and pointing cost nothing extra (our code; the point rides in the same reply).
- Dollars are counted only where prices are set; none are set yet, so the COO works the dollar figure out as tokens x the set price once `JARVIS_PRICE_*` is filled, and the cards say "Not measured" until then, never 0.
- Limits: every look goes through `reserveAi` with `{ userId, door: "screen" }` and writes one `ai_usage` row, numbers only. It counts as one message plus one document against the testing limits; the owner sets whether a looks-per-day limit is added (suggested: 20 a day in testing). A Pin this counts as one document. Every model call carries an output cap; the voice minutes of a spoken question count as voice, as today.

### Permissions, asked when needed, in plain words
Asked one at a time at the moment each is needed (the first-time card, picture 00, only tells them what is coming):
1. **First look, Mac:** "To look, LifeFlow needs your Mac's OK to record the screen. Nothing is recorded or kept. Open Settings, tick LifeFlow, then reopen it." (macOS needs a relaunch after this one; the skyling says so.)
2. **Turning the key on, Mac:** "To notice the key you hold, LifeFlow needs your Mac's OK to watch keys. It only sees that Right Option is down, never what you type."
3. **Speaking:** the microphone ask that exists, only while the key is held or they pressed the skyling.
4. **Laptop browser:** LifeFlow's own sheet first ("Show Goldie this window? Your browser will ask which screen or window to share. You pick, every time."), then the browser's own picker. The capture takes one frame and stops the share at once, so the browser's sharing light shows only for that moment.
5. **Phone:** the photo or file picker; nothing else.
Settings > On your Mac gets one switch pair for "Look when I ask" (Show on / Turn off), no lit toggle (same rule as the box). Off means no key, no look, and the skyling's press does the old thing.

### What it never does
- Never looks unasked, never looks in the background, never looks at a second display or window you didn't choose, never looks after release.
- Never keeps, uploads on its own, logs, or trains on a picture.
- Never types, clicks, scrolls or opens things in other apps.
- Never saves anything without a yes on a card; never reads pay from a schedule (the reader's rule); never guesses an unreadable time.
- Never writes, solves or checks graded work (ADR 0016): a turn with a screen picture is always in coach mode (explain, quiz, plan; no answers to a quiz or exam question on screen), whatever the words say, because the picture might be an exam. New cases go in `tests/unit/integrity.test.ts`.
- Never shows the picture back to anyone, and never puts a screen's text into a push, an email or a memory.
- Never covers what you are looking at with its own words: the reply card and the pill keep clear of the circled area (the "nothing lies over anything" rule; checked by an e2e).
- Words: "skyling" only, never "assistant", "AI" in marketing, or a model's name.

### Build order (each step ends working and tested)
1. **Call, look, answer (voice or bubble).** The state machine and its glow, pill and rise; the key listener (with the press-and-hold skyling and the menu item as the fallback); one-frame capture of the display under the pointer, downscaled, in memory; the chat route takes one picture on a turn (the same attachment path as photos) with the `screen` door, coach mode forced and the history line; the answer in the existing reply card, spoken when the question was spoken. Also the laptop browser path (`getDisplayMedia`, one frame) and the phone's attach path, all into the same route. Technical check first: whether the live voice model accepts an image item; if not, a spoken question is turned into words first and the answer shows as captions and is read back by the voice only after the text is ready.
2. **Lasso, then Put them on your sky.** The cloud lasso (mouse, trackpad, finger), the crop-and-white-out, "Pin this", the reader extended with one new kind, assignments with a due date (name, course if shown, date, time; saved as to-dos or assignments through the existing services), shifts and classes through `set_up_schedule`; the card, landing, Undo, glow. Then connect-the-dots.
3. **Pointing and the arc.** `point_at_screen`, the `point` pose, the flight, reduced motion.
4. **Personality.** Per-skyling arrivals, sparkles, the yawn, star on a finished helped item.

### Tests that prove each step (fake model and a fixture screen; no paid AI)
- Unit: the state machine (a hold under 350 ms captures nothing; release stops; another key cancels; Esc cancels; no capture without a held key or pressed skyling); the key listener passes only Right Option's down and up (every other key is dropped, asserted by a fed key stream); the crop-and-white-out (pixels outside the loop are plain white, inside are unchanged; long side at most 1280); the picture is never written (a temp-directory snapshot before and after, and a spy on `fs`); the dot-connect rule (clash, tight evening, no free time: silent; the offered block is inside the free gap); the pin word list; `point_at_screen` clamping and bounds; reduced motion; the screen-turn is never "low" effort and always in coach mode; integrity cases with a screen.
- Integration: `reserveAi` and the `ai_usage` row with door `screen` (numbers only, cost empty when no price); the limit words with the date; the chat route stores no picture and the history line only; `store: false` in the request; the reader on a fixture schedule picture (4 shifts, pay never read, an unreadable time dropped) and a fixture assignments picture; Undo removes exactly what was added; no memory is written by a look; the schedule rows have no cross-user access (RLS unchanged).
- e2e (Playwright with Chrome's fake screen-capture flags): the laptop-browser flow (sheet, picker, one frame, share stopped, lasso, card, save, landed on the day box, Undo); phone width 390 x 664 (attach, circle, card, nothing cut off or covered); dark mode and Extra large text; the glow ignores the pointer; the reply card keeps clear of the circled area.
- Electron (`desktop/tests`, the existing harness with `desktopCapturer` stubbed to a fixture picture): called, looking, released, answered end to end; the glow shows only while held; own windows excluded from the capture; permission-denied words; frame times (no frame over 20 ms during the glow and the rise, as the box's `perf.mjs`).
- One real-model try-out only with the owner's yes first (about 10 calls: 5 looks, 5 pins), per the AI spend rule.

### What NOT to build
No always-watching, no periodic or background looks, no screen history or "what was I doing", no saving or sharing screenshots, no recording of video or audio of the screen, no multi-display stitching, no typing, clicking or scrolling in other apps (maybe later, with its own design and yes), no OCR store, no reading of other apps' window lists, no new key settings, no Windows or Linux yet, no new voice, no Canvas login or scraping (the circle is the connection), no new page or tab.

### Owner decisions this needs
1. The key and its third permission (Input Monitoring) against a simpler tap-to-start; the design assumes Right Option held.
2. A looks-per-day limit in testing (suggested 20) and what counts after launch.
3. Pinned assignments saved as to-dos or as assignments (suggested: assignments when a course is shown, else to-dos).
4. A real-model try-out (about 10 calls).
Before launch: a legal and plain-words read of the screen privacy text (PLAN section 9), and a check that macOS's Screen Recording prompt wording fits the build's usage text.

### Owner's decisions (2026-12-02)
Yes to the whole design, and to all four choices: hold Right Option (press and hold the skyling as the backup when Input Monitoring is declined), 20 looks a day while testing, a circled assignment saves as an assignment when its course shows (else a to-do), and one real-model try-out of about 10 calls before he uses it. His conditions, which win over the pictures:
- **Calm motion.** Animations of the skyling (rising, moving, pointing) are small and short. No arc: it simply glides straight to the spot, or appears there, and back. Transform and opacity only; reduced motion means it appears in place.
- **Never in the way.** Nothing covers what the person is working on longer than needed: the glow is a thin edge, the looking note is small and leaves the moment the key is let go, the card sits beside the circled area (never over it) and goes away on its own after an answer if untouched. Click-through everywhere except the skyling and its card.
- **Never crowded.** At most one card and one note on screen at a time; the day box, the skyling and a card never overlap (the existing `settle()` rules). When something new appears, the older one goes.
- **Efficient.** Nothing runs while it isn't called: no capture, no timers, no animation loop. One capture per look.
- **The pictures are a guide, not a contract.** Build it simpler where simpler works as well.

### The key: Option + Z (owner, 2026-12-02)
The owner picked **⌥ Z** (Option + Z) instead of holding Right Option (⌥ Space is ChatGPT's). It is a global shortcut (`globalShortcut`), so no Input Monitoring permission is needed: press ⌥ Z to call the skyling (it rises, the edge glows, it listens and looks), and it stops on its own when you stop talking, or when you press ⌥ Z again or Esc. Pressing and holding the skyling still works the same way. If another app has taken ⌥ Z, the shell skips it quietly and the right-click menu says the key is taken. Side effect to note in Settings: while LifeFlow runs, ⌥ Z no longer types its special character (Ω on a US keyboard).
