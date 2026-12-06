import { eq } from "drizzle-orm";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/server/db/client";
import { appAccess, users } from "@/server/db/schema";
import { createSession } from "@/server/auth/sessions";
import { makeUser } from "../helpers";

// The real session layer (nothing about the user is mocked): only the cookie the request would carry.
const h = vi.hoisted(() => ({ token: "" as string }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "localhost" }),
  cookies: async () => ({ get: (n: string) => (n === SESSION_COOKIE_NAME && h.token ? { value: h.token } : undefined) }),
}));
const SESSION_COOKIE_NAME = "bf_session";

const appKey = await import("@/app/api/apple-health/app-key/route");
const widget = await import("@/app/api/widget/next/route");
const account = await import("@/app/api/native/account/route");
const push = await import("@/app/api/push/native/route");

afterAll(closeDb);
afterEach(async () => {
  await getDb().update(appAccess).set({ waitlistOn: false });
});

const req = (method: string, body?: unknown) =>
  new Request("http://localhost/x", { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const device = { token: "cd".repeat(32), platform: "ios", environment: "sandbox" };
const hit = {
  "app-key POST": () => appKey.POST(req("POST")),
  "app-key DELETE": () => appKey.DELETE(req("DELETE")),
  "widget GET": () => widget.GET(),
  "push POST": () => push.POST(req("POST", device)),
};
const signIn = async (mutate?: (id: string) => Promise<void>) => {
  const { user } = await makeUser();
  await mutate?.(user.id);
  h.token = (await createSession(getDb(), user.id)).token;
  return user;
};

describe("the new routes open only to a signed-in person who may use the app", () => {
  it("a signed-in person in good standing is let through (so the refusals below are the gates, not a broken setup)", async () => {
    await signIn();
    for (const [name, call] of Object.entries(hit)) expect((await call()).status, name).toBe(200);
    expect(((await (await account.GET()).json()) as { account: string }).account).toMatch(/^[0-9a-f]{24}$/);
  });

  it("signed out: 401 everywhere, and the account route says nobody", async () => {
    h.token = "";
    for (const [name, call] of Object.entries(hit)) expect((await call()).status, name).toBe(401);
    expect(await (await account.GET()).json()).toEqual({ account: null });
  });

  it("an unknown or expired session: 401, nobody", async () => {
    h.token = "not-a-session";
    for (const [name, call] of Object.entries(hit)) expect((await call()).status, name).toBe(401);
    expect(await (await account.GET()).json()).toEqual({ account: null });
  });

  it("on the waitlist while the switch is on: 401, nobody; once let in: through", async () => {
    const waiting = await signIn(async (id) => {
      await getDb().update(users).set({ access: "waiting" }).where(eq(users.id, id));
    });
    await getDb().update(appAccess).set({ waitlistOn: true });
    for (const [name, call] of Object.entries(hit)) expect((await call()).status, name).toBe(401);
    expect(await (await account.GET()).json()).toEqual({ account: null });
    await getDb().update(users).set({ access: "in" }).where(eq(users.id, waiting.id));
    expect((await widget.GET()).status).toBe(200);
  });

  it("age-locked (under 13): 401, nobody", async () => {
    await signIn(async (id) => {
      await getDb()
        .update(users)
        .set({ preferences: { ageBlockedAt: new Date().toISOString() } })
        .where(eq(users.id, id));
    });
    for (const [name, call] of Object.entries(hit)) expect((await call()).status, name).toBe(401);
    expect(await (await account.GET()).json()).toEqual({ account: null });
  });
});
