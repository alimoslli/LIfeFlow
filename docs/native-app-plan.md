# Native app plan: Capacitor wrapper, widgets and Face ID

LifeFlow ships today as an installable web app (PWA). It has a service worker, offline reading, changes queued offline, push notifications, home-screen shortcuts and an install prompt. This plan covers the next step: an App Store / Play Store app built from the same code, plus the native-only extras (home-screen widgets, Face ID through the system APIs).

## Why Capacitor

- **One codebase.** Capacitor puts the existing Next.js app in a native WebView and adds a JavaScript bridge to native APIs. There's no rewrite. React Native or Swift would mean a second front end to keep in sync with every feature.
- **Same server.** The app loads `https://<your-domain>` (server-rendered pages, server actions, RLS), so business logic stays in `src/server/services`. A static export isn't possible because the app relies on server components and server actions.
- **What the PWA already gives us carries over:** safe areas, 44px targets, keyboard handling, haptics fallbacks, offline queue.

## Steps

1. **Project setup.** Add `capacitor/` (separate `package.json`, not imported by the web build) with `@capacitor/core`, `@capacitor/ios`, `@capacitor/android`.
   - `capacitor.config.ts`:
     - `server.url = https://<domain>`
     - `server.allowNavigation = [<domain>, "cdn.plaid.com", "appleid.apple.com"]`
     - `ios.contentInset = "never"`
     - `backgroundColor = "#f4f2ec"`
   - App id: `app.lifeflow` (change before the first store upload; it can't be changed after).
2. **Shell polish.**
   - `@capacitor/status-bar`: match light/dark.
   - `@capacitor/splash-screen`: hand off to the web splash.
   - `@capacitor/keyboard`: `resize: "native"`. This replaces the `visualViewport` workaround inside the app.
   - `@capacitor/haptics`: `src/lib/haptics.ts` calls it when `window.Capacitor` exists, otherwise `navigator.vibrate`.
3. **Push.**
   - Use `@capacitor/push-notifications` (APNs on iOS, FCM on Android) alongside Web Push.
   - Add a `platform` column to `push_subscriptions` (`web` | `apns` | `fcm`). Add an APNs/FCM sender behind the same `Sender` type in `services/push.ts`.
   - `notification_log` keys stay the same, so a person with both the web app and the native app still gets each alert once per device.
4. **Face ID / Touch ID.**
   - Passkeys already use Face ID in Safari and in the installed web app (WebAuthn), and WKWebView supports them with Associated Domains.
   - **Sign-in:** add `webcredentials:<domain>` to the app's Associated Domains and serve `/.well-known/apple-app-site-association`. Passkeys created on the web then work in the app.
   - **Money lock:** in the native app, the idle lock for Money and investments can call `@capgo/capacitor-native-biometric` (LocalAuthentication) instead of a WebAuthn assertion. The server-side check stays a passkey assertion, so a compromised WebView can't skip it by faking a local result. The native prompt is a convenience layer on top, not the security boundary.
5. **Widgets (native code, small).**
   - **iOS:** a WidgetKit extension in Swift, with three widgets:
     - "Safe to spend today"
     - "Next up" (next class, shift or to-do)
     - "To-dos due today"
   - **Android:** a Glance app widget with the same three.
   - **Data:** a read-only endpoint `GET /api/widgets/summary`, authenticated with a widget token. That token is a separate, revocable, hash-stored key, like the Apple Health key, scoped to read the summary only.
   - **Refresh:** the widget timeline refreshes every 30 to 60 minutes (iOS budget) and after a push arrives.
   - Widgets never show amounts while the device is locked unless the user turns that on (`widgetShowAmounts` preference).
6. **Deep links.**
   - Universal Links (iOS) and App Links (Android) for `/tasks/*`, `/money*` and `/jarvis` open the app.
   - The Plaid OAuth redirect (`/plaid-oauth`) must be a universal link for bank sign-in on phones.
7. **Store requirements.**
   - App Store Guideline 4.2 (minimum functionality): native push, widgets and Face ID add enough beyond a website wrapper.
   - **Sign in with Apple** is required on iOS because the app offers other third-party sign-in. It is already built (see ADR 0011).
   - **Account deletion in-app** is required, and it already exists in Settings, Privacy & data.
   - **Privacy nutrition labels:**
     - financial info, contacts (none), health (only if Apple Health is connected), identifiers
     - no tracking, no third-party ads
   - Plaid's Link SDK for iOS (`react-native` not needed; use the Plaid Link iOS SDK through a small plugin only if the web Link flow has issues in WKWebView. Plaid supports web Link in WebViews with the OAuth redirect set up.)

## Estimate

| Piece | Effort |
| --- | --- |
| Capacitor shell, status bar, splash, keyboard, haptics | 1 to 2 days |
| Native push (APNs + FCM) and sender | 1 to 2 days |
| Associated domains, passkeys in app, biometric lock | 1 day |
| Widgets (iOS + Android, endpoint, token) | 3 to 4 days |
| Store setup, screenshots, review fixes | 2 to 3 days |

## What's needed from the owner

- An Apple Developer account ($99/year) and a Google Play developer account ($25 once).
- An APNs key (.p8) and a Firebase project for FCM. These go in Vercel env vars, never in the repo.
- A Mac with Xcode to build and submit the iOS app (or a cloud Mac CI such as Xcode Cloud or Codemagic).

## Native push, server side (branch ios/push-server)

Built: table `native_push_devices` (migration 0094; token sealed at rest, user-owned, RLS forced, emptied by the under-13 lock, removed with the account, not exported), `src/server/integrations/apns.ts` (APNs over HTTP/2, .p8 token auth, signed token cached 50 minutes), `src/server/services/native-push.ts`, and `/api/push/native`. Phones are sent to inside `sendOnce` (services/push.ts), so every push that goes to browsers goes to phones with the same words, link, quiet hours, mutes, limits and Money-lock lock-screen text. No second set of rules. Android (FCM) is not built; `platform` accepts only `ios`.

Env vars (Vercel; unset = native push is off, nothing errors): `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY` (the .p8 text; `\n` for line breaks is fine), `APNS_BUNDLE_ID` (default `com.skylingsapp.app`). VAPID keys stay optional when only APNs is set.

What the app must call (same-origin, with the session cookie):
- After sign-in and on every launch: `POST /api/push/native` with `{ "token": "<APNs device token, hex>", "platform": "ios", "environment": "sandbox" | "production" }` (sandbox for Xcode debug builds, production for TestFlight and the store). 200 ok; 401 not signed in; (a token still linked to an earlier account is taken over: presenting the phone's own token is the proof, so there is no 409); 429 too many calls (30 an hour).
- Before the session ends on sign-out: `DELETE /api/push/native` with `{ "token", "platform": "ios" }`.
- A push carries `url` (a path such as `/tasks/123`) next to `aps`; on tap, open that path inside the app. Only open paths starting with `/`.
- Apple removes a token with 410 or BadDeviceToken; the server then deletes that row, and the next launch registers again.

Who cleans what: the app's DELETE on sign-out removes that one phone. Registering a token on a phone that was signed in as someone else takes it over (policy `token_takeover`, migration 0094: one transaction sees only the row with the hash of the token it presents). All of a person's phones are removed when every session ends: password reset, the owner's "sign out everywhere", suspension; the under-13 lock sweeps them and deleting the account cascades. "Sign out others" and a password change keep this session, so they leave phones (the code can't tell which phone is this one); the next registration or the app's DELETE sorts that out.

## The iOS project (built 2026-12-06, branch `ios/shell`)

- `ios/` is committed (made with `npx cap add ios`, Capacitor 7, CocoaPods; Pods and generated config are git-ignored). Identity (name Skylings, bundle id `com.skylingsapp.app`, hosts skylingsapp.com and lifeflowweb.com) is one file, `src/lib/ios-app.ts`, read by `capacitor.config.ts`, the apple-app-site-association route and `ios/scripts/configure.rb`. Build and TestFlight steps: `docs/ios-build.md`.
- **Adding targets without a Mac.** The Xcode project is edited by script, not by hand: `ios/scripts/configure.rb` uses the `xcodeproj` gem (plain Ruby, runs on Linux: `gem install xcodeproj`). A widget extension is: a folder `ios/App/LifeFlowWidget/` (Swift, Info.plist, entitlements), then in `configure.rb` `project.new_target(:app_extension, "LifeFlowWidget", :ios, "14.0")`, add its files to the target and a `PBXCopyFilesBuildPhase` (dst subfolder `plugins`) in App, and give both targets the same App Group; capabilities (Push, HealthKit, App Groups) are an entitlements key in `App.entitlements` plus `CODE_SIGN_ENTITLEMENTS`. Keep the script idempotent; CI re-runs it and fails if the project changes. Compile proof comes from the macOS workflow (`.github/workflows/ios.yml`), so nobody needs a Mac to know it builds. XcodeGen would also work, but the Capacitor/CocoaPods layout expects its own project file, so editing it keeps `cap sync` working.
- **Sign-in in the shell.** Google refuses embedded web views, so the login page (inside the app only, `isNativeApp()`) calls the local plugin `NativeAuth` (`ios/App/App/NativeAuthPlugin.swift`, `ASWebAuthenticationSession`, registered in `MainViewController`) with `/api/auth/google/start?cc=<PKCE challenge>`. The sheet finishes Google's sign-in with every existing rule (state, nonce, PKCE, id token, account linking rules) and ends at `https://<host>/app-return?code=...` with a one-time code (`auth_challenges` purpose `app-code`, hashed, 5 minutes, single use, bound to the user and the challenge). That https address is passed to the app by the session's own `.https(host:path:)` callback (iOS 17.4+, which is the app's minimum), so only this app's session can receive it. A custom URL scheme is deliberately not used: any other app can claim one, open the start link in Safari with its own challenge and receive a victim's code (QA, 2026-12-06). The app trades code + verifier at `/api/auth/app/exchange` for its own session cookie (`server/auth/app-connect.ts`, same design as the Mac app). No session exists before that; accounts needing our second step, and account linking, go back to the site. Apple sign-in and passkeys run in the web view (passkeys need the Associated Domains entitlement and `APPLE_TEAM_ID`).
- **Payments.** Subscriptions bought inside the app must go through Apple, so the shell does not allow Stripe pages (`allowNavigation` has no stripe.com host; a Stripe link would open in Safari, which is also not allowed for selling digital subscriptions). Web checkout must never open inside the shell; the Plan page already hides it for the `LifeFlowApp` user agent.
- **Plaid.** `/plaid-oauth*` is in the app's universal links; the bank opens in Safari (not an allowed navigation) and returns into the app, which loads `/plaid-oauth` and resumes Link (the link token is now also kept in localStorage in case the app was closed). Set `PLAID_REDIRECT_URI` to that URL. Moving to Plaid's native LinkKit later: add the LinkKit Swift package (or `Plaid` pod), a small Capacitor plugin that takes the link token from `/api/integrations/plaid/link-token` and returns the public token to `/exchange`, and Plaid's iOS redirect via the same universal link; needs Plaid dashboard iOS app registration.

## Native push, Apple Health and the widget in the app (branch ios/native-health-widget)

- **Push in the shell.** Local plugin `NativePush` (`ios/App/App/NativePushPlugin.swift`, `src/lib/native-push.ts`). The only permission question is the web's calm ask (`notifyAskDue`, "Turn on notifications"; Settings › Notifications "Turn on"): inside the app `pushState`/`turnOnPush` (`lib/push-client.ts`) go to the plugin instead of the browser's web push, which is never used there. After a yes the plugin registers with APNs; the token goes to `POST /api/push/native` from the web view (signed-in session). On every launch with permission already granted the app registers again and posts the token (it can change); "Turn off here" and sign-out call `DELETE` and, for "off", remember it on the phone so the next launch doesn't sign it up again. A tap opens the push's `url`, only if it is a path starting with a single `/` (checked in Swift and again in `safePushPath`), also when the tap launched the app. **Environment:** the plugin reports `sandbox` in a Debug build and `production` otherwise (`#if DEBUG`), so a build run from Xcode talks to Apple's sandbox host and an archive (TestFlight, App Store) to production. `App.entitlements` carries `aps-environment` = development; Xcode re-signs an archive for distribution with `production`, nothing to change in the file. The APNs key must be an "Apple Push Notifications service" key for the team and the App ID needs Push Notifications ticked.
- **Apple Health** (`NativeHealthPlugin.swift`, `src/lib/native-health.ts`, the "Connect Apple Health" card on Health, shown only inside the app). Read only, exactly the eight daily totals `ingestHealth` accepts: steps, active energy, exercise minutes, sleep (asleep time, overlapping sources joined, counted on the day it ended), resting heart rate, weight, walking and running distance, mindful minutes. Nothing is written to Health. Connect: the system's Health question, then `POST /api/apple-health/app-key` (session, same origin, 10 an hour) returns a fresh key named "Skylings app" in the response body (`no-store`), revoking the earlier key of that name; the web view passes it once to the plugin (a native bridge message, never a URL), which keeps it only in the Keychain (this device, after first unlock), never returns it to the page and never prints it; the plugin sends only to the app's own two hosts over https with an ephemeral URL session. First sync reads 30 days, later syncs the days since the last one (at most 62), sent in chunks of 31 days to the existing ingest route with its per-key limits; values past the server's limits are dropped before sending so one outlier never stalls a sync. A 401 (key revoked) makes the app forget the key. Disconnect and sign-out revoke it on the server and delete it on the phone. **Syncing runs when the app opens and when it comes back to the front (10 minutes apart at most); background delivery is not used.**
- **Privacy page and App Review (5.1.3).** The privacy page must say: Skylings reads steps, sleep, active energy, exercise minutes, walking and running distance, resting heart rate, weight and mindful minutes from Apple Health only after you connect it; it is stored in your account, shown to you and used to plan your day; it is never used for advertising or sold, never shared, never used to train anything, and is deleted with your account; you can disconnect any time, which stops the sync and revokes the key (what was already sent stays until you delete it in Settings, Privacy and data). The purpose string (`NSHealthShareUsageDescription`) and the privacy manifest (Health and Fitness, linked, not tracking, app functionality) say the same. App Store Connect's answer for Health and Fitness stays "collected, linked, not for tracking".
- **Widget** (`ios/App/SkylingsWidget`, small and medium). Shows "what's next" from `GET /api/widget/next` (`services/widget-next.ts`): the same pick as Today's note (`pickNextUp`, `nextUpText`), with the place removed, plus when the line stops being true and when it was worked out. **Why a session and not a token:** the widget runs in its own process and cannot read the web view's cookie, and a scoped token would be a new credential stored on the phone, a new table with its own revoke and RLS. Instead the signed-in web view fetches the line (session, same rules and gates as every page: the waitlist, suspension, deleted and under-13 accounts get 401; 120 an hour) and hands it to the `NativeWidget` plugin, which checks it and writes it to the App Group (`group.com.skylingsapp.app`). The widget holds no credential and makes no request. The cost is freshness: it updates when the app opens, comes to the front and every 10 minutes while open; between, the widget says "as of 9:20 AM" once the line is 90 minutes old and "Open Skylings to see what's next" once the named thing has started. Sign-out clears it. A scoped token with a background refresh would make it fresher; that is a separate decision. The pixel sun is the existing PNG from `public/brand` (a native pixel drawing was not done); the sky colours are picked by the hour, not the real sunrise and sunset.
- **What the owner switches on at developer.apple.com** (Identifiers, `com.skylingsapp.app`): HealthKit, App Groups (create `group.com.skylingsapp.app` and tick it on the app's ID), Push Notifications. Register the widget's own ID `com.skylingsapp.app.widget` with the same App Group (automatic signing does this when the team is picked). With the new capabilities the provisioning profiles must be regenerated. In App Store Connect, App Privacy stays as listed in `docs/ios-build.md`.

### QA fixes on that branch (2026-12-06)

- **Widget privacy.** `lib/widget-line.ts`: a title is said on the home screen only when it is plainly ordinary. A title (or an assignment's course) that carries money (any currency sign, an amount, Arabic-Indic digits, bill, rent, pay, owe, tuition, loan, and the money words of Arabic, Spanish, French and German) or health (medicine, doctor, therapy, dentist, clinic and the like) is said generically ("Something", "Class", "To-do", "Assignment", "Work shift"); with the Money lock on, every title is generic and the line is only the kind and the time. Health words get the same treatment because the home screen is seen by others. I did not reuse the memory checks (`NEVER_LEARNED`): they also hold back 4-digit course codes ("CS 1301"), places of worship and relationships, which is far too much for a class name.
- **Whose phone data is it.** The web view asks `/api/native/account` on every open (a 24-character hash of the user id, never the email; nobody on 401, the waitlist, a suspension or the age lock) and tells the app (`NativeAccountPlugin.swift`, `lib/native-bind.ts`). A different account, or none, makes the app forget the Apple Health key and its address, the widget line and the notification choice (notifications are then "off" until that account asks). Nothing is started for a signed-out phone, and an unreadable answer changes nothing. On the server, when every session ends (password reset, sign out everywhere, suspension) `removeAllNativeDevices` now also revokes the app's own Health key, so a phone still sending can't keep posting; an ordinary expiry doesn't, which is why the phone drops the key itself on the next open and keeps a "still owed" mark to revoke it when that account signs in again. A removal at the server that wasn't confirmed (offline, rate limited) is a mark in the phone's own storage (`pending.push`, `pending.health`), retried on every open for the account it was owed for. The "notifications off here" mark is in the phone's storage too, not the web page's. Limit: if account A's session simply expires and B signs in, A's notification row stays on the server until Apple says the token is gone or B's registration of the same token takes it over (it does, by design).
- **Keys.** The app's own Health key is not one of the 5 a person may make by hand; the name "Skylings app" (any case, spacing or width) is refused for keys made in Settings, so the app's revoke can never reach a hand-made key. Chosen over a `source` column (next migration would be 0095) because it needs no migration; a key already named exactly that by hand before this change would still be revoked by the app: not expected to exist. The key is asked of the server before the Health question, and a refusal comes back as a 409 with a sentence the card shows. Revoking has its own rate limit (60 an hour).
- **Redirects.** The Health post refuses every redirect, treats a 3xx as "try later", and only a real 401 makes the app forget the key. The stored address is refreshed from the web view's current origin on open, limited to the two app hosts over https.
- **The widget** shows the open-the-app line when its stored line is older than 24 hours.
- **For App Privacy and rule 5.1.3 (Health data and the skyling's AI).** The exact sentence: "When you ask your skyling about your health numbers, the steps, sleep, active energy, exercise, resting heart rate, weight, distance and mindful minutes you have connected are sent to the AI service that powers your skyling so it can answer; they are used only to answer you, are not used for advertising or to train any model, and are never sent when you haven't asked." (`get_health_summary` in `src/server/jarvis/tools/health.ts` returns them to the model only when it calls the tool for a question.) The privacy page itself is a held change and is not edited here.
- **NO_KEY text.** The ingest route's "Create a new one in LifeFlow Settings" is an API answer for the Shortcut; no screen shows it (the app's Health card shows its own sentences), so it stays for the planned rename.
