# Shipping LifeFlow for Mac

## Try it now (unsigned build, owner)
1. GitHub, Actions, "LifeFlow desktop build", Run workflow (pick the branch). When it finishes, download the artifact `LifeFlow-mac` and unzip it.
2. Unzip, drag `LifeFlow.app` to Applications. It is not signed, so the first open is blocked: right-click the app, choose Open, then Open again (or in Terminal: `xattr -dr com.apple.quarantine /Applications/LifeFlow.app`).
3. A small sun appears in the menu bar. Choose "Connect LifeFlow", sign in on the page that opens in your browser, tap Connect. Your skyling appears; the menu has Wheel, Timeline, Start at login and Sign out.
   - Can't see the sun? A busy menu bar, or the notch on a MacBook, can hide it. Right-click your skyling for the same menu (Show skyling, Keep it on top, Show my day box, Talk to your skyling, Open LifeFlow, Start at login, Sign out, Quit). The first time you connect, only your skyling appears (and LifeFlow starts at login); it says once that the day box comes from its right-click menu, or from LifeFlow's Settings under On your Mac.
The build talks to `https://lifeflowweb.com`. The windows are `/desktop/...` pages, so the Mac app only works once this branch is deployed there (or point it at another address with `LIFEFLOW_URL` when launching from Terminal).

## What signing needs (nothing bought or set up yet)
- Apple Developer Program membership (about $99 a year), in the owner's or the company's name.
- A "Developer ID Application" certificate (Xcode, Settings, Accounts, Manage Certificates) exported as a .p12, kept as a GitHub secret (`MAC_CERT_P12_BASE64`, `MAC_CERT_PASSWORD`).
- Notarization: an app-specific password or App Store Connect API key (`APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`).
- In `desktop/package.json` set `build.mac.identity` to the certificate, `hardenedRuntime: true`, the entitlements file already in `desktop/build/entitlements.mac.plist` (the microphone for live voice), and `notarize: true`; electron-builder then signs and notarizes in the same workflow.
- Auto update (later): electron-updater with releases on GitHub; not part of this first build.
- Windows (later): same pages and shell; needs an EV or standard code-signing certificate and an NSIS target.

## Security notes for the review
- The session is a cookie (`bf_session`) in Electron's own session store, set only by the exchange; the page never sees it (httpOnly). Sign out deletes it at the server.
- The sign-in code is single use, 60 seconds, hashed, bound to the person and a PKCE challenge; it needs the verifier only the app holds. The desktop session can't open /admin and can't connect another app.
- Windows load only `/desktop/...` on the app's own origin; every other link opens in the browser. `sandbox` and `contextIsolation` are on, and the preload exposes five small calls.

## Update LifeFlow (one click, unsigned app; owner's yes 2026-12-02)
Electron's autoUpdater needs a signed app, so `desktop/src/updater.cjs` does it by hand. The app reads `/api/desktop/latest` (`{ version, url, sha256, size }`) at start and every 6 hours; when it is newer the menu shows "Update LifeFlow (new version ready)" and the skyling says so once. One click: download over https (no redirects; only LifeFlow's own address or a `*.public.blob.vercel-storage.com` store), check size and sha256, unzip beside the installed app, check the bundle id is `com.lifeflow.desktop`, `codesign --force --deep --sign -`, rename the old app aside and move the new one in (the old one is put back if that fails), relaunch. Every program is run with an argument list. If the app isn't an installed `LifeFlow.app` or its folder isn't writable, it says so and opens Settings, On your Mac (the download page).

Publishing a version (needs a Mac; ~120 MB zip, so it lives in Vercel Blob, not the repo):
1. Raise `version` in `desktop/package.json`.
2. `cd desktop && npm run release -- --url https://<store>.public.blob.vercel-storage.com/LifeFlow-<version>.zip` builds `dist/LifeFlow-<version>.zip` and prints the version line (also `dist/latest.json`). Without a Mac, run the manual build workflow and pass its zip with `--zip <file>`.
3. Upload the zip to a public Vercel Blob store at exactly that name (no random suffix).
4. In Vercel (Production) set `MAC_APP_LATEST_JSON` to the printed line and redeploy. Nothing else is needed: Settings' "Download for Mac" button uses the same zip unless `MAC_APP_DOWNLOAD_URL` is set. Until `MAC_APP_LATEST_JSON` is set, `/api/desktop/latest` answers 404 and nobody sees an update.
A Blob store must be created once by the owner in the Vercel dashboard (Storage, Blob, public); nothing was created for this. Tests: `desktop/tests/unit/updater.test.cjs`, `desktop/tests/e2e/update.test.mjs`.
