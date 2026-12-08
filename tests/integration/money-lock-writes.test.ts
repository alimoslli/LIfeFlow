import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/server/auth/sessions";
import { closeDb } from "@/server/db/client";
import { financialGoals, personalGoals, transactions } from "@/server/db/schema";
import { withUser, type UserScope } from "@/server/db/with-user";
import { MONEY_LOCKED_LINE } from "@/server/auth/money-writes";
import { makeUser } from "../helpers";

const h = vi.hoisted(() => ({ user: null as SessionUser | null, locked: true }));
vi.mock("@/server/auth/current-user", () => ({
  withCurrentUser: async (fn: (s: UserScope, u: SessionUser) => Promise<unknown>) => withUser(h.user!.id, (s) => fn(s, h.user!)),
  getSessionUser: async () => h.user,
  requireUser: async () => h.user,
}));
vi.mock("@/server/auth/money-lock", async (orig) => ({ ...(await orig<object>()), moneyLocked: async () => h.locked }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "localhost" }), cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/server/services/proactive/events", () => ({ proactiveAfterMutation: () => {} }));

const { createGoalAction } = await import("@/app/(app)/finances/actions");
const { createPersonalGoalAction } = await import("@/app/(app)/goals/actions");
const { trashAction, restoreAction } = await import("@/app/(app)/trash-actions");
const { POST: replay } = await import("@/app/api/offline/replay/route");

afterAll(closeDb);

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};

let u: Awaited<ReturnType<typeof makeUser>>;
beforeEach(async () => {
  u = await makeUser("Locked Money");
  h.user = { id: u.user.id, email: u.user.email, name: u.user.name, timezone: u.user.timezone, accountKind: "standard", preferences: {} };
});

describe("money writes respect the Money lock (COO, 2026-12-08)", () => {
  it("a money action is refused in plain words while locked and saves nothing; unlocked it saves", async () => {
    h.locked = true;
    expect(await createGoalAction(null, form({ name: "Trip", target: "500" }))).toMatchObject({ ok: false, error: MONEY_LOCKED_LINE });
    expect(await u.run((s) => s.tx.select().from(financialGoals).where(eq(financialGoals.userId, u.user.id)))).toHaveLength(0);
    h.locked = false;
    expect(await createGoalAction(null, form({ name: "Trip", target: "500" }))).toMatchObject({ ok: true });
    expect(await u.run((s) => s.tx.select().from(financialGoals).where(eq(financialGoals.userId, u.user.id)))).toHaveLength(1);
  });

  it("a non-money action still works while locked", async () => {
    h.locked = true;
    expect(await createPersonalGoalAction(null, form({ title: "Read 12 books" }))).toMatchObject({ ok: true });
    expect(await u.run((s) => s.tx.select().from(personalGoals).where(eq(personalGoals.userId, u.user.id)))).toHaveLength(1);
  });

  it("moving a money goal to the trash and bringing it back are refused while locked", async () => {
    h.locked = false;
    await createGoalAction(null, form({ name: "Car", target: "900" }));
    const [g] = await u.run((s) => s.tx.select().from(financialGoals).where(eq(financialGoals.userId, u.user.id)));
    h.locked = true;
    expect(await trashAction("goal", g.id)).toMatchObject({ ok: false, error: MONEY_LOCKED_LINE });
    h.locked = false;
    const moved = await trashAction("goal", g.id);
    expect(moved).toMatchObject({ ok: true });
    h.locked = true;
    expect(await restoreAction(moved!.undo!)).toMatchObject({ ok: false, error: MONEY_LOCKED_LINE });
    h.locked = false;
    expect(await restoreAction(moved!.undo!)).toMatchObject({ ok: true });
  });

  it("an offline spend waits while locked (kept on the phone, not dropped); a to-do in the same batch lands", async () => {
    h.locked = true;
    const spend = {
      id: crypto.randomUUID(),
      kind: "transaction.create",
      data: { accountId: crypto.randomUUID(), amountCents: 1250, description: "Lunch", date: "2026-12-07" },
    };
    const todo = { id: crypto.randomUUID(), kind: "task.create", data: { title: "Call mom" } };
    const res = await replay(
      new Request("http://localhost/api/offline/replay", {
        method: "POST",
        headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json" },
        body: JSON.stringify({ ops: [spend, todo] }),
      }),
    );
    const body = (await res.json()) as { results: { id: string; status: string; error?: string; retryable?: boolean }[] };
    expect(body.results.find((r) => r.id === spend.id)).toMatchObject({ status: "failed", error: MONEY_LOCKED_LINE, retryable: true, waiting: true });
    expect(body.results.find((r) => r.id === todo.id)?.status).toMatch(/applied/);
    expect(await u.run((s) => s.tx.select().from(transactions).where(eq(transactions.userId, u.user.id)))).toHaveLength(0);
  });
});
