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
