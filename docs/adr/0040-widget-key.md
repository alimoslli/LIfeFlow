# 0040: The widget's own key, its day, and the pictures of the real clock

Status: built on `claude/widget-v2-server`, not merged (owner's yes on the pictures, 2026-12-07; the COO reviews, then QA).

## Decision

- The iPhone widget fetches its own day, so it needs a credential the page does not have to hand over each time. It gets **its own key**, `lfw_` + 43 characters (32 random bytes), made by the signed-in app on its own (`POST /api/native/widget-key`, session only, 10 an hour), handed straight to the app's plugin and kept in the Keychain. Only its SHA-256 is stored (`widget_keys`, migration `0096`, row-level security forced). A key is found by its hash before any user is known, through one narrow policy (`key_lookup`: only the row whose hash the transaction names, `app.widget_key_hash`).
- The key is **not a sign-in**. It opens exactly three routes: `GET /api/widget/day`, `POST /api/widget/tick` and `DELETE /api/native/widget-key` (itself). The session layer reads cookies only. `tests/unit/widget-key-scope.test.ts` fails if any other file resolves a key, and `tests/integration/widget-v2.test.ts` calls the other routes with a real key and expects 401.
- A key call never counts as opening the app (no `sessions` row is touched), is refused for a suspended, age-locked, waiting or deleted account, is limited per key (day 120 an hour, tick 60 an hour), and a failed lookup counts against the network, not a person.
- **Revoked** with the app's Health key (`removeAllNativeDevices`: admin sign-out everywhere, suspension, password reset), on a password change, "sign out others", starting two-step over, sign-out in the app (the key removes itself by Bearer, so it works after the session ended), Settings > Notifications > Widget on this phone > Remove, the under-13 lock (the table is swept) and deletion (cascade).
- **The day payload** (`services/widget-day.ts`) feeds the Lock Screen and the Live Activity, so it follows the old line's rules (`lib/widget-line.ts`): a title is said only when a record of its own names it (a course, a job) and it is plain; course codes, sections and terms are cut (`cleanCourseName`); a to-do is only "To-do"; **everything is generic when the Money lock is on** (whether or not it is unlocked right now); no place, no money, no health words; icons are chosen from the plain title, never the free text.
- **Pictures**: the day clock's real engine is drawn offscreen in the web view at chosen moments (`data-frozen-now` holds its clock still), read back as PNG (`lib/dom-png.ts`, an SVG `foreignObject` drawn on a canvas, no library), with the count bubbles and words hidden, and handed to the widget through the App Group (`NativeWidget.setFrames`). If the web view refuses, the widget draws its plain sky.

## Not decided here

- The widget's links are `https://<host>/today?stop=...` and `/jarvis?voice=1`. `/today` redirects to Today, but the link file (`aasa.ts`) lists only what must open the app; whether these paths open the app is the owner's call (a change to what opens the app).
- Live Activity sending from the server (APNs `liveactivity` push) is not built; the tokens are collected (`live_activity_tokens`, sealed).
