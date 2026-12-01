/**
 * Whether the two steps to add LifeFlow to the Home Screen can work on this device (owner, 2026-12-01, "Home Screen first").
 * Only an iPhone in Safari itself, not installed yet: other iPhone browsers and the in-app browsers of Instagram, TikTok,
 * Facebook and the like have no such Share step, and Android and desktop have their own install prompt.
 */
export function iphoneSafariCanInstall(ua: string, installed: boolean): boolean {
  if (installed) return false;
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
