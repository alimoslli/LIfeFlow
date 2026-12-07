import { describe, expect, it } from "vitest";
import { inviteLink, validInviteCode } from "@/server/services/invites";
import { siteConfigFrom, siteRule, type SiteConfig } from "@/lib/site-host";

const ENV = { SITE_HOST: "skylingsapp.com", APP_URL: "https://app.skylingsapp.com", HQ_HOST: "hq.skylingsapp.com" };
const CFG = siteConfigFrom(ENV) as SiteConfig;
const CODE = "abcd2345wxyz";

describe("the invite link a person shares", () => {
  it("names the website when the split is on", () => {
    expect(inviteLink(CODE, "https://app.skylingsapp.com", ENV)).toBe(`https://skylingsapp.com/?invite=${CODE}`);
    expect(inviteLink(CODE, "https://app.skylingsapp.com", { ...ENV, SITE_URL: "https://skylings.example/" })).toBe(`https://skylings.example/?invite=${CODE}`);
  });
  it("is today's address, unchanged, when the split is off", () => {
    expect(inviteLink(CODE, "https://lifeflowweb.com", { APP_URL: "https://lifeflowweb.com" })).toBe(`https://lifeflowweb.com/?invite=${CODE}`);
    expect(inviteLink(CODE, "http://localhost:3000", {})).toBe(`http://localhost:3000/?invite=${CODE}`);
  });
  it("drops a code with the wrong shape instead of putting it in the link", () => {
    for (const bad of ["", "ab", "x".repeat(40), "a b c d e f", "<script>alert(1)</script>", "abc/../def", "abcdef?x=1", null, undefined]) {
      const link = inviteLink(bad, "https://app.skylingsapp.com", ENV);
      expect(link, String(bad)).toBe("https://skylingsapp.com");
      expect(validInviteCode(bad as string)).toBeNull();
    }
  });
});

describe("a website visit with a code ends on the app's sign-up with the same code", () => {
  const visit = (pathname: string, search: string) => siteRule({ cfg: CFG, host: "skylingsapp.com", pathname, search, signedIn: false });
  it("the front page itself stays the website (it says who invited and carries the code in its buttons)", () => {
    expect(visit("/", `?invite=${CODE}`)).toEqual({ kind: "serve" });
  });
  it("its sign-up and sign-in buttons (/signup?invite=…) go 308 to the app host with the code kept", () => {
    expect(visit("/signup", `?invite=${CODE}`)).toEqual({ kind: "redirect-external", url: `https://app.skylingsapp.com/signup?invite=${CODE}`, status: 308 });
    expect(visit("/login", `?invite=${CODE}`)).toMatchObject({ url: `https://app.skylingsapp.com/login?invite=${CODE}` });
  });
});
