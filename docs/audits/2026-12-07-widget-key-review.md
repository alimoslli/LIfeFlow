# Security review: the iPhone widget key (`lfw_`) and widget v2

Date: 2026-12-07. Reviewer: Quality & Security. Subject: branch `ios/widget-v2` at `86da891b` (identical to `claude/widget-v2-server`),
diffed against `origin/main` (`4428f572`). ADR: `docs/adr/0040-widget-key.md`.

Tests run on a non-superuser database (role `appnorm`, no BYPASSRLS, database `wkreview`):

- `tests/integration/widget-v2.test.ts`, `widget-next.test.ts`, `tests/unit/widget-key-scope.test.ts`, `widget-own-title.test.ts`,
  `widget-hosts.test.ts`, `widget-frame-page.test.ts`, `native-widget-glue.test.ts`, `native-widget.test.ts`, `widget-line.test.ts`,
  `widget-course-name.test.ts`: 10 files, 126 tests, all pass.
- `tests/integration/isolation-every-table.test.ts`, `isolation.test.ts`, `onboarding.test.ts`, data export, admin, two-factor: 8 files,
  96 tests, all pass (FORCE RLS and the under-13 sweep guard pick up both new tables).
- A direct probe of `ownTitle` (below) and a direct SQL check as `appnorm` (`relforcerowsecurity` true on both tables; the `key_lookup`
  policy matches nothing without the setting and is an equality, so it cannot be widened by a pattern).

## Verdict: pass with fixes

The credential itself is sound: minting, storage, scope, RLS, revocation and logging all hold, and each is proven by a test. One finding
blocks the gate: the day payload the widget, the Lock Screen and the Live Activity show now prints a to-do's or event's own free-text
title through a denylist, and the denylist lets health, legal and intimate titles through (finding F1). That breaks this review's
item 6 ("no health titles") and contradicts the branch's own ADR.

## Item by item

1. **Minting: pass.** `POST /api/native/widget-key` (`src/app/api/native/widget-key/route.ts` POST): refuses any request carrying a
   Bearer header, then requires `getSessionUser()` (so waiting, suspended and age-locked sessions get 401), `assertSameOrigin`, 10 an
   hour per person (`widget-key:<userId>`), a strict device name. Key = `"lfw_" + randomBytes(32).toString("base64url")` (256 bits from
   the CSPRNG, 43 characters, `src/server/services/widget-keys.ts` `createWidgetKey`). Only `sha256(key)` is stored; the raw key is in the
   response body once with `cache-control: no-store`; the audit row says only `widget.key_created`. A new key revokes this phone's earlier
   one; at most 10 live phones. Tests: widget-v2 "is made by the signed-in app only, once, in the body; only its hash is kept",
   "a widget key can never make a key ...", "keeps at most ten phones", "is limited to 10 a hour per person".
2. **Scope: pass.** `widgetCaller` (`src/server/auth/widget-auth.ts`) is imported only by `api/widget/day` and `api/widget/tick`;
   `revokeWidgetKeyByRaw` only by `api/native/widget-key` DELETE. `sessions.ts` and `current-user.ts` never read `Authorization`. A
   malformed Authorization header never falls back to the session (`bearerOf` returns `""`, refused). Proxy (`src/proxy.ts` PUBLIC):
   the three entries match their exact path or a child; the only routes under `/api/widget/` are `day`, `tick` and `next`, and `next` is
   not covered (`/api/widget/day/` is not a prefix of `/api/widget/next`); there is nothing under `/api/native/widget-key/`. Tests:
   `widget-key-scope.test.ts` (source guard), widget-v2 "every other route that asks who is calling refuses it" (7 routes return 401 to
   a real key, `validateSession(key)` is null), `widget-hosts.test.ts`.
