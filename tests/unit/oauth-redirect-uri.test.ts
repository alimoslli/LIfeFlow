import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appleConfig } from "@/server/auth/apple";
import { googleSignInConfig } from "@/server/auth/google-signin";
import { googleConfig, redirectUriFor } from "@/server/integrations/google";
import { microsoftConfig, msRedirectUriFor } from "@/server/integrations/microsoft";
import { plaidConfig } from "@/server/integrations/plaid";

/** The return address handed to Google, Apple, Microsoft and Plaid is built from our own settings, never from the request's host. */
const ENV = {
  APP_URL: "https://app.skylingsapp.com/",
  GOOGLE_CLIENT_ID: "g",
  GOOGLE_CLIENT_SECRET: "s",
  MICROSOFT_CLIENT_ID: "m",
  MICROSOFT_CLIENT_SECRET: "s",
  APPLE_CLIENT_ID: "a",
  APPLE_TEAM_ID: "t",
  APPLE_KEY_ID: "k",
  APPLE_PRIVATE_KEY: "p",
  PLAID_CLIENT_ID: "c",
  PLAID_SECRET: "s",
  PLAID_REDIRECT_URI: "https://app.skylingsapp.com/plaid-oauth",
};
const EVIL = "https://evil.example";

describe("OAuth return addresses", () => {
  it("sign-in with Google and Apple come only from APP_URL (no APP_URL, no sign-in)", () => {
    expect(googleSignInConfig(ENV)?.redirectUri).toBe("https://app.skylingsapp.com/api/auth/google/callback");
    expect(appleConfig(ENV)?.redirectUri).toBe("https://app.skylingsapp.com/api/auth/apple/callback");
    const { APP_URL: _drop, ...noUrl } = ENV;
    void _drop;
    expect(googleSignInConfig(noUrl)).toBeNull();
    expect(appleConfig(noUrl)).toBeNull();
  });
  it("the Google and Microsoft connections use APP_URL whatever origin the request names", () => {
    const g = googleConfig(ENV)!;
    const m = microsoftConfig(ENV)!;
    expect(redirectUriFor(EVIL, g.appUrl)).toBe("https://app.skylingsapp.com/api/integrations/google/callback");
    expect(msRedirectUriFor(EVIL, m.appUrl)).toBe("https://app.skylingsapp.com/api/integrations/microsoft/callback");
  });
  it("the request's origin is a fallback only when APP_URL is not set at all (local development)", () => {
    expect(redirectUriFor("http://localhost:3000", googleConfig({ GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "s" })!.appUrl)).toBe(
      "http://localhost:3000/api/integrations/google/callback",
    );
  });
  it("Plaid's return address and webhook come from settings", () => {
    const p = plaidConfig(ENV)!;
    expect(p.redirectUri).toBe("https://app.skylingsapp.com/plaid-oauth");
    expect(p.webhookUrl).toBe("https://app.skylingsapp.com/api/integrations/plaid/webhook");
  });
  it("the start routes of the connections send a request that is not on the app address to the app address first", () => {
    for (const f of ["google", "microsoft"]) {
      const src = readFileSync(`src/app/api/integrations/${f}/start/route.ts`, "utf8");
      expect(src, f).toMatch(/cfg\.appUrl && req\.nextUrl\.origin !== cfg\.appUrl/);
    }
  });
  it("no sign-in or connection file builds a redirect_uri from a header", () => {
    for (const f of [
      "src/server/auth/google-signin.ts",
      "src/server/auth/apple.ts",
      "src/server/integrations/google.ts",
      "src/server/integrations/microsoft.ts",
      "src/server/integrations/plaid.ts",
    ]) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/headers\(\)|x-forwarded-host|get\("host"\)/);
    }
  });
});
