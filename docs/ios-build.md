# Building the iPhone app, Skylings (TestFlight)

The app is a Capacitor shell (`ios/`) that loads the live site (the one setting is `CAP_SERVER_URL`, default https://app.skylingsapp.com from build 2, the app's own host since the domain move; the website is skylingsapp.com). Its identity lives in ONE file, `src/lib/ios-app.ts` (name Skylings, bundle id `com.skylingsapp.app`, and the hosts app.skylingsapp.com, skylingsapp.com and lifeflowweb.com for universal links and passkeys; LifeFlow is the company name). After changing it, run `ruby ios/scripts/configure.rb` and `npx cap sync ios`; a test fails if the Xcode project, Info.plist or entitlements disagree. The bundle id cannot change after the first upload.

CI (`.github/workflows/ios.yml`) compiles the app for the simulator, unsigned, on every push to an `ios/*` branch. It proves it builds; it does not sign or upload. Known gap: CI runs Xcode 26 (`macos-26`) while the owner builds with Xcode 27.2, which is stricter (it refused the pods' iOS 14.0 target and the script sandbox; both fixed at `7e4d0320`). A green CI run doesn't prove his Xcode will build it.

## One-time, on your MacBook

Needs Xcode 26 (App Store), Node 22 and CocoaPods. The Ruby gem `xcodeproj` is only for changing targets. The shell is on `main`, so there's no branch to switch to.

Open **Terminal** (Spotlight: press Cmd+Space, type Terminal, press Return). Paste each block, press Return, and wait for it to finish before the next one.

1. Install Homebrew, the Mac's installer for developer tools. It asks for your Mac password (nothing shows as you type, which is normal) and takes a few minutes:
   ```
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile && eval "$(/opt/homebrew/bin/brew shellenv)"
   ```
2. Install CocoaPods and GitHub's sign-in tool. Node 22 or newer is needed; if `node -v` already prints v22 or higher (the owner's Mac had v26, which worked), leave it; otherwise add `node@22` to the install:
   ```
   brew install cocoapods gh && pod --version && gh --version
   ```
3. Sign in to GitHub (the repository is private): run `gh auth login --web --git-protocol https --hostname github.com`, answer Y, then paste the one-time code (already copied) into the page that opens and authorize.
4. Get the code into its own folder and open it in Xcode (the owner's Mac uses `~/Skylings-build`, because `~/LIfeFlow` was already taken by something else):
   ```
   cd ~ && gh repo clone alimoslli/LIfeFlow Skylings-build && cd Skylings-build && npm ci && CAP_SERVER_URL=https://app.skylingsapp.com npx cap sync ios && open ios/App/App.xcworkspace
   ```

Later builds: open Terminal, run `cd ~/Skylings-build && git pull && npm ci && CAP_SERVER_URL=https://app.skylingsapp.com npx cap sync ios`, then build in Xcode.

In Xcode, first sign in once: Xcode menu, Settings, Accounts, +, Apple ID. Then plug your iPhone in with a cable, unlock it, tap Trust, and turn on Developer Mode (iPhone Settings, Privacy & Security, Developer Mode, restart). There are two targets, **App** and **SkylingsWidget**. Our team (`3PMK69C5D6`, `IOS_TEAM_ID` in `src/lib/ios-app.ts`) is already filled into both, with automatic signing, so there is no team to pick. If Xcode shows a red signing error naming a capability (HealthKit, App Groups, Push), that capability isn't ticked on the App ID at developer.apple.com: tick it, then press "Try Again" in Xcode.

## Each TestFlight build

1. Raise the build number with `cd ios/App && xcrun agvtool new-version -all <n>` (this raises the app and the widget together; Apple refuses an upload whose widget has a different build number).
2. Run on your phone first: choose your iPhone at the top, press Run, and go through the device checklist below.
3. Product menu, Destination "Any iOS Device (arm64)", then Product, Archive.
4. In the Organizer: Distribute App, App Store Connect, Upload. Wait for the email that processing finished, then add testers in TestFlight.

Command line instead of the Organizer (after signing is set in Xcode once):

```
xcodebuild archive -workspace ios/App/App.xcworkspace -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath build/Skylings.xcarchive -allowProvisioningUpdates
xcodebuild -exportArchive -archivePath build/Skylings.xcarchive -exportPath build/out -exportOptionsPlist ios/ExportOptions.plist -allowProvisioningUpdates
```
(`ExportOptions.plist` with `method` = `app-store-connect` and your `teamID`; Xcode's Organizer can write it for you.)

## Server settings (Vercel)

- `APPLE_TEAM_ID`: your 10-character Team ID (developer.apple.com, Membership). Without it `/.well-known/apple-app-site-association` answers 404 and passkeys in the app and the bank return do not work. Check: `curl -i https://<each host>/.well-known/apple-app-site-association` is 200, `application/json`.
- `PLAID_REDIRECT_URI` = `https://<live host>/plaid-oauth` (lifeflowweb.com now, skylingsapp.com after the move), and each address added under Allowed redirect URIs in the Plaid dashboard.
- Google: nothing new; the sign-in redirect is unchanged. The sign-in sheet (`NativeAuthPlugin.swift`, ASWebAuthenticationSession) ends at `https://<host>/app-return` and only this app receives it (no custom URL scheme). It needs iOS 17.4 or newer, which is the app's minimum.
- Push Notifications: `App.entitlements` carries `aps-environment` (development; Xcode signs the App Store build with production). The Push capability is enabled on the App ID when you tick it in Signing & Capabilities.

## Only you can do (App Store Connect and the Apple Developer account)

1. Apple Developer Program membership ($99/year) and its Team ID.
2. Register the App ID `com.skylingsapp.app` with Associated Domains and Sign in with Apple (Xcode does this with automatic signing); later Push Notifications and HealthKit.
3. Create the app in App Store Connect (name Skylings, bundle id above, primary language, SKU).
4. App Privacy answers (the nutrition label). Tracking: No. Data used to track you: none. For each type below answer "Collected", "Linked to the user's identity", "Not used for tracking", purpose "App functionality" (this is exactly `ios/App/App/PrivacyInfo.xcprivacy`):
   - Contact info: email address, name, phone number (only if they add a texting number).
   - Health and fitness: health, fitness (Apple Health, only if they connect it).
   - Financial info: other financial info (bank accounts and transactions through Plaid).
   - User content: emails or text messages (Gmail they connect, forwarded email, texts), photos or videos (pictures sent to the skyling), audio data (voice chats), other user content (calendar, to-dos, goals, notes, chat).
   - Identifiers: user ID, device ID (the push notification token).
   - Diagnostics: crash data, other diagnostic data (scrubbed error reports).
   Not collected: location, contacts, browsing history, search history, purchases (no in-app purchase yet), advertising data. Payment card details are handled by Stripe on the web, not the app. If any answer changes, change the manifest and this list together.
5. Privacy policy URL, support URL, age rating, category, screenshots (6.9" iPhone), description.
6. A demo account with a password for App Review, plus review notes (Plaid sandbox, what the microphone is for).
7. Internal testers (up to 100, no review), then external testers (needs Beta App Review).
8. Pricing: Apple requires in-app purchase for subscriptions bought inside the app; the site's checkout is hidden in the shell (the `LifeFlowApp` user agent). Decide IAP before App Review.

## Device checklist (first run on the owner's iPhone)

Nothing below has run on a real phone yet; the cloud check only proves the app compiles. Tick each one on the first run and tell the App Store chat which failed.

1. The app opens on the Skylings icon and loads the sign-in page (no white screen).
2. Sign in with email and password. Then sign out and sign in with Google: a sheet opens and returns into the app signed in. Then Apple. Then a passkey (needs the link file, live since 2026-12-06).
3. Notifications: the app asks once; say Allow. (No push can arrive until the APNs key is on the server; the registration itself should still succeed.)
4. Apple Health: Health page, Connect Apple Health, the system's Health sheet lists the eight readings; allow them. Steps from today show up within a minute.
5. The widget: long-press the home screen, +, find Skylings, add the small and the medium one. They show the next thing on your day; with the Money lock on, only the kind and the time.
6. A voice chat asks for the microphone; a picture of a schedule asks for the camera or photos.
7. Close the app fully and open it again: still signed in, Health still connected.
8. Sign out: the widget empties and Health stops syncing for that phone.
9. The top bar sits below the Dynamic Island and the clock, nothing hidden behind it; turn the phone sideways and nothing goes under the camera cut-out.

## What the app does not do yet

Push, Apple Health and the home-screen widget are in (see `docs/native-app-plan.md`, last section; they need HealthKit, App Groups and Push ticked on the App IDs first). Apple rejects thin website wrappers (guideline 4.2); do not submit for review before at least push and one more native feature are in.
