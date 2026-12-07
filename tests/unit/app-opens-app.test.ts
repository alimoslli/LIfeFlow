import { describe, expect, it } from "vitest";
import { websiteInApp } from "@/proxy";

const APP = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 LifeFlowApp";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";

describe("the App Store app never shows the website", () => {
  it("signed out, the front page, landing and about go to sign-in", () => {
    for (const p of ["/", "/landing", "/about"]) expect(websiteInApp(p, APP, false)).toBe("/login");
  });
  it("signed in, / is Today and the website's pages go there", () => {
    expect(websiteInApp("/", APP, true)).toBeNull();
    expect(websiteInApp("/landing", APP, true)).toBe("/");
    expect(websiteInApp("/about", APP, true)).toBe("/");
  });
  it("app pages and sign-in are left alone", () => {
    for (const p of ["/login", "/signup", "/money", "/privacy", "/support"]) expect(websiteInApp(p, APP, false)).toBeNull();
  });
  it("a browser still gets the website", () => {
    expect(websiteInApp("/", SAFARI, false)).toBeNull();
    expect(websiteInApp("/landing", null, false)).toBeNull();
  });
});
