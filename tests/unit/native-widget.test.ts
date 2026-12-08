import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { IOS_APP_GROUP, IOS_BUNDLE_ID, IOS_WIDGET_BUNDLE_ID } from "@/lib/ios-app";
import { widgetLineFrom } from "@/lib/native-widget";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const ok = { line: "Next: Calculus at 10:00 AM", state: "next", validUntil: "2026-11-16T15:00:00.000Z", asOf: "2026-11-16T12:40:00.000Z" };

describe("what reaches the widget", () => {
  it("is the four fields, a short line and a known state", () => {
    expect(widgetLineFrom(ok)).toEqual(ok);
    expect(widgetLineFrom({ ...ok, validUntil: null })).toMatchObject({ validUntil: null });
    // anything extra the server might one day add (a place, an amount, a link) is dropped before the plugin sees it
    expect(widgetLineFrom({ ...ok, href: "/x", location: "12 Maple", amount: 5 })).toEqual(ok);
  });
  it("refuses a bad answer", () => {
    for (const bad of [
      null,
      "x",
      {},
      { ...ok, line: "" },
      { ...ok, line: "x".repeat(301) },
      { ...ok, state: "money" },
      { ...ok, asOf: "yesterday" },
      { ...ok, validUntil: "soon" },
    ])
      expect(widgetLineFrom(bad), JSON.stringify(bad)).toBeNull();
  });
});

describe("the widget target", () => {
  it("shares one App Group and is signed into the app's identity", () => {
    expect(IOS_APP_GROUP).toBe(`group.${IOS_BUNDLE_ID}`);
    expect(IOS_WIDGET_BUNDLE_ID.startsWith(`${IOS_BUNDLE_ID}.`)).toBe(true);
    expect(read("ios/App/Shared/WidgetShared.swift")).toContain(`"${IOS_APP_GROUP}"`);
    for (const f of ["ios/App/App/App.entitlements", "ios/App/SkylingsWidget/SkylingsWidget.entitlements"])
      expect(read(f)).toContain(`<string>${IOS_APP_GROUP}</string>`);
    const pbx = read("ios/App/App.xcodeproj/project.pbxproj");
    expect(pbx).toContain(`PRODUCT_BUNDLE_IDENTIFIER = ${IOS_WIDGET_BUNDLE_ID};`);
    expect(pbx).toContain("SkylingsWidget.appex in Embed Foundation Extensions");
    expect(pbx).toContain("WidgetShared.swift in Sources");
    expect(read("ios/App/App/MainViewController.swift")).toContain("NativeWidgetPlugin()");
  });
  it("keeps the widget's key only in the Keychain, sends it only to the host the app saved, and shows no money or place", () => {
    const code = (f: string) => read(f).replace(/\/\/.*$/gm, ""); // the words, not the comments
    const store = code("ios/App/Shared/WidgetStore.swift");
    const api = code("ios/App/Shared/WidgetAPI.swift");
    // the key lives in the Keychain under the App Group's access group, never in UserDefaults
    expect(store).toContain("kSecAttrAccessGroup as String: SkylingsShared.group");
    expect(store).not.toMatch(/defaults\?\.set\(\s*key/);
    expect(store).toContain("kSecAttrAccessibleAfterFirstUnlock");
    // the only place the key is put on a request, and the address is never written in code
    expect(api).toContain("Bearer");
    expect(api).not.toMatch(/https:\/\/[a-z0-9-]+\.[a-z]/i);
    expect(store).not.toMatch(/https:\/\/[a-z0-9-]+\.[a-z]/i);
    expect(api).toContain("WidgetStore.clearAll()"); // a 401 clears everything
    const views = ["HomeViews", "LockViews", "DayLogic", "LiveActivityWidget", "Intents", "SkylingsWidget"]
      .map((f) => code(`ios/App/SkylingsWidget/${f}.swift`))
      .join("\n");
    expect(views).not.toMatch(/URLSession|URLRequest|Keychain|Authorization|Bearer|UserDefaults/); // views never touch the network or the key
    expect(views).toContain(".privacySensitive()");
    expect(views).not.toMatch(/\b(amount|cents|balance|money|health|LifeFlow|assistant)\b/i);
    expect(code("ios/App/App/NativeWidgetPlugin.swift")).not.toMatch(/URLSession|URLRequest/);
    expect(code("ios/App/App/NativeLivePlugin.swift")).not.toMatch(/URLSession|URLRequest/);
  });
  it("is honest about age: a day older than a day is never shown, and a refused key clears everything", () => {
    const logic = read("ios/App/SkylingsWidget/DayLogic.swift");
    expect(logic).toContain("24 * 3600");
    expect(logic).toContain("Open Skylings");
    expect(read("ios/App/Shared/WidgetStore.swift")).toContain("static func clearAll()");
    expect(read("ios/App/App/NativeWidgetPlugin.swift")).toContain("WidgetStore.clearAll()");
  });
  it("draws stop icons from the App Group's pixel icons and never from system symbols", () => {
    const code = (f: string) => read(f).replace(/\/\/.*$/gm, "");
    const views = ["HomeViews", "LockViews", "DayLogic", "LiveActivityWidget"].map((f) => code(`ios/App/SkylingsWidget/${f}.swift`)).join("\n");
    expect(views).not.toContain("systemName");
    expect(views).toContain(".interpolation(.none)");
    expect(code("ios/App/Shared/WidgetModels.swift")).toContain("var icons: [Icon]?");
  });
  it("shows an item's own words (homeTitle) only on the Home Screen, never on the Lock Screen, inline or Live Activity", () => {
    const code = (f: string) => read(f).replace(/\/\/.*$/gm, "");
    for (const f of ["LockViews", "LiveActivityWidget"]) expect(code(`ios/App/SkylingsWidget/${f}.swift`), f).not.toMatch(/homeTitle|homeText/);
    expect(code("ios/App/App/NativeLivePlugin.swift")).not.toMatch(/homeTitle/);
    const logic = code("ios/App/SkylingsWidget/DayLogic.swift");
    expect(logic).toContain("home ? WidgetDay.homeText"); // only when the Home Screen asks
    expect(code("ios/App/SkylingsWidget/LockViews.swift")).not.toContain("home: true");
    expect(code("ios/App/SkylingsWidget/HomeViews.swift")).toContain("home: true");
  });
  it("keeps the key on this device, opens only the paths the widget sends, and tells the server on sign-out", () => {
    const code = (f: string) => read(f).replace(/\/\/.*$/gm, "");
    const store = code("ios/App/Shared/WidgetStore.swift");
    expect(store).toContain("kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly");
    expect(store).not.toMatch(/kSecAttrAccessibleAfterFirstUnlock\b[^T]/);
    expect(store).toContain("static func isAllowedOpenPath");
    expect(store).toContain('p == "/today" || p == "/jarvis?voice=1"');
    expect(code("ios/App/App/NativeWidgetPlugin.swift")).toMatch(/revokeRequest\(\)[\s\S]*clearAll\(\)/);
    expect(code("ios/App/Shared/WidgetAPI.swift")).toContain('"/api/native/widget-key", method: "DELETE"');
  });
  it("registers the Live Activity plugin and asks for Live Activities", () => {
    expect(read("ios/App/App/MainViewController.swift")).toContain("NativeLivePlugin()");
    expect(read("ios/App/App/Info.plist")).toMatch(/<key>NSSupportsLiveActivities<\/key>\s*<true\/>/);
  });
});
