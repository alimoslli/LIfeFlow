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
  it("holds no credential and makes no request, and shows no money or place", () => {
    const code = (f: string) => read(f).replace(/\/\/.*$/gm, ""); // the words, not the comments
    const widget = code("ios/App/SkylingsWidget/SkylingsWidget.swift") + code("ios/App/Shared/WidgetShared.swift");
    expect(widget).not.toMatch(/URLSession|URLRequest|Keychain|Authorization|cookie|Cookie|Bearer/);
    expect(widget).toContain(".privacySensitive()");
    expect(widget).not.toMatch(/\$\(|amount|cents|balance|money/i);
    expect(code("ios/App/App/NativeWidgetPlugin.swift")).not.toMatch(/URLSession|URLRequest/);
  });
  it("is honest about age: says 'as of' when old and stops claiming a started thing is next", () => {
    const widget = read("ios/App/SkylingsWidget/SkylingsWidget.swift");
    expect(widget).toContain("as of ");
    expect(widget).toContain("Open Skylings to see what's next.");
    expect(widget).toContain("entry.date >= until");
    expect(widget).toContain("expiresAfter: TimeInterval = 24 * 60 * 60"); // a line older than a day is never shown
  });
});
