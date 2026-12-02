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
