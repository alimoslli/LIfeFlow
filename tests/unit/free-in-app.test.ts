import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canConnect, FREE_IN_APP } from "@/server/billing";

// Owner, 2026-12-07: "Keep them free in the app for now": connecting Google, Microsoft, Canvas and the bank is free inside the
// iPhone app until Apple in-app purchase exists; the web keeps its Pro rule.
const APP = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 LifeFlowApp";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
const cfg = { secretKey: "sk", webhookSecret: "wh", priceId: "price" } as unknown as Parameters<typeof canConnect>[3];
const free = { plan: "free", accountKind: "standard" } as const;
const pro = { plan: "pro", accountKind: "standard" } as const;

describe("connections are free in the app, Pro on the web", () => {
  it("lets a free account connect each of the four inside the app", () => {
    for (const what of FREE_IN_APP) expect(canConnect(free, what, APP, cfg), what).toBe(true);
  });

  it("keeps the Pro rule in a browser", () => {
    for (const what of FREE_IN_APP) {
      expect(canConnect(free, what, SAFARI, cfg), what).toBe(false);
      expect(canConnect(free, what, null, cfg), what).toBe(false);
      expect(canConnect(pro, what, SAFARI, cfg), what).toBe(true);
    }
  });

  it("frees nothing while billing is unset that wasn't already free", () => {
    for (const what of FREE_IN_APP) expect(canConnect(free, what, SAFARI, null)).toBe(true);
  });

  it("every door to connect one of them asks this rule, not the plan alone", () => {
    const doors: [string, string][] = [
      ["src/app/api/integrations/google/start/route.ts", '"google"'],
      ["src/app/api/integrations/microsoft/start/route.ts", '"microsoft"'],
      ["src/app/api/integrations/plaid/link-token/route.ts", '"bank"'],
      ["src/app/(app)/settings/integrations/actions.ts", '"canvas"'],
    ];
    for (const [file, what] of doors) {
      const src = readFileSync(file, "utf8");
      expect(src, file).toContain(`canConnect(`);
      expect(src, file).toContain(what);
      expect(src, file).not.toMatch(/!isPro\(/);
    }
  });
});