3. **Revocation: pass, with gaps outside the credential.**
   - App sign-out: `clearOfflineData` -> `clearWidget()` (`src/lib/native-widget.ts`) sends `DELETE /api/native/widget-key` with the
     session and this phone's device name before the session ends, then the plugin's `clear` deletes the Keychain item. The Bearer
     self-removal also works (test "removes itself by Bearer with no session"). See F4 for the offline case and the ADR wording.
   - Password change: `changePassword` (`src/server/services/accounts.ts:266`). Test "a password change".
   - Password reset: `removeAllNativeDevices` -> `revokeWidgetKeys` + live tokens deleted (`native-push.ts`). Test "sign-out everywhere
     (admin), suspension, a password reset ...".
   - Two-step restart: `finishTwoFactorRestart` (`src/server/auth/two-factor.ts:299`). Test "starting two-step over".
   - Sign out others: `signOutOthersAction` (`src/app/(app)/settings/actions.ts:87`). No behaviour test (a server action reading
     cookies); covered only by the source guard. See F6.
   - Admin sign-out everywhere and suspension: `admin.ts` -> `removeAllNativeDevices`. Tested; `resolveWidgetKey` also refuses a
     suspended or age-locked owner even if a revoke was missed (test "a suspended or age-locked account's key is refused ...").
   - Under-13 lock: both tables have `user_id` and are not in `KEEP_ON_LOCK`, so `blockUnderAge` deletes them. Test "the under-13 lock
     leaves no key or token behind"; the FK/lock guard in `onboarding.test.ts` passes.
   - Deletion: `ON DELETE cascade` on both tables. Test "deleting the account".
   - Every path that revokes the app's Health key (`removeAllNativeDevices`, the app-key DELETE on sign-out) revokes the widget key too.
   - **The builder's choice on password change** (widget key revoked, Health key and push devices not): right for the widget key, and
     it matches "Other devices were signed out". The inconsistency is the other way round and older than this branch: on `main` a
     password change and "sign out others" leave the app's Health key (which can write health data) and other phones' push registrations
     live (F5). The cost of the builder's choice is that this phone's own key is revoked too and is not re-made for up to 6 hours (F3).
4. **RLS: pass.** Migration `0096_widget_keys.sql` enables and FORCES RLS on both tables with `owner_isolation`. `key_lookup` is
   `key_hash = nullif(current_setting('app.widget_key_hash', true), '')`: equality on a 256-bit hash, set transaction-local
   (`set_config(..., true)`) only inside `resolveWidgetKey` and `revokeWidgetKeyByRaw`, both on a fresh `getDb()` transaction, never inside
   `withUser`; nothing a client sends can set it. `users` has no RLS, so the join in `resolveWidgetKey` is correct. Tests: "hides every
   row from another person ... and from a lookup without the hash", `isolation-every-table.test.ts`.
5. **`/api/widget/tick`: pass.** `tickWidgetTodo` (`src/server/services/widget-tick.ts`) accepts only `[task:|assignment:]<uuid>`,
   looks the row up with `userId = scope.userId` inside `withUser` (RLS as well), then calls `updateTask` / `updateAssignment`, the same
   services Today uses (stars and the daily cap the same). Unknown, foreign or junk ids are the same plain `404 Not found`. 60 an hour
   per key (or per user on a session). Tests: "ticks a to-do through the same service (a star), is idempotent ...", "ticks an
   assignment", "finds only the caller's own to-dos ...", "refuses a bad body, no key, a revoked key; and limits a key to 60 an hour".
