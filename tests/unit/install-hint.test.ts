import { describe, expect, it } from "vitest";
import { iphoneSafariCanInstall, inAppBrowser, openOutsideHref } from "@/lib/install-hint";

const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21E236 Instagram 330.0.0.0";
const INSTAGRAM_SAFARISTRING =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1 Instagram 330.0.0.0";
const TIKTOK =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_33.0 BytedanceWebview/d8a21c6";
const FACEBOOK = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/450.0]";
const CHROME_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Mobile Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15";

describe("the iPhone app", () => {
  it("is never asked to be put on the Home Screen, even with Safari's words in its user agent", () => {
    expect(iphoneSafariCanInstall(SAFARI, false)).toBe(true);
    expect(iphoneSafariCanInstall(`${SAFARI} LifeFlowApp`, false)).toBe(false);
  });
});

describe("inAppBrowser", () => {
  const IG_ANDROID =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/123.0 Mobile Safari/537.36 Instagram 330.0.0.0 Android";
  const MESSENGER = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS;FBAV/450.0;FBAN/MessengerForiOS]";
  const SNAP = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Snapchat/12.0";
  const LINKEDIN = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [LinkedInApp]/9.0";
  const X = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Twitter for iPhone";
  it("names the app and the way out on an iPhone", () => {
    expect(inAppBrowser(INSTAGRAM)).toMatchObject({ app: "Instagram", os: "ios", browser: "Safari" });
    expect(inAppBrowser(INSTAGRAM)?.steps.join(" ")).toContain("Open in external browser");
    expect(inAppBrowser(TIKTOK)).toMatchObject({ app: "TikTok", browser: "Safari" });
    expect(inAppBrowser(INSTAGRAM_SAFARISTRING)?.app).toBe("Instagram");
  });
  it("says Chrome on Android", () => expect(inAppBrowser(IG_ANDROID)).toMatchObject({ app: "Instagram", os: "android", browser: "Chrome" }));
  it("tells Messenger from Facebook, and knows the others", () => {
    expect(inAppBrowser(FACEBOOK)?.app).toBe("Facebook");
    expect(inAppBrowser(MESSENGER)?.app).toBe("Messenger");
    expect(inAppBrowser(SNAP)?.app).toBe("Snapchat");
    expect(inAppBrowser(LINKEDIN)?.app).toBe("LinkedIn");
    expect(inAppBrowser(X)?.app).toBe("X");
  });
  it.each([SAFARI, CHROME_IOS, ANDROID, MAC])("is null in a real browser: %s", (ua) => expect(inAppBrowser(ua)).toBeNull());
  it("never gives Home Screen steps or an em dash", () => {
    for (const ua of [INSTAGRAM, TIKTOK, FACEBOOK, MESSENGER, SNAP, LINKEDIN, X]) {
      expect(inAppBrowser(ua)!.steps.join(" ")).not.toMatch(/Home Screen|Share, then|—/);
    }
  });
});

describe("iphoneSafariCanInstall", () => {
  it("is true for iPhone Safari that isn't installed", () => expect(iphoneSafariCanInstall(SAFARI, false)).toBe(true));
  it("is false once installed", () => expect(iphoneSafariCanInstall(SAFARI, true)).toBe(false));
  it.each([INSTAGRAM, INSTAGRAM_SAFARISTRING, TIKTOK, FACEBOOK, CHROME_IOS, ANDROID, MAC])("is false for %s", (ua) =>
    expect(iphoneSafariCanInstall(ua, false)).toBe(false),
  );
});

describe("leaving an app's own browser in one tap", () => {
  it("opens Safari on iPhone and Chrome on Android, keeping the invite code", () => {
    expect(openOutsideHref("ios", "https://lifeflowweb.com/?invite=abc123")).toBe("x-safari-https://lifeflowweb.com/?invite=abc123");
    expect(openOutsideHref("android", "https://lifeflowweb.com/signup?invite=abc123")).toBe(
      "intent://lifeflowweb.com/signup?invite=abc123#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Flifeflowweb.com%2Fsignup%3Finvite%3Dabc123;end",
    );
  });
  it("only for real https pages", () => {
    expect(openOutsideHref("ios", "javascript:alert(1)")).toBeNull();
    expect(openOutsideHref("ios", "http://lifeflowweb.com/")).toBeNull();
    expect(openOutsideHref("ios", "not a url")).toBeNull();
    expect(openOutsideHref("ios", "http://localhost:3100/waitlist")).toBe("x-safari-http://localhost:3100/waitlist");
  });
});
