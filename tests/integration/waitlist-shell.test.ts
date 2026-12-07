import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db/client";
import { adminActions, users } from "@/server/db/schema";
import { letInThroughApp } from "@/server/services/waitlist";
import { makeUser } from "../helpers";

afterAll(closeDb);

const row = async (id: string) =>
  (await getDb().select({ access: users.access, acceptedAt: users.acceptedAt, plan: users.plan }).from(users).where(eq(users.id, id)))[0];
const records = async (id: string) => getDb().select().from(adminActions).where(eq(adminActions.targetUserId, id));

describe("letting a waiting account in through the iPhone app", () => {
  it("lets them in once, keeps the plan, and records it", async () => {
    const { user } = await makeUser("Shell Sam");
    expect((await row(user.id)).access).toBe("waiting");
    expect(await letInThroughApp(getDb(), user.id)).toBe(true);
    const after = await row(user.id);
    expect(after.access).toBe("in");
    expect(after.acceptedAt).toBeInstanceOf(Date);
    expect(after.plan).toBe("free");
    expect(await letInThroughApp(getDb(), user.id)).toBe(false); // safe to re-run
    const rs = await records(user.id);
    expect(rs).toHaveLength(1);
    expect(rs[0].action).toBe("waitlist.in_via_app");
  });

  it("never lets in an age-locked, suspended, or deleted account", async () => {
    const locked = (await makeUser("Locked Lee")).user;
    await getDb()
      .update(users)
      .set({ preferences: { ageBlockedAt: new Date().toISOString() } })
      .where(eq(users.id, locked.id));
    const suspended = (await makeUser("Susp Sue")).user;
    await getDb().update(users).set({ suspendedAt: new Date() }).where(eq(users.id, suspended.id));
    expect(await letInThroughApp(getDb(), locked.id)).toBe(false);
    expect(await letInThroughApp(getDb(), suspended.id)).toBe(false);
    expect((await row(locked.id)).access).toBe("waiting");
    expect((await row(suspended.id)).access).toBe("waiting");
    expect(await records(locked.id)).toHaveLength(0);
    expect(await letInThroughApp(getDb(), "00000000-0000-4000-8000-000000000000")).toBe(false);
  });
});
