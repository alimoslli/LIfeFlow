import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import config from "../../capacitor.config";
import { aasa } from "@/server/auth/aasa";
import { GET } from "@/app/.well-known/apple-app-site-association/route";
import { codeFromReturnUrl } from "@/lib/native-app";
import { IOS_ASSOCIATED_HOSTS, IOS_BUNDLE_ID } from "@/lib/ios-app";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

describe("apple-app-site-association", () => {
  it("is not served without a Team ID", async () => {
    const was = process.env.APPLE_TEAM_ID;
    delete process.env.APPLE_TEAM_ID;
    expect(GET().status).toBe(404);
    process.env.APPLE_TEAM_ID = "not-a-team";
    expect(GET().status).toBe(404);
    if (was !== undefined) process.env.APPLE_TEAM_ID = was;
    else delete process.env.APPLE_TEAM_ID;
  });

  it("serves JSON for passkeys and the two returns, with the team and bundle id", async () => {
    process.env.APPLE_TEAM_ID = "ABCDE12345";
    try {
      const res = GET();
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("application/json");
      const body = await res.json();
      expect(body.webcredentials.apps).toEqual([`ABCDE12345.${IOS_BUNDLE_ID}`]);
      expect(body.applinks.details[0].appIDs).toEqual([`ABCDE12345.${IOS_BUNDLE_ID}`]);
      expect(body.applinks.details[0].components.map((c: { "/": string }) => c["/"])).toEqual(["/plaid-oauth*", "/app-return*"]);
    } finally {
      delete process.env.APPLE_TEAM_ID;
    }
    expect(aasa({})).toBeNull();
  });
});

describe("the iPhone project keeps one bundle id", () => {
  it("is the same in the config, the Xcode project, the URL scheme and the entitlements", () => {
    expect(config.appId).toBe(IOS_BUNDLE_ID);
    const pbx = read("ios/App/App.xcodeproj/project.pbxproj");
    const ids = [...pbx.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect([IOS_BUNDLE_ID, `${IOS_BUNDLE_ID}.widget`]).toContain(id); // the app, and the widget inside it
    expect(read("ios/App/App/Info.plist")).toContain("<string>Skylings</string>");
    const ent = read("ios/App/App/App.entitlements");
    for (const h of IOS_ASSOCIATED_HOSTS) {
      expect(ent).toContain(`applinks:${h}`);
      expect(ent).toContain(`webcredentials:${h}`);
      expect(config.server?.allowNavigation).toContain(h);
    }
    expect(config.appName).toBe("Skylings");
  });

  it("declares no tracking and the microphone and camera reasons", () => {
    expect(read("ios/App/App/PrivacyInfo.xcprivacy")).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    const plist = read("ios/App/App/Info.plist");
    for (const k of ["NSMicrophoneUsageDescription", "NSCameraUsageDescription", "NSPhotoLibraryUsageDescription"]) expect(plist).toContain(k);
  });
});

describe("the sign-in return and what the shell allows", () => {
  const code = "b".repeat(43);
  it("takes the code only from https on our own hosts at /app-return", () => {
    expect(codeFromReturnUrl(`https://skylingsapp.com/app-return?code=${code}`)).toBe(code);
    expect(codeFromReturnUrl(`https://lifeflowweb.com/app-return?code=${code}`)).toBe(code);
    expect(codeFromReturnUrl(`https://evil.example/app-return?code=${code}`)).toBeNull();
    expect(codeFromReturnUrl(`https://skylingsapp.com/other?code=${code}`)).toBeNull();
    expect(codeFromReturnUrl(`http://skylingsapp.com/app-return?code=${code}`)).toBeNull();
    expect(codeFromReturnUrl(`skylings://auth?code=${code}`)).toBeNull();
    expect(codeFromReturnUrl(`https://skylingsapp.com/app-return?code=short`)).toBeNull();
  });

  it("registers no custom URL scheme for sign-in (any app could claim it), only the widget's skylings://open, and has the push entitlement", () => {
    const plist = read("ios/App/App/Info.plist");
    // the one scheme is the widget's tap link: it carries a plain path only and never a code or token (see AppDelegate and WidgetStore.pathFromOpenLink)
    expect([...plist.matchAll(/<key>CFBundleURLSchemes<\/key>\s*<array>([\s\S]*?)<\/array>/g)].map((m) => m[1].replace(/\s+/g, ""))).toEqual([
      "<string>skylings</string>",
    ]);
    expect(read("ios/App/App/AppDelegate.swift")).toContain("pathFromOpenLink");
    expect(read("ios/App/Shared/WidgetStore.swift")).not.toMatch(/code=|token=|"code"|"token"/);
    expect(read("ios/App/App/App.entitlements")).toContain("aps-environment");
    expect(read("ios/App/App/NativeAuthPlugin.swift")).toContain(".https(host:");
    expect(read("ios/App/App/NativeAuthPlugin.swift")).not.toMatch(/callbackURLScheme/);
  });

  it("lets no payment site open in the shell", () => {
    expect(JSON.stringify(config.server?.allowNavigation)).not.toMatch(/stripe/);
  });

  it("claims in the privacy manifest what the service handles, and still no tracking", () => {
    const m = read("ios/App/App/PrivacyInfo.xcprivacy");
    for (const t of [
      "Health",
      "Fitness",
      "EmailsOrTextMessages",
      "PhotosorVideos",
      "AudioData",
      "OtherUserContent",
      "DeviceID",
      "UserID",
      "OtherFinancialInfo",
      "CrashData",
    ])
      expect(m).toContain(`NSPrivacyCollectedDataType${t}<`);
  });

  it("pins the workflow's actions and the gem", () => {
    const wf = read(".github/workflows/ios.yml");
    for (const m of wf.matchAll(/uses: (\S+)@(\S+)/g)) expect(m[2]).toMatch(/^[0-9a-f]{40}$/);
    expect(wf).toMatch(/gem install xcodeproj -v \d+\.\d+\.\d+/);
  });
});
