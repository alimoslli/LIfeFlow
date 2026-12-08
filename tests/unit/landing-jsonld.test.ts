import { describe, expect, it } from "vitest";
import { FAQS, INSTAGRAM, jsonLdScript, landingJsonLd } from "@/lib/landing-jsonld";

describe("front page structured data", () => {
  const env = { SITE_URL: "https://example.test" };
  const ld = landingJsonLd(env);

  it("is valid JSON, escaped for a script tag, and round-trips", () => {
    const out = jsonLdScript(landingJsonLd({ SITE_URL: "https://example.test/</script><b>" }));
    expect(out).not.toContain("<");
    expect(JSON.parse(out)["@context"]).toBe("https://schema.org");
  });

  it("follows siteUrl() and has no price", () => {
    const text = JSON.stringify(ld);
    expect(text).toContain("https://example.test/");
    expect(text).not.toMatch(/offers|price/i);
    expect(JSON.stringify(landingJsonLd({ SITE_URL: "https://other.test" }))).not.toContain("example.test");
    const org = ld["@graph"][0] as { sameAs: string[] };
    expect(org.sameAs).toEqual([INSTAGRAM]);
  });

  it("FAQ matches the page's FAQ items", () => {
    const faq = ld["@graph"][2] as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
    expect(faq.mainEntity.map((m) => [m.name, m.acceptedAnswer.text])).toEqual(FAQS.map((f) => [f.q, f.a]));
    expect(FAQS.length).toBeGreaterThan(0);
  });
});
