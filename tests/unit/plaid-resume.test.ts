import { describe, expect, it } from "vitest";
import { clearResumeToken, PLAID_TOKEN_TTL_MS, readResumeToken, saveResumeToken } from "@/lib/plaid-resume";

const store = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    size: () => m.size,
  };
};

describe("the bank sign-in resume token", () => {
  it("is returned while fresh, ignored and deleted when stale, and cleared on demand", () => {
    const s = store();
    saveResumeToken("link-sandbox-abc", s, 1000);
    expect(readResumeToken(s, 1000 + PLAID_TOKEN_TTL_MS - 1)).toBe("link-sandbox-abc");
    expect(readResumeToken(s, 1000 + PLAID_TOKEN_TTL_MS + 1)).toBeNull();
    expect(s.size()).toBe(0);
    saveResumeToken("x", s);
    clearResumeToken(s);
    expect(readResumeToken(s)).toBeNull();
  });

  it("drops an old plain-text value or junk instead of using it", () => {
    const s = store();
    s.setItem("lf-plaid-link-token", "link-sandbox-plain");
    expect(readResumeToken(s)).toBeNull();
    expect(s.size()).toBe(0);
  });
});
