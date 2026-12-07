import { describe, expect, it } from "vitest";
import { isShellAgent, shellRoute } from "@/lib/shell-route";

const APP = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 LifeFlowApp";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";

// The iPhone app opens the app, never the website, and never shows internal tools (owner, 2026-12-06).
describe("inside the iPhone app", () => {
  it("knows the shell by its user agent, and nothing else", () => {
    expect(isShellAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 LifeFlowApp")).toBe(true);
    expect(isShellAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1")).toBe(false);
    expect(isShellAgent(APP)).toBe(true);
    expect(isShellAgent(SAFARI)).toBe(false);
    expect(isShellAgent("")).toBe(false);
    expect(isShellAgent(null)).toBe(false);
  });

  it("sends the front door to sign-in when signed out, and leaves it (Today) when signed in", () => {
    expect(shellRoute("/", false)).toEqual({ kind: "redirect", path: "/login" });
    expect(shellRoute("/", true)).toBeNull();
  });

  it("never shows the marketing pages", () => {
    expect(shellRoute("/landing", false)).toEqual({ kind: "redirect", path: "/login" });
    expect(shellRoute("/landing", true)).toEqual({ kind: "redirect", path: "/" });
    expect(shellRoute("/about", false)).toEqual({ kind: "redirect", path: "/login" });
    expect(shellRoute("/about/team", true)).toEqual({ kind: "redirect", path: "/" });
  });

  it("answers not found for the internal tools, signed in or not", () => {
    for (const p of ["/admin", "/admin/people", "/hq", "/hq/team", "/hq/passkey", "/hq-handoff", "/hq-sign-in"]) {
      expect(shellRoute(p, true)).toEqual({ kind: "notfound" });
      expect(shellRoute(p, false)).toEqual({ kind: "notfound" });
    }
  });

  it("leaves every other page as on the web: sign-in, the waitlist, legal, the app", () => {
    for (const p of ["/login", "/signup", "/waitlist", "/privacy", "/support", "/terms", "/tasks", "/calendar", "/settings", "/administer", "/hqx"])
      expect(shellRoute(p, true)).toBeNull();
    expect(shellRoute("/login", false)).toBeNull();
  });
});
