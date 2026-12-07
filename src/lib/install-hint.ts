import { isShellAgent } from "@/lib/shell-route";

/**
 * Whether the two steps to add LifeFlow to the Home Screen can work on this device (owner, 2026-12-01, "Home Screen first").
 * Only an iPhone in Safari itself, not installed yet: other iPhone browsers and the in-app browsers of Instagram, TikTok,
 * Facebook and the like have no such Share step, and Android and desktop have their own install prompt.
 */
export function iphoneSafariCanInstall(ua: string, installed: boolean): boolean {
  if (installed || isShellAgent(ua)) return false; // already in the iPhone app
  if (!/iPhone|iPod/.test(ua)) return false;
  if (!/Safari\//.test(ua) || !/Version\//.test(ua)) return false; // web views and in-app browsers leave these out or add their own
  if (
    /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo|Instagram|FBAN|FBAV|FB_IAB|FBIOS|TikTok|musical_ly|BytedanceWebview|Line\/|Snapchat|Twitter|LinkedInApp|Pinterest|MicroMessenger/i.test(
      ua,
    )
  )
    return false;
  return true;
}

export type InAppApp = "Instagram" | "TikTok" | "Facebook" | "Messenger" | "Snapchat" | "LinkedIn" | "X";
export type InAppBrowser = { app: InAppApp; os: "ios" | "android"; browser: "Safari" | "Chrome"; steps: string[] };

/**
 * The in-app browser a phone visitor is inside (owner, 2026-12-01, the Instagram bridge), or null in a real browser, on a
 * desktop or in an installed app. Order matters: Messenger's user agent also says Facebook.
 */
export function inAppBrowser(ua: string): InAppBrowser | null {
  const os = /iPhone|iPod|iPad/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : null;
  if (!os) return null;
  let app: InAppApp | null = null;
  if (/Instagram/i.test(ua)) app = "Instagram";
  else if (/TikTok|musical_ly|Bytedance/i.test(ua)) app = "TikTok";
  else if (/Messenger|FBAN\/Orca/i.test(ua)) app = "Messenger";
  else if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) app = "Facebook";
  else if (/Snapchat/i.test(ua)) app = "Snapchat";
  else if (/LinkedInApp/i.test(ua)) app = "LinkedIn";
  else if (/Twitter/i.test(ua)) app = "X";
  if (!app) return null;
  const browser = os === "ios" ? "Safari" : "Chrome";
  return { app, os, browser, steps: inAppSteps(app, os, browser) };
}

/** The plain steps to leave each app's own browser. Where an app's menu varies, the wording stays general and "Copy link" always works. */
export function inAppSteps(app: InAppApp, os: "ios" | "android", browser: "Safari" | "Chrome"): string[] {
  switch (app) {
    case "Instagram":
    case "TikTok":
      return ["Tap the ••• menu at the top right.", "Tap Open in external browser."];
    case "Facebook":
    case "Messenger":
      return ["Tap the ••• menu at the top right.", `Tap Open in ${browser} (or Open in external browser).`];
    case "Snapchat":
      return ["Tap the ⋮ or ••• menu at the top right.", `Tap Open in ${browser} (or Open in browser).`];
    case "LinkedIn":
      return [os === "ios" ? "Tap the compass icon at the bottom right." : "Tap the ⋮ menu at the top right.", `Tap Open in ${browser} (or Open in browser).`];
    case "X":
      return [os === "ios" ? "Tap the Share icon." : "Tap the ⋮ menu at the top right.", `Tap Open in ${browser} (or Open in browser).`];
  }
}

const KEY = "lf_home_screen_later";
export const homeScreenLater = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};
export const rememberHomeScreenLater = () => {
  try {
    localStorage.setItem(KEY, "1");
  } catch {}
};

/**
 * A link that leaves an app's own browser in one tap (owner, 2026-12-01: "there's a way inside Instagram to go from the
 * Instagram subpage to ..."). On iPhone (iOS 17 and later) the `x-safari-https://` form opens the page in Safari; on Android an
 * `intent://` link opens it in Chrome, falling back to the page itself. Only https pages; anything else gives null.
 */
export function openOutsideHref(os: "ios" | "android", url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  // https only (plain http just for this computer's own test server).
  const local = u.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
  if (u.protocol !== "https:" && !local) return null;
  if (os === "ios") return `x-safari-${u.href}`;
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.slice(0, -1)};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(u.href)};end`;
}
