# 0037: Real macOS widgets (WidgetKit)

Status: Proposed, research only (2026-12-02). Nothing is built. The owner has no Apple Developer account yet.

## Why
The owner wants widgets from the desktop's "Edit Widgets" gallery: they sit on the desktop, move like any widget, and keep working with the app closed. The Electron panels of ADR 0036 are floating windows and can't be that. Only a native WidgetKit extension can.

## What a Mac widget is (Apple's documentation)
- Widgets are SwiftUI views that WidgetKit renders in a separate process; the extension is not running continually, even while the widget is on screen. On Mac, people put native Mac app widgets on the desktop and in Notification Center. https://developer.apple.com/documentation/widgetkit and https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date
- Sizes: small, medium and large system families, plus extra large on iPad, Mac and Apple Vision Pro; the HIG table lists desktop and Notification Center for the Mac. https://developer.apple.com/design/human-interface-guidelines/widgets and https://developer.apple.com/documentation/widgetkit/widgetfamily
- Widgets "typically present read-only information and don't generally support interactive elements such as scrolling lists or text input." https://developer.apple.com/documentation/widgetkit/creating-a-widget-extension
- Interactivity is Buttons and Toggles backed by App Intents (`AppIntent`, `perform()` is async and by default runs in the widget extension's process); the timeline reloads after every interaction, and an interaction does not count against the refresh budget. When the person taps anywhere that is not a button, the containing app opens. https://developer.apple.com/documentation/widgetkit/adding-interactivity-to-widgets-and-live-activities
- Refresh: a timeline is an array of dated entries plus a policy; a frequently viewed widget gets roughly 40 to 70 reloads a day (about every 15 to 60 minutes); entries should be at least about 5 minutes apart; the app can call `WidgetCenter.reloadTimelines(ofKind:)`; reloads are free while the containing app is in the foreground. Because entries are dated, a widget can draw a different sky each hour from one fetch, without the network. https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date
- Deep links: one `widgetURL` for the whole widget and `Link` controls on medium and larger; the system activates the **containing app** and hands it the URL. So a tap reaches LifeFlow through a small container app that forwards the path to the browser (or to LifeFlow for Mac). https://developer.apple.com/documentation/widgetkit/linking-to-specific-app-scenes-from-your-widget-or-live-activity
- Sharing the sign-in: an App Group lets an extension and its host app share a container, and a `group.` identifier can also be used as a keychain access group. https://developer.apple.com/documentation/xcode/configuring-app-groups and https://developer.apple.com/documentation/security/sharing-access-to-keychain-items-among-a-collection-of-apps

## What the wheel and timeline can and cannot be as a widget
Can: a picture of the wheel and the sky at the right hour, drawn natively; the skyling; the next real thing; a list of the day's items; a tick button on each to-do (App Intent that calls the LifeFlow API, star and all); a tap on any item opening that stop in LifeFlow (`/?stop=<id>`); an hourly sky that changes with the time, with the app closed.
Cannot: turn the wheel, drag, scroll the timeline, open it into the day inside the widget, type into the bar, talk to the skyling, play GSAP-style animation (WidgetKit animates only view transitions it knows). Those stay in the app (and the floating skyling stays in LifeFlow for Mac).

## Signing, and the owner's question (a, b, c)
Apple's own page (https://developer.apple.com/support/compare-memberships/):
- A free Apple Account used in Xcode is a "Personal Team", for installing and testing on your own device. It can register up to 10 App IDs and 3 devices, and **App IDs, devices and provisioning profiles expire after 7 days**; "you'll need to rebuild and reinstall your app to your device after expiration."
- Certificates, Identifiers & Profiles, TestFlight, App Store Connect and Xcode Cloud come with the paid Apple Developer Program ($99 a year). Registered-for-free accounts get beta Xcode and on-device testing.
- "To build and test more advanced capabilities and services, join the Apple Developer Program."
- Notarization needs a "Developer ID" certificate, not a development certificate. https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution (Developer ID certificates are managed under the paid account's Certificates, Identifiers & Profiles.)

(a) On the owner's own Mac with a free personal team: a widget extension is a normal Xcode target and Xcode signs it with the personal team's development certificate; that is the supported "install and test on your own device" path. Apple's pages do not list which capabilities a personal team gets, so whether **App Groups and Keychain Sharing** are granted to a personal team is NOT confirmed by Apple's documentation here; widget projects with an App Group are commonly built this way, but this must be tried once in Xcode ("Signing & Capabilities", add App Groups). If the capability is refused, the fallback is no shared keychain: the container app passes the token to the extension another way (for example the extension signs in itself), which is a design change. What breaks: after 7 days the profiles lapse, the app and widget stop launching or loading and must be rebuilt and run again from Xcode.

(b) Needs the paid account: a Developer ID certificate and notarization (anyone can open it without warnings), TestFlight and any other distribution to people outside your own Mac, long-lived profiles (a year, not 7 days), and any capability Apple restricts to members.

(c) Honest ways for others to install it without the paid account: only by building it themselves from the source in Xcode with their own free Apple ID (same 7-day limit). An unsigned or ad hoc build downloaded from the internet is blocked by Gatekeeper, and a widget extension that needs an App Group needs a valid signature and profile to load, so we should not ship such a download or tell people to turn Gatekeeper off. This last point is our reading of Apple's pages, not a sentence Apple writes; confirm on a Mac.

## Electron or a Swift container?
Electron has no official support for adding an app extension; it would mean copying a built `.appex` into the app's `Contents/PlugIns` and re-signing everything by hand with the same team and App Group. A small native Swift container app (sign-in, forwards taps) plus the extension is the supported shape. Decision when approved: a Swift container app, generated with XcodeGen, next to the Electron app; the Electron app keeps the floating skyling.

## Drawing
Native SwiftUI, from the web's own data: the skylings' pixels (`pixels()` in `components/day-clock/companion.ts`) and the sky's colour stops (`lib/sky.ts`) exported to a generated Swift file by a script, with a test that fails when it is stale. Chosen over server-made PNGs because a timeline needs a different picture every hour with no network, crisp pixel scaling, and no image storage or rendering endpoint.

## Data (when built)
A small read-only snapshot endpoint over the agenda services (the same items as Today's line, with no money, notes or email), a state-based tick endpoint for to-dos (`done: true/false`, idempotent), the existing PKCE desktop sign-in with a second link scheme for the container app, and the token in the Keychain shared through the App Group. Prototype code for this exists on the research branch's author's machine only; it was not committed.

## Open items
- Owner's choice: one size first. The day box (large) fits "the wheel that opens into the timeline" best.
- A widget polling with the desktop session counts as "opened the app" for the 7-day idle rule (`sessions.last_seen_at`); decide before building (ADR on idle accounts).
- Verify on a Mac: personal team with App Groups and keychain access group; the 7-day expiry in practice.
