import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { safePushPath } from "@/lib/native-push";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

describe("a tapped notification opens only a path on our own site", () => {
  it("accepts plain paths with a query", () => {
    expect(safePushPath("/tasks/123")).toBe("/tasks/123");
    expect(safePushPath("/?stop=abc")).toBe("/?stop=abc");
  });
  it("refuses other sites, schemes, protocol-relative and backslash tricks, control characters and non-strings", () => {
    for (const bad of [
      "https://evil.example/x",
      "//evil.example",
      "/\\evil.example",
      "javascript:alert(1)",
      "tasks/1",
      "",
      "/a\nb",
      "/a\u0000b",
      "/" + "a".repeat(600),
    ])
      expect(safePushPath(bad), bad).toBeNull();
    for (const bad of [null, undefined, 5, {}, ["/x"]]) expect(safePushPath(bad)).toBeNull();
  });
  it("is the same rule in the Swift plugin", () => {
    const swift = read("ios/App/App/NativePushPlugin.swift");
    expect(swift).toContain('s.hasPrefix("/")');
    expect(swift).toContain('!s.hasPrefix("//")');
    expect(swift).toContain('!s.contains("\\\\")');
  });
});

describe("the phone's push wiring", () => {
  it("sends sandbox from a debug build and production otherwise, and the plugin is registered and in the project", () => {
    const swift = read("ios/App/App/NativePushPlugin.swift");
    expect(swift).toMatch(/#if DEBUG\s+return "sandbox"\s+#else\s+return "production"/);
    expect(read("ios/App/App/MainViewController.swift")).toContain("NativePushPlugin()");
    expect(read("ios/App/App.xcodeproj/project.pbxproj")).toContain("NativePushPlugin.swift in Sources");
    expect(read("ios/App/App/App.entitlements")).toContain("aps-environment");
  });
  it("never asks for permission on its own: only requestPermission, called by the web's calm ask, asks", () => {
    const swift = read("ios/App/App/NativePushPlugin.swift");
    expect(swift.match(/requestAuthorization/g)?.length).toBe(1);
    expect(read("ios/App/App/AppDelegate.swift")).not.toContain("requestAuthorization");
  });
  it("keeps the account binding and the owed removals in the phone's own storage, and forgets on a different account", () => {
    const swift = read("ios/App/App/NativeAccountPlugin.swift");
    expect(read("ios/App/App/MainViewController.swift")).toContain("NativeAccountPlugin()");
    expect(read("ios/App/App.xcodeproj/project.pbxproj")).toContain("NativeAccountPlugin.swift in Sources");
    expect(swift).toContain("if prev != next");
    for (const forgets of ["HealthStore.wipe()", "SkylingsShared.clear()", "pushOffKey"]) expect(swift).toContain(forgets);
    expect(swift.replace(/\/\/.*$/gm, "")).not.toMatch(/localStorage|email/i); // the code, not its comments
  });
});
