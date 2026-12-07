/**
 * The iPhone app's identity, in ONE place (docs/ios-build.md). capacitor.config.ts, the apple-app-site-association route and the
 * Xcode project's bundle id (`ios/scripts/configure.rb`) read it; a test checks the Info.plist and entitlements copies. The bundle id
 * cannot change after the first App Store upload. The app is "Skylings" (owner, 2026-12-06); LifeFlow is the company.
 */
export const IOS_BUNDLE_ID = "com.skylingsapp.app";
export const IOS_APP_NAME = "Skylings";
/** The Apple Developer team that signs the app and its widget (not a secret; developer.apple.com, Membership). Filled into both targets so automatic signing needs no team pick. */
export const IOS_TEAM_ID = "3PMK69C5D6";
/** Where the system browser sheet ends Google's sign-in: an https universal link only this app can receive (never a custom scheme, which any app can claim). */
export const IOS_RETURN_PATH = "/app-return";

/** The sites the app's universal links and passkeys cover: the new home first, and the current one until the move is done. */
export const IOS_ASSOCIATED_HOSTS = ["app.skylingsapp.com", "skylingsapp.com", "lifeflowweb.com"] as const;
/**
 * The old address (owner, 2026-12-07: forwarding for ONE year, the length of its registration). The only place this name is written in `src`;
 * `LEGACY_HOSTS` is what the host rules treat as legacy, `LEGACY_SITE` is today's address when no APP_URL is set.
 */
export const LEGACY_SITE = "lifeflowweb.com";
export const LEGACY_HOSTS: readonly string[] = [LEGACY_SITE, `www.${LEGACY_SITE}`];
/** Where a bank's OAuth sign-in returns (set PLAID_REDIRECT_URI to this on the live host and register it in Plaid's dashboard). */
export const IOS_PLAID_REDIRECT_PATH = "/plaid-oauth";

/** The App Group the app and its home-screen widget share (the app writes the widget's one line there; the widget holds no credential). */
export const IOS_APP_GROUP = `group.${IOS_BUNDLE_ID}`;
/** The widget extension's own bundle id (it must start with the app's). */
export const IOS_WIDGET_BUNDLE_ID = `${IOS_BUNDLE_ID}.widget`;
