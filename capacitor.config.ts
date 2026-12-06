import type { CapacitorConfig } from "@capacitor/cli";
import { IOS_APP_NAME, IOS_ASSOCIATED_HOSTS, IOS_BUNDLE_ID } from "./src/lib/ios-app";

/**
 * The App Store app (docs/native-app-plan.md): a native shell that loads the live site,
 * so server components, actions and RLS work unchanged. Set CAP_SERVER_URL to the
 * production URL (same as APP_URL) before `npm run ios`.
 */
const url = process.env.CAP_SERVER_URL ?? "https://lifeflowweb.com";
const host = new URL(url).host;

const config: CapacitorConfig = {
  appId: IOS_BUNDLE_ID,
  appName: IOS_APP_NAME,
  webDir: "public",
  backgroundColor: "#f4f2ec",
  /** Lets the site know it runs inside the App Store app (purchases there must go through Apple). */
  appendUserAgent: "LifeFlowApp",
  server: { url, allowNavigation: [host, ...IOS_ASSOCIATED_HOSTS, "cdn.plaid.com", "appleid.apple.com", "checkout.stripe.com", "billing.stripe.com"] },
  ios: { contentInset: "never", scheme: "LifeFlow" },
};

export default config;
