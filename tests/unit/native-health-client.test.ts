import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { looksLikeHealthKey } from "@/lib/native-health";
import { HEALTH_FIELDS, HEALTH_METRICS } from "@/server/services/health";
import { IOS_ASSOCIATED_HOSTS } from "@/lib/ios-app";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const swift = read("ios/App/App/NativeHealthPlugin.swift");

describe("the Apple Health handoff", () => {
  it("passes on only a key shaped like the server's", () => {
    expect(looksLikeHealthKey(`lfh_${"a".repeat(32)}`)).toBe(true);
    for (const bad of ["", "lfh_short", `lfh_${"a".repeat(31)}`, `xxx_${"a".repeat(32)}`, `lfh_${"a".repeat(32)}&x=1`, null, 5])
      expect(looksLikeHealthKey(bad)).toBe(false);
  });

  it("never puts the key in a URL, a log, local storage or an error", () => {
    const web = read("src/lib/native-health.ts");
    expect(web).not.toMatch(/console\./);
    expect(web).not.toMatch(/localStorage|sessionStorage|document\.cookie/);
    expect(web).not.toMatch(/\?key=|key=\$\{/);
    expect(swift).not.toMatch(/\bprint\(|NSLog|os_log|Logger\(/);
    expect(swift).not.toMatch(/call\.resolve\(\[[^\]]*(readKey\(\)(?! != nil)|\bkey\b)[^\]]*\]\)/); // the key itself is never given back to the page
    expect(swift).toContain("kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly");
    expect(swift).toContain("URLSession(configuration: .ephemeral)");
  });

  it("sends only to the app's own hosts, over https, to the ingest route", () => {
    for (const h of IOS_ASSOCIATED_HOSTS) expect(swift).toContain(`"${h}"`);
    expect(swift.match(/static let hosts = \[([^\]]+)\]/)?.[1].split(",").length).toBe(IOS_ASSOCIATED_HOSTS.length);
    expect(swift).toContain('url.scheme == "https"');
    expect(swift).toContain("/api/apple-health/ingest");
  });

  it("reads exactly what the server accepts: eight metrics, read only", () => {
    expect(Object.keys(HEALTH_METRICS)).toHaveLength(8);
    for (const field of ["steps", "activeEnergy", "exerciseMinutes", "sleepHours", "restingHeartRate", "weightKg", "distanceKm", "mindfulMinutes"]) {
      expect(HEALTH_FIELDS).toContain(field);
      expect(swift).toContain(`"${field}"`);
    }
    expect(swift).toContain("toShare: []"); // nothing is written to Health
    expect(swift.match(/HKQuantityType\(\.\w+\)|HKCategoryType\(\.\w+\)/g)?.filter((v, i, a) => a.indexOf(v) === i)).toHaveLength(8);
  });

  it("drops a value past the server's limit instead of failing the whole post", () => {
    const m = HEALTH_METRICS;
    const limits: Record<string, number> = {
      steps: m.steps.max,
      activeEnergy: m.active_energy_kcal.max,
      exerciseMinutes: m.exercise_minutes.max,
      sleepHours: m.sleep_hours.max,
      restingHeartRate: m.resting_heart_rate.max,
      weightKg: m.weight_kg.max,
      distanceKm: m.distance_km.max,
      mindfulMinutes: m.mindful_minutes.max,
    };
    for (const [k, v] of Object.entries(limits)) expect(swift.replace(/(\d)_(?=\d)/g, "$1")).toContain(`"${k}": ${v}`);
  });

  it("declares the purpose string, the entitlement, and no advertising use", () => {
    const plist = read("ios/App/App/Info.plist");
    expect(plist).toContain("NSHealthShareUsageDescription");
    expect(plist).not.toContain("NSHealthUpdateUsageDescription");
    expect(plist).toMatch(/never used for advertising/);
    expect(read("ios/App/App/App.entitlements")).toMatch(/com\.apple\.developer\.healthkit<\/key>\s*<true\/>/);
    expect(read("ios/App/App/PrivacyInfo.xcprivacy")).toContain("NSPrivacyCollectedDataTypeHealth");
    expect(read("ios/App/App.xcodeproj/project.pbxproj")).toContain("NativeHealthPlugin.swift in Sources");
  });
});
