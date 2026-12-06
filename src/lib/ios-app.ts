/**
 * The iPhone app's identity, in ONE place (docs/ios-build.md). capacitor.config.ts, the apple-app-site-association route and the
 * Xcode project's `ios/App/Config.xcconfig` all read it; a test checks the xcconfig copy. It cannot change after the first
 * App Store upload. The URL scheme is the same text, and brings the system browser's sign-in back into the app.
 */
export const IOS_BUNDLE_ID = "com.lifeflowweb.app";
export const IOS_URL_SCHEME = IOS_BUNDLE_ID;

/** The website the app loads and the domain its universal links, passkeys and Apple/Google/Plaid returns use (the same host as APP_URL). */
export const IOS_ASSOCIATED_HOST = "lifeflowweb.com";
/** Where a bank's OAuth sign-in returns (set PLAID_REDIRECT_URI to this and register it in Plaid's dashboard). */
export const IOS_PLAID_REDIRECT_PATH = "/plaid-oauth";