6. **`/api/widget/day`: fail on titles (F1); pass on everything else.** Money lock: every title generic whether or not unlocked (test
   "is generic under the Money lock"). Place: event `location` is never read; course and job names go through `plainTitle`. Waitlist
   (`appOpenFor`), suspended, age-locked (`resolveWidgetKey`) and deleted (cascade) all give 401 (tests "is refused for someone on the
   waitlist", "a suspended or age-locked account's key ..."). 120 an hour per key. But the payload's titles for to-dos and non-class
   events are the person's own words through a denylist: see F1.
7. **`/widget-frame`: pass.** `requireUser()` in the layout and `withCurrentUser` in the page (session only, waitlist and lock apply),
   `robots: { index: false, follow: false }`, not in the sitemap, and the global `X-Frame-Options: DENY` plus CSP `frame-ancestors 'none'`
   cover it. It only needs the clock's data but passes the whole day object to the client (F7, low).
8. **Swift: pass, with hardening.**
   - Key only in the Keychain (`WidgetStore.saveKey`, access group = the App Group), never in UserDefaults; shape checked on save and load.
     Accessibility is `kSecAttrAccessibleAfterFirstUnlock`, not `...ThisDeviceOnly` (F8).
   - Host: `cleanHost` allows only a bare lowercase https host (no port, user, path). It is taken from the page's `window.location.origin`
     rather than pinned natively to the app's server hosts (F9).
   - `skylings://open`: `pathFromOpenLink` takes only `path` starting with one `/`, no `//`, no backslash, no control characters, at most
     500; the URL is always `https://<saved host><path>`, so another origin or `javascript:` is not reachable (a percent-encoded `//` is
     decoded before the check and refused). Any app can still send any path on our own host (F10).
   - `renderFrames`: origin must equal the saved host, every path must start with `/widget-frame` and pass `safePath`, at most 48 frames,
     sizes bounded; the offscreen web view has no Capacitor bridge.
   - 401: `WidgetAPI.fetchDay` and `WidgetAPI.tick` call `WidgetStore.clearAll()` (key, host, day, face, ticks, frames).
9. **Live Activity tokens: pass for now.** `token` is `sealedText`; POST and DELETE `/api/native/live-token` refuse any Bearer and need a
   session; deleted by `removeAllNativeDevices`, the under-13 sweep and cascade; never exported (`OMIT_COLUMNS`). Not deleted on app
   sign-out, password change, sign out others or two-step restart (F2: harmless until server sending exists).
10. **Logs and errors: pass.** The raw key is only in the POST response. Rate-limit keys use the key's row id or the IP; the audit rows
    carry no value; `widgetCaller` never puts the bearer in an error; `errorResponse` logs only unexpected errors and a failed query
    carries the hash, never the raw key; the data export omits `keyHash` and `token`.

## Findings

### F1. The widget, the Lock Screen and the Live Activity show private free-text titles (high). Class: fix now, plus needs owner

`src/lib/widget-line.ts:111` `ownTitle`, used at `src/server/services/widget-day.ts:79` (to-dos and every event that is not a class)
and `:138` (the to-do list), prints the record's own title whenever it does not match the MONEY, HEALTH or PLACE patterns. That is a
denylist. The same file's comment on `widgetWords` (line 96) says why the earlier code refused this ("A denylist of private words would
never be complete, so the item's own title is never a candidate"), and ADR 0040 line 11 still says "a to-do is only 'To-do'". Commit
`7cf19ac5` changed it, citing the owner's "real names".

Probe of `ownTitle(title, false)` on this commit. Said as typed: "Ultrasound", "OB-GYN", "HIV test", "Plan B", "Zoloft",
"Pick up Adderall", "Eating disorder group", "NA meeting", "Sober group", "Call parole officer", "Bail hearing",
"Immigration hearing", "Divorce mediation", "Grindr", "Tinder date with Alex", "Text Jamie about the test results", "Collections call",
"SNAP renewal", "Meet Sam 5th & Main". Caught: "Pregnancy test", "Rehab", "Lexapro refill", "Mom's surgery".

Failure scenario: a student adds the to-do "Pick up Plan B", or Google Calendar syncs "OB-GYN 3pm". It appears on the home-screen widget,
in the Lock Screen widget and in the Live Activity, where a roommate or classmate can read it. `.privacySensitive()` in `LockViews.swift`
and `LiveActivityWidget.swift` does not help on the home screen, and it hides the text on the Lock Screen only under some iOS settings.
This breaks the brief's item 6, the "nothing private on a lock or home screen" rule in `widget-line.ts`, and the categories
`NEVER_LEARNED` in CLAUDE.md treats as private (health, legal trouble, relationships, money).

Fix now: put back the allowlist for to-dos and events (kind only, as on `main` and as ADR 0040 says) until the owner decides. Needs
owner: whether "real names" should apply at all, and if so where (home screen only, never the Lock Screen or the Live Activity), and
whether behind a per-phone setting that is off by default. A longer denylist is not a fix.

### F2. Live Activity tokens outlive sign-out (medium, latent). Class: waits for new surface (APNs Live Activity sending)

`clearWidget` (`src/lib/native-widget.ts:161`) and `stopLiveActivities` end the activities on the phone. The server still keeps this
phone's push-to-start row (`live_activity_tokens`, kind `start`). The same goes for a password change, "sign out others" and a two-step
restart (only `removeAllNativeDevices` deletes them). The `pushToStartToken` listener is registered once per page load (`listening` in
`src/lib/native-live.ts`), so if a second person signs in on the same phone without a reload, the same token is saved under them too.
Failure scenario, once server sending exists: the server push-starts an activity for account A on a phone now signed in as B, and A's
class shows on B's Lock Screen. Fix before any server sending: delete this device's live tokens in the same session DELETE that
`clearWidget` sends, and on password change, sign out others and two-step restart. A push-to-start token should belong to one account
at a time (delete it from other users when it is saved).

### F3. Password change, sign out others and two-step restart break this phone's own widget for up to 6 hours (low). Class: fix now

These paths revoke every key, including the phone that made the change. The widget's next fetch gets 401 and clears its key and host.
`ensureKey` (`src/lib/native-widget.ts:67`) re-mints only when `lf-widget-key-at` is more than 6 hours old (`KEY_EVERY_MS`, line 46), so
the widget shows "Open Skylings" until then, and the comment in `accounts.ts` ("the open phone makes a new one the next time the app
opens") is not true. Fix: re-mint when the server says this phone has no live key (for example, return it from `/api/widget/day` on a
session call, or clear `KEY_AT` after these actions).

### F4. App sign-out revokes by session only, with no retry; the ADR says by Bearer (low). Class: fix now

ADR 0040 says the key removes itself by Bearer at sign-out. `clearWidget` actually sends the session DELETE with the device name, and if
that request fails (offline) the server key stays live while the phone deletes its copy. Nobody holds the raw key any more, so the risk
is small, but the row stays live with no expiry. The Health key keeps an "owed" revoke and retries it (`revokeOwedHealthKey`). Fix:
either send the Bearer as the ADR says or keep an owed revoke the same way, and correct the ADR. Also consider revoking keys unused for
30 days.

### F5. A password change and "sign out others" leave the Health key and push devices live (medium, pre-existing on main). Class: fix now (separate mission)

`changePasswordAction` and `signOutOthersAction` (`src/app/(app)/settings/actions.ts:64-90`) delete sessions and remembered devices but
never call `removeAllNativeDevices`. The app's Health key, which can write health data into the account, keeps working on a phone the
person meant to sign out, and that phone keeps receiving their notifications. Failure scenario: a stolen phone stays signed out of the
web view, but its Health key keeps writing and its notifications keep arriving after the owner changes the password. This is not a
widget-branch regression; the branch's widget-only revocation is stricter than what Health does.

### F6. "Sign out others" revocation has no behaviour test (low). Class: fix now

Only the source guard covers `signOutOthersAction`. Add an integration test, or move the logic into a service the test can call.

### F7. `/widget-frame` sends the whole day to the client (low). Class: fix now

`src/app/widget-frame/page.tsx:20` passes `day` (to-dos, clash, then-line) as client props, though the picture needs only
`clockDataFromDay(day)` and the skyling key. It is session-only and the person's own data, but the RSC payload should carry the minimum.

### F8. The Keychain item can migrate off the device (low). Class: fix now

`WidgetStore.swift:37` uses `kSecAttrAccessibleAfterFirstUnlock`. The key is bound to one install's `device` id, so it should be
`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`. Then a backup restored to another phone does not carry a live key.

### F9. The widget's host comes from the page, not from the app (low). Class: fix now

`NativeWidgetPlugin.setKey` (`NativeWidgetPlugin.swift:39-40`) saves whatever bare https host the page passes. `allowNavigation` also
includes `cdn.plaid.com` and `appleid.apple.com`. If a page on one of those hosts can reach the bridge, it could point the widget, and
`PendingOpen`'s taps, at its own host (with a key of its own; our key is never sent there, because `setKey` replaces it). Fix: accept
only the Capacitor server URL's host and `IOS_ASSOCIATED_HOSTS`, checked natively.

### F10. `skylings://open` accepts any path from any app (low). Class: fix now

`pathFromOpenLink` (`WidgetStore.swift:93`, `AppDelegate.swift:52`) keeps the link on our host, but any app or web page can open
`skylings://open?path=/jarvis%3Fvoice%3D1`, which starts voice mode at once in the signed-in app (`chat.tsx`
`useState(!!startVoice && canSend)`), a paid AI session, without a tap in our app. Fix: allow only the paths the widget emits (`/`,
`/today?stop=<key>`, `/jarvis?voice=1`), and have a voice start from a link wait for one tap.

## Hand-offs

- Fix now (developer missions): F1 (revert to kind-only titles), F3, F4, F6, F7, F8, F9, F10; F5 as its own mission (pre-existing).
- Needs owner (via the COO): F1, whether the widget, the Lock Screen and the Live Activity may show a to-do's or event's own words at
  all, given the probe list above.
- Waits for new surface: F2, before APNs Live Activity sending is built.
