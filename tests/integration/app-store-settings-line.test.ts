import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/server/auth/sessions";
import { closeDb } from "@/server/db/client";

const h = vi.hoisted(() => ({ until: null as Date | null }));
vi.mock("@/server/auth/current-user", () => ({
  requireUser: async (): Promise<SessionUser> => ({
    id: "00000000-0000-4000-8000-000000000001",
    email: "a@b.c",
    name: "A",
    timezone: "UTC",
    accountKind: "standard",
    appleProUntil: h.until,
  }),
  withCurrentUser: async (fn: (s: unknown, u: unknown) => unknown) => fn({}, { timezone: "UTC" }),
}));
vi.mock("@/server/auth/money-lock", () => ({ moneyLocked: async () => false }));
vi.mock("@/server/services/accounts", async (orig) => ({
  ...(await orig<object>()),
  accountHasPassword: async () => true,
  appleAccessNotRevocable: async () => false,
}));
vi.mock("@/server/services/trash", () => ({ listTrash: async () => [] }));
vi.mock("@/app/(app)/settings/actions", () => ({ deleteAccountAction: async () => ({}) }));
vi.mock("@/app/(app)/settings/data/deleted-section", () => ({ DeletedSection: () => null }));

afterAll(closeDb);

describe("Settings > delete account", () => {
  it("says the subscription is through Apple only for someone with an active one, and not because of the paywall flag", async () => {
    const { default: Page } = await import("@/app/(app)/settings/data/page");
    const LINE = "Your subscription is through Apple. Cancel it in your Apple ID settings, or Apple keeps charging you.";
    h.until = new Date(Date.now() + 86_400_000);
    delete process.env.PAYWALL_IN_APP;
    expect(renderToStaticMarkup(await Page())).toContain(LINE);
    h.until = new Date(Date.now() - 1000);
    expect(renderToStaticMarkup(await Page())).not.toContain(LINE);
    h.until = null;
    expect(renderToStaticMarkup(await Page())).not.toContain(LINE);
  });
});
