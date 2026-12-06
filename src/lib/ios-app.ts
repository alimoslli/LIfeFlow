/**
 * The iPhone app's identity, in ONE place (docs/ios-build.md). capacitor.config.ts, the apple-app-site-association route and the
 * Xcode project's bundle id (`ios/scripts/configure.rb`) read it; a test checks the Info.plist and entitlements copies. The bundle id
 * cannot change after the first App Store upload. The app is "Skylings" (owner, 2026-12-06); LifeFlow is the company.
 */
export const IOS_BUNDLE_ID = "com.skylingsapp.app";
export const IOS_APP_NAME = "Skylings";
/** Brings the system browser's sign-in back into the app (`skylings://auth?code=...`). */
export const IOS_URL_SCHEME = "skylings";

/** The sites the app's universal links and passkeys cover: the new home first, and the current one until the move is done. */
export const IOS_ASSOCIATED_HOSTS = ["skylingsapp.com", "lifeflowweb.com"] as const;
/** Where a bank's OAuth sign-in returns (set PLAID_REDIRECT_URI to this on the live host and register it in Plaid's dashboard). */
export const IOS_PLAID_REDIRECT_PATH = "/plaid-oauth";
