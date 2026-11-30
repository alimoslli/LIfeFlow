import { describe, expect, it } from "vitest";
import { costOf } from "../../scripts/hq";
import { checkVoice } from "@/server/hq/voice-check";
import { STANDING } from "@/server/hq/wording";
import { neverAreas, NEVER_KINDS, STANDING_KINDS, standingState, usedNote } from "@/server/services/hq-standing-yes";

/** Standing yeses (Track 1 step 6): the never-list words, the state of a yes, and HQ's words for it. */
describe("the never-list words", () => {
  it("catches every area the owner named", () => {
    const cases: [string, string][] = [
      ["Fix the sign-in page", "sign_in"],
      ["Reset the password flow", "sign_in"],
      ["Turn on two-step for admins", "sign_in"],
      ["Rotate the API keys", "sign_in"],
      ["Change the money rules for bills", "money_rules"],
      ["New pricing for students", "money_rules"],
      ["Let kids under 13 in", "minors"],
      ["Loosen the age lock", "minors"],
      ["Delete old accounts", "deleting"],
      ["Drop the table we don't use", "deleting"],
      ["Deploy the fix", "deploys"],
      ["Push it to production", "deploys"],
      ["Merge it into main", "main"],
    ];
    for (const [text, area] of cases) expect(neverAreas(text), text).toContain(area);
  });

  it("leaves everyday work alone", () => {
    for (const t of [
      "small fixes",
      "posts under 30 seconds",
      "spend under $5",
      "Can I fix the sync on Today?",
      "Tidy the Goals page spacing",
      "Buy 30 credits",
    ])
      expect(neverAreas(t), t).toEqual([]);
  });

  it("the never kinds are never standing kinds", () => {
    for (const k of NEVER_KINDS) expect((STANDING_KINDS as readonly string[]).includes(k)).toBe(false);
    expect(Object.keys(STANDING.kinds).sort()).toEqual([...STANDING_KINDS].sort());
  });
});

describe("where a standing yes stands", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  const base = { endedAt: null, expiresAt: new Date("2026-12-01T00:00:00Z"), maxUses: 3, uses: 0, maxCents: null, centsUsed: 0 };
  it("active, used up, expired or ended", () => {
    expect(standingState(base, now)).toBe("active");
    expect(standingState({ ...base, uses: 3 }, now)).toBe("used_up");
    expect(standingState({ ...base, maxUses: null, maxCents: 500, centsUsed: 500 }, now)).toBe("used_up");
    expect(standingState({ ...base, expiresAt: now }, now)).toBe("expired");
    expect(standingState({ ...base, endedAt: now }, now)).toBe("ended");
  });
});

describe("HQ's words for it", () => {
  const BANNED = [/\bapprov/i, /\breject/i, /\bsubmit\b/i, /\bpending\b/i, /status:/i, /needs your yes/i, /—/];
  const all = (v: unknown): string[] =>
    typeof v === "string"
      ? [v]
      : typeof v === "function"
        ? [String(v("small fixes", "Can I fix the sync?"))]
        : v && typeof v === "object"
          ? Object.values(v).flatMap(all)
          : [];
  it("never says Approve, Reject or Submit", () => {
    const words = all(STANDING);
    expect(words.length).toBeGreaterThan(20);
    expect(words.filter((w) => BANNED.some((b) => b.test(w)))).toEqual([]);
  });

  it("the room's note passes the voice check, and falls back when the ask doesn't", () => {
    expect(usedNote("small fixes", { title: "Can I fix the sync on Today?" })).toBe(STANDING.usedFor("small fixes", "Can I fix the sync on Today?"));
    expect(checkVoice(usedNote("small fixes", { title: "Can I fix the sync on Today?" })).ok).toBe(true);
    expect(usedNote("small fixes", { title: "Status: sync fix; CI green" })).toBe(STANDING.usedForShort("small fixes"));
    for (const s of [STANDING.usedForShort("posts under 30 seconds"), STANDING.usedForPlain]) expect(checkVoice(s).ok, s).toBe(true);
  });
});

describe("the CLI's --cost", () => {
  it("is dollars, sent as cents", () => {
    expect(costOf(undefined)).toEqual({});
    expect(costOf("3.50")).toEqual({ costCents: 350 });
    expect(costOf("$5")).toEqual({ costCents: 500 });
    expect(() => costOf("five")).toThrow();
  });
});
