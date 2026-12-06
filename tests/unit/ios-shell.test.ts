import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import config from "../../capacitor.config";
import { aasa } from "@/server/auth/aasa";
import { GET } from "@/app/.well-known/apple-app-site-association/route";
import { codeFromAppUrl } from "@/lib/native-app";
import { IOS_ASSOCIATED_HOSTS, IOS_URL_SCHEME, IOS_BUNDLE_ID } from "@/lib/ios-app";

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
    for (const id of ids) expect(id).toBe(IOS_BUNDLE_ID);
    expect(read("ios/App/App/Info.plist")).toContain("<string>Skylings</string>");
    const ent = read("ios/App/App/App.entitlements");
    for (const h of IOS_ASSOCIATED_HOSTS) {
      expect(ent).toContain(`applinks:${h}`);
      expect(ent).toContain(`webcredentials:${h}`);
      expect(config.server?.allowNavigation).toContain(h);
    }
    expect(config.appName).toBe("Skylings");
    expect(read("ios/App/App/Info.plist")).toContain(`<string>${IOS_URL_SCHEME}</string>`);
  });

  it("declares no tracking and the microphone and camera reasons", () => {
    expect(read("ios/App/App/PrivacyInfo.xcprivacy")).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    const plist = read("ios/App/App/Info.plist");
    for (const k of ["NSMicrophoneUsageDescription", "NSCameraUsageDescription", "NSPhotoLibraryUsageDescription"]) expect(plist).toContain(k);
  });

  it("takes a sign-in code only from the app's own address", () => {
    const code = "a".repeat(43);
    expect(codeFromAppUrl(`${IOS_URL_SCHEME}://auth?code=${code}`)).toBe(code);
    expect(codeFromAppUrl(`other://auth?code=${code}`)).toBeNull();
    expect(codeFromAppUrl(`${IOS_URL_SCHEME}://other?code=${code}`)).toBeNull();
    expect(codeFromAppUrl(`${IOS_URL_SCHEME}://auth?code=short`)).toBeNull();
  });
});
