# Building the iPhone app (TestFlight)

The app is a Capacitor shell (`ios/`) that loads https://lifeflowweb.com. Its identity lives in ONE file, `src/lib/ios-app.ts` (bundle id `com.lifeflowweb.app`, the website host). After changing it, run `ruby ios/scripts/configure.rb` and `npx cap sync ios`; a test fails if the Xcode project, Info.plist or entitlements disagree. The bundle id cannot change after the first upload.

CI (`.github/workflows/ios.yml`) compiles the app for the simulator, unsigned, on every push to an `ios/*` branch. It proves it builds; it does not sign or upload.

## One-time, on your MacBook

Needs Xcode 26 (App Store), Node 22, CocoaPods (`brew install cocoapods`), Ruby gem `xcodeproj` only if you change targets.

```
git clone https://github.com/alimoslli/LIfeFlow.git && cd LIfeFlow && git checkout ios/shell
npm ci
export CAP_SERVER_URL=https://lifeflowweb.com
npx cap sync ios          # copies the config, runs pod install
open ios/App/App.xcworkspace
```

In Xcode: select the App target, Signing & Capabilities, tick Automatically manage signing, pick your Team. The Associated Domains capability (applinks and webcredentials for lifeflowweb.com) is already in `App.entitlements`; Xcode registers it with your App ID.

## Each TestFlight build

1. Raise the build number: App target, General, Build (or `cd ios/App && xcrun agvtool new-version -all <n>`).
2. Run on your phone first: choose your iPhone at the top, press Run. Check: sign-in with email, Google (opens a sheet, returns to the app), Apple, a passkey, the microphone prompt in a voice chat.
3. Product menu, Destination "Any iOS Device (arm64)", then Product, Archive.
4. In the Organizer: Distribute App, App Store Connect, Upload. Wait for the email that processing finished, then add testers in TestFlight.

Command line instead of the Organizer (after signing is set in Xcode once):

```
xcodebuild archive -workspace ios/App/App.xcworkspace -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath build/LifeFlow.xcarchive -allowProvisioningUpdates
xcodebuild -exportArchive -archivePath build/LifeFlow.xcarchive -exportPath build/out -exportOptionsPlist ios/ExportOptions.plist -allowProvisioningUpdates
```
(`ExportOptions.plist` with `method` = `app-store-connect` and your `teamID`; Xcode's Organizer can write it for you.)

## Server settings (Vercel)

- `APPLE_TEAM_ID`: your 10-character Team ID (developer.apple.com, Membership). Without it `/.well-known/apple-app-site-association` answers 404 and passkeys in the app and the bank return do not work. Check: `curl -i https://lifeflowweb.com/.well-known/apple-app-site-association` is 200, `application/json`.
- `PLAID_REDIRECT_URI` = `https://lifeflowweb.com/plaid-oauth`, and the same address added under Allowed redirect URIs in the Plaid dashboard.
- Google: nothing new; the sign-in redirect is unchanged. The sheet hands back to the app by `com.lifeflowweb.app://auth`.

## Only you can do (App Store Connect and the Apple Developer account)

1. Apple Developer Program membership ($99/year) and its Team ID.
2. Register the App ID `com.lifeflowweb.app` with Associated Domains and Sign in with Apple (Xcode does this with automatic signing); later Push Notifications and HealthKit.
3. Create the app in App Store Connect (name LifeFlow, bundle id above, primary language, SKU).
4. App Privacy answers (nutrition label): no tracking; collected and linked to the user for app functionality: email, name, financial info, audio (voice), health only if Apple Health is connected, plus what the other services in `docs/audits/2026-11-08-app-store-readiness.md` list. They must match `ios/App/App/PrivacyInfo.xcprivacy`.
5. Privacy policy URL, support URL, age rating, category, screenshots (6.9" iPhone), description.
6. A demo account with a password for App Review, plus review notes (Plaid sandbox, what the microphone is for).
7. Internal testers (up to 100, no review), then external testers (needs Beta App Review).
8. Pricing: Apple requires in-app purchase for subscriptions bought inside the app; the site's checkout is hidden in the shell (the `LifeFlowApp` user agent). Decide IAP before App Review.

## What the shell does not do yet

Push, HealthKit and the widget are added next by other engineers (see `docs/native-app-plan.md`, "Adding targets without a Mac"). Apple rejects thin website wrappers (guideline 4.2); do not submit for review before at least push and one more native feature are in.
