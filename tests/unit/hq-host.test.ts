import { describe, expect, it } from "vitest";
import { hostRule, hqHostFrom, hqOrigin } from "@/lib/hq-host";
import { relyingParty, RelyingPartyConfigError } from "@/server/auth/passkeys";

const HQ = "hq.lifeflowweb.com";
const rule = (host: string, pathname: string, signedIn = true, hqHost: string | null = HQ, search = "") =>
  hostRule({ hqHost, host, pathname, search, signedIn });

describe("HQ_HOST", () => {
  it("is off unless set to a plain host", () => {
    expect(hqHostFrom({})).toBeNull();
    expect(hqHostFrom({ HQ_HOST: "  " })).toBeNull();
    expect(hqHostFrom({ HQ_HOST: "https://hq.x.com/path" })).toBeNull();
    expect(hqHostFrom({ HQ_HOST: "HQ.LifeFlowWeb.com" })).toBe(HQ);
    expect(hqOrigin(HQ)).toBe(`https://${HQ}`);
    expect(hqOrigin("localhost:3100")).toBe("http://localhost:3100");
  });
  it("changes nothing when unset", () => {
    for (const p of ["/", "/hq", "/hq/work", "/login", "/admin"]) expect(rule("lifeflowweb.com", p, true, null)).toBeNull();
  });
});

describe("the HQ host", () => {
  it("serves HQ at / for the owner and the sign-in screen when signed out", () => {
    expect(rule(HQ, "/")).toEqual({ kind: "rewrite", path: "/hq" });
    expect(rule(HQ, "/", false)).toEqual({ kind: "redirect", path: "/hq-sign-in" });
    expect(rule(HQ.toUpperCase(), "/", false)).toEqual({ kind: "redirect", path: "/hq-sign-in" });
  });
  it("sends signed-out HQ pages to the sign-in screen", () => {
    expect(rule(HQ, "/hq", false)).toEqual({ kind: "redirect", path: "/hq-sign-in" });
    expect(rule(HQ, "/hq/work", false)).toEqual({ kind: "redirect", path: "/hq-sign-in" });
    expect(rule(HQ, "/hq/work", true)).toEqual({ kind: "pass" });
  });
  it("lets through only what HQ needs", () => {
    for (const p of ["/hq-sign-in", "/api/hq-auth/options", "/api/hq-auth/handoff", "/api/hq/report", "/api/hq/inbox", "/_next/data/x.json"]) {
      expect(rule(HQ, p, false), p).toEqual({ kind: "pass" });
    }
  });
  it("serves Admin too, signed in, and sends a signed-out visitor to the sign-in screen (owner, 2026-12-07)", () => {
    for (const p of ["/admin", "/admin/people", "/admin/hq/settings"]) {
      expect(rule(HQ, p, true), p).toEqual({ kind: "pass" });
      expect(rule(HQ, p, false), p).toEqual({ kind: "redirect", path: "/hq-sign-in" });
    }
  });
  it("answers a plain 404 to everything else, signed in or not", () => {
    for (const p of ["/login", "/landing", "/settings", "/api/auth/passkey/verify", "/api/jarvis/chat", "/hqx", "/hq-handoff", "/api/hqx", "/api/errorsx"]) {
      expect(rule(HQ, p, true), p).toEqual({ kind: "notfound" });
      expect(rule(HQ, p, false), p).toEqual({ kind: "notfound" });
    }
    // Browser errors from HQ still reach the error reports.
    expect(rule(HQ, "/api/errors", false)).toEqual({ kind: "pass" });
  });
});

describe("the main host when HQ_HOST is set", () => {
  it("hands /hq over to the HQ host, keeping the path and query", () => {
    expect(rule("lifeflowweb.com", "/hq")).toEqual({ kind: "redirect-external", url: `https://${HQ}/hq` });
    expect(rule("lifeflowweb.com", "/hq/work", false, HQ, "?desk=1")).toEqual({ kind: "redirect-external", url: `https://${HQ}/hq/work?desk=1` });
  });
  it("leaves everything else, /admin and the agents' /api/hq included", () => {
    for (const p of ["/", "/admin", "/admin/hq/settings", "/api/hq/report", "/hq-handoff", "/login", "/hqx"]) expect(rule("lifeflowweb.com", p), p).toBeNull();
  });
});

describe("passkey origins", () => {
  it("accept only the site and the HQ address", () => {
    const env = { APP_URL: "https://lifeflowweb.com", HQ_HOST: HQ };
    const rp = relyingParty("https://evil.example/x", env);
    expect(rp.rpID).toBe("lifeflowweb.com");
    expect(rp.origins).toEqual(["https://lifeflowweb.com", `https://${HQ}`]);
    expect(relyingParty("https://x/", { APP_URL: "https://lifeflowweb.com" }).origins).toEqual(["https://lifeflowweb.com"]);
    // registration still happens on the site itself
    expect(rp.origin).toBe("https://lifeflowweb.com");
  });
});

describe("a wrong HQ_HOST", () => {
  it("is ignored when it is the main site's own host", () => {
    expect(hqHostFrom({ HQ_HOST: "lifeflowweb.com", APP_URL: "https://lifeflowweb.com" })).toBeNull();
    expect(hqHostFrom({ HQ_HOST: "hq.lifeflowweb.com", APP_URL: "https://lifeflowweb.com" })).toBe("hq.lifeflowweb.com");
    expect(hqHostFrom({ HQ_HOST: "https://hq.lifeflowweb.com" })).toBeNull();
  });
  it("refuse loudly when the HQ address is not the rpID or under it (every HQ passkey would fail)", () => {
    const bad = { APP_URL: "https://app.skylingsapp.com", HQ_HOST: "hq.skylingsapp.com" }; // rpID falls back to app.skylingsapp.com
    expect(() => relyingParty("https://x/", bad)).toThrow(RelyingPartyConfigError);
    expect(() => relyingParty("https://x/", { ...bad, WEBAUTHN_RP_ID: "lifeflowweb.com" })).toThrow(/WEBAUTHN_RP_ID/);
    expect(() => relyingParty("https://x/", { ...bad, WEBAUTHN_RP_ID: "notskylingsapp.com" })).toThrow(RelyingPartyConfigError);
    expect(relyingParty("https://x/", { ...bad, WEBAUTHN_RP_ID: "skylingsapp.com" }).rpID).toBe("skylingsapp.com");
    expect(relyingParty("https://x/", { ...bad, HQ_HOST: "app.skylingsapp.com" }).origins).toHaveLength(1); // HQ_HOST equal to the app is ignored
  });
});
