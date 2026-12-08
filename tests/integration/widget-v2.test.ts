import { createHash } from "node:crypto";
import { and, eq, isNull, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Secret, TOTP } from "otpauth";
import { randomBytes } from "node:crypto";
import { adminFor } from "@/server/auth/admin";
import { resetPassword } from "@/server/auth/password-reset";
import { beginTotpSetup, beginTwoFactorRestart, confirmTotpSetup, finishTwoFactorRestart } from "@/server/auth/two-factor";
import { saveBirthday } from "@/server/services/onboarding";
import type { SessionUser } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { liveActivityTokens, passwordResets, rateLimitBuckets, sessions, skyRewards, tasks, users, widgetKeys } from "@/server/db/schema";
import { changePassword, signOutOtherSessions } from "@/server/services/accounts";
import { setSuspended, signOutEverywhere } from "@/server/services/admin";
import { createEvent } from "@/server/services/calendar";
import { saveLiveToken } from "@/server/services/live-tokens";
import { removeAllNativeDevices } from "@/server/services/native-push";
import { createAssignment, createCourse } from "@/server/services/school";
import { createTask } from "@/server/services/tasks";
import { createWidgetKey, MAX_WIDGET_DEVICES, resolveWidgetKey, UNUSED_KEY_DAYS } from "@/server/services/widget-keys";
import { widgetDay } from "@/server/services/widget-day";
import { createEmployer, createShift } from "@/server/services/work";
import { withUser, type UserScope } from "@/server/db/with-user";
import { makeUser, TZ } from "../helpers";

const h = vi.hoisted(() => ({ user: null as SessionUser | null }));
vi.mock("@/server/auth/current-user", () => ({
  getSessionUser: async () => h.user,
  ipFromHeaders: (hd: Headers) => hd.get("x-real-ip") ?? "203.0.113.7",
}));
const keyRoute = await import("@/app/api/native/widget-key/route");
const dayRoute = await import("@/app/api/widget/day/route");
const tickRoute = await import("@/app/api/widget/tick/route");
const liveRoute = await import("@/app/api/native/live-token/route");

afterAll(closeDb);
const NOW = Date.now();
const code = (secret: string, at: number) =>
  new TOTP({ algorithm: "SHA1", digits: 6, period: 30, secret: Secret.fromBase32(secret) }).generate({ timestamp: at });
beforeEach(async () => {
  await getDb().delete(rateLimitBuckets).where(like(rateLimitBuckets.key, "widget%"));
  await getDb().delete(rateLimitBuckets).where(like(rateLimitBuckets.key, "live-token%"));
  h.user = null;
});

type Made = Awaited<ReturnType<typeof makeUser>>;
const asUser = (u: Made["user"] | null) => {
  h.user = u && { id: u.id, email: u.email, name: u.name, timezone: u.timezone, accountKind: "standard", preferences: {} };
};
const req = (method: string, path: string, init: { key?: string; body?: unknown; ip?: string } = {}) =>
  new Request(`http://localhost${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      "x-real-ip": init.ip ?? "203.0.113.7",
      ...(init.key ? { authorization: `Bearer ${init.key}` } : {}),
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
const makeKey = async (m: Made, device = "phone-1") => {
  asUser(m.user);
  const res = await keyRoute.POST(req("POST", "/api/native/widget-key", { body: { device } }));
  expect(res.status).toBe(200);
  asUser(null);
  return ((await res.json()) as { key: string }).key;
};
const getDay = (key?: string, ip?: string) => dayRoute.GET(req("GET", "/api/widget/day", { key, ip }));
const tick = (key: string | undefined, id: string, done: boolean) => tickRoute.POST(req("POST", "/api/widget/tick", { key, body: { id, done } }));
const liveKeys = async (userId: string) =>
  withUser(userId, (s) =>
    s.tx
      .select({ id: widgetKeys.id })
      .from(widgetKeys)
      .where(and(eq(widgetKeys.userId, userId), isNull(widgetKeys.revokedAt))),
  );
const rowsOf = <T>(userId: string, q: (s: UserScope) => Promise<T>) => withUser(userId, q);

describe("the widget's key", () => {
  it("is made by the signed-in app only, once, in the body; only its hash is kept", async () => {
    const m = await makeUser();
    expect((await keyRoute.POST(req("POST", "/api/native/widget-key", { body: { device: "phone-1" } }))).status).toBe(401); // no session
    asUser(m.user);
    expect((await keyRoute.POST(req("POST", "/api/native/widget-key", { body: { device: "" } }))).status).toBe(400);
    expect((await keyRoute.POST(req("POST", "/api/native/widget-key", { body: { device: "x".repeat(65) } }))).status).toBe(400);
    const res = await keyRoute.POST(req("POST", "/api/native/widget-key", { body: { device: "phone-1" } }));
    expect(res.headers.get("cache-control")).toBe("no-store");
    const { key } = (await res.json()) as { key: string };
    expect(key).toMatch(/^lfw_[A-Za-z0-9_-]{43}$/);
    const [row] = await rowsOf(m.user.id, (s) => s.tx.select().from(widgetKeys));
    expect(row.keyHash).toBe(createHash("sha256").update(key).digest("hex"));
    expect(JSON.stringify(row)).not.toContain(key);
  });

  it("a widget key can never make a key, and a new key replaces this phone's old one", async () => {
    const m = await makeUser();
    const k1 = await makeKey(m, "phone-1");
    asUser(m.user);
    expect((await keyRoute.POST(req("POST", "/api/native/widget-key", { key: k1, body: { device: "phone-1" } }))).status).toBe(401);
    const k2 = await makeKey(m, "phone-1");
    expect((await getDay(k1)).status).toBe(401);
    expect((await getDay(k2)).status).toBe(200);
    expect(await liveKeys(m.user.id)).toHaveLength(1);
    await makeKey(m, "phone-2");
    expect(await liveKeys(m.user.id)).toHaveLength(2);
  });

  it("keeps at most ten phones", async () => {
    const m = await makeUser();
    for (let i = 0; i < MAX_WIDGET_DEVICES + 2; i++) await m.run((s) => createWidgetKey(s, `phone-${i}`));
    expect(await liveKeys(m.user.id)).toHaveLength(MAX_WIDGET_DEVICES);
  });

  it("is limited to 10 a hour per person", async () => {
    const m = await makeUser();
    asUser(m.user);
    let last = 200;
    for (let i = 0; i < 11; i++) last = (await keyRoute.POST(req("POST", "/api/native/widget-key", { body: { device: `p${i}` } }))).status;
    expect(last).toBe(429);
  });

  it("removes itself by Bearer with no session, and says the same either way", async () => {
    const m = await makeUser();
    const key = await makeKey(m);
    const other = "lfw_" + "A".repeat(43);
    expect((await keyRoute.DELETE(req("DELETE", "/api/native/widget-key", { key: other }))).status).toBe(200);
    expect(await liveKeys(m.user.id)).toHaveLength(1);
    expect((await keyRoute.DELETE(req("DELETE", "/api/native/widget-key", { key }))).status).toBe(200);
    expect(await liveKeys(m.user.id)).toHaveLength(0);
    expect((await getDay(key)).status).toBe(401);
    expect((await keyRoute.DELETE(req("DELETE", "/api/native/widget-key", { key: "nonsense" }))).status).toBe(401);
  });

  it("hides every row from another person (row-level security) and from a lookup without the hash", async () => {
    const a = await makeUser();
    const b = await makeUser();
    await makeKey(a);
    expect(await b.run((s) => s.tx.select().from(widgetKeys))).toHaveLength(0);
    expect(await a.run((s) => s.tx.select().from(widgetKeys))).toHaveLength(1);
    expect(await getDb().select().from(widgetKeys)).toHaveLength(0); // no user, no hash: nothing
  });

  it("is refused for a bad shape without counting, and a real-shaped unknown key counts against the network", async () => {
    expect((await getDay("lfw_short")).status).toBe(401);
    expect((await getDay("lfh_" + "A".repeat(32))).status).toBe(401); // a health key is not a widget key
    expect(await getDb().select().from(rateLimitBuckets).where(like(rateLimitBuckets.key, "widget-ip:%"))).toHaveLength(0);
    expect((await getDay("lfw_" + "B".repeat(43), "198.51.100.9")).status).toBe(401);
    expect(await getDb().select().from(rateLimitBuckets).where(like(rateLimitBuckets.key, "widget-ip:198.51.100.9"))).toHaveLength(1);
  });

  it("does not count as opening the app (no session is touched)", async () => {
    const m = await makeUser();
    const key = await makeKey(m);
    const before = await getDb().select().from(sessions).where(eq(sessions.userId, m.user.id));
    expect((await getDay(key)).status).toBe(200);
    expect(await getDb().select().from(sessions).where(eq(sessions.userId, m.user.id))).toEqual(before);
  });
});

describe("a key is revoked on every path that ends what the phone may do", () => {
  const live = async (m: Made) => (await liveKeys(m.user.id)).length;

  const withKey = async () => {
    const m = await makeUser();
    await makeKey(m);
    await m.run((s) => saveLiveToken(s, { device: "phone-1", pushToStartToken: "ab".repeat(20) }));
    expect(await live(m)).toBe(1);
    return m;
  };
  const noTokens = async (m: Made) => expect(await rowsOf(m.user.id, (s) => s.tx.select().from(liveActivityTokens))).toHaveLength(0);

  it("sign-out everywhere (admin), suspension, a password reset and what removeAllNativeDevices covers", async () => {
    const owner = await makeUser("Owner");
    process.env.ADMIN_EMAILS = [process.env.ADMIN_EMAILS, owner.user.email].filter(Boolean).join(",");
    await getDb().update(users).set({ totpEnabledAt: new Date() }).where(eq(users.id, owner.user.id));
    const admin = (await adminFor(getDb(), owner.user.id))!;
    const a = await withKey();
    await signOutEverywhere(getDb(), admin, a.user.id);
    expect(await live(a)).toBe(0);
    await noTokens(a);
    const b = await withKey();
    await setSuspended(getDb(), admin, b.user.id, true);
    expect(await live(b)).toBe(0);
    const c = await withKey();
    const token = randomBytes(32).toString("base64url");
    await getDb()
      .insert(passwordResets)
      .values({ id: createHash("sha256").update(token).digest("hex"), userId: c.user.id, expiresAt: new Date(Date.now() + 60_000) });
    await resetPassword(getDb(), token, "a fresh long passphrase after reset 41");
    expect(await live(c)).toBe(0);
    const d = await withKey();
    await removeAllNativeDevices(getDb(), d.user.id);
    expect(await live(d)).toBe(0);
  });

  it("signing out of the other sessions (the service the Settings action calls), live tokens included", async () => {
    const m = await withKey();
    await signOutOtherSessions(getDb(), m.user.id, "keep-this-session");
    expect(await live(m)).toBe(0);
    await noTokens(m);
  });

  it("a key nobody has used for 30 days is refused and ended, one used since is not", async () => {
    const m = await makeUser();
    const old = await makeKey(m, "phone-old");
    const fresh = await makeKey(m, "phone-fresh");
    const ago = new Date(Date.now() - (UNUSED_KEY_DAYS + 1) * 86_400_000);
    await m.run((s) => s.tx.update(widgetKeys).set({ createdAt: ago, lastUsedAt: null }).where(eq(widgetKeys.device, "phone-old")));
    await m.run((s) => s.tx.update(widgetKeys).set({ createdAt: ago, lastUsedAt: new Date() }).where(eq(widgetKeys.device, "phone-fresh")));
    expect((await getDay(old)).status).toBe(401);
    expect((await getDay(fresh)).status).toBe(200);
    const rows = await m.run((s) => s.tx.select().from(widgetKeys));
    expect(rows.find((r) => r.device === "phone-old")?.revokedAt).not.toBeNull();
    expect(rows.find((r) => r.device === "phone-fresh")?.revokedAt).toBeNull();
  });

  it("a password change", async () => {
    const m = await withKey();
    await changePassword(getDb(), m.user.id, "correct horse battery", "a much longer new passphrase 7731");
    expect(await live(m)).toBe(0);
  });

  it("starting two-step over", async () => {
    const m = await makeUser("TwoStep");
    const { secret } = await beginTotpSetup(getDb(), m.user.id);
    await confirmTotpSetup(getDb(), m.user.id, code(secret, NOW), NOW);
    await makeKey(m);
    const r = await beginTwoFactorRestart(getDb(), m.user.id, "correct horse battery", NOW);
    await finishTwoFactorRestart(getDb(), m.user.id, r.token, r.code, null, NOW + 60_000);
    expect(await live(m)).toBe(0);
  });

  it("the under-13 lock leaves no key or token behind", async () => {
    const m = await withKey();
    expect(await m.run((s) => saveBirthday(s, "UTC", `${new Date().getFullYear() - 9}-03-03`, { confirmed: true }))).toEqual({ blocked: true });
    expect(await live(m)).toBe(0);
    expect(await rowsOf(m.user.id, (s) => s.tx.select().from(widgetKeys))).toHaveLength(0); // swept, not only revoked
    await noTokens(m);
  });

  it("deleting the account (the rows go with it)", async () => {
    const m = await makeUser();
    const key = await makeKey(m);
    await getDb().delete(users).where(eq(users.id, m.user.id));
    expect(await rowsOf(m.user.id, (s) => s.tx.select().from(widgetKeys))).toHaveLength(0);
    expect((await getDay(key)).status).toBe(401);
  });

  it("a suspended or age-locked account's key is refused even if it was not revoked", async () => {
    const m = await makeUser();
    const key = await makeKey(m);
    await getDb().update(users).set({ suspendedAt: new Date() }).where(eq(users.id, m.user.id));
    expect(await resolveWidgetKey(getDb(), key)).toBeNull();
    expect((await getDay(key)).status).toBe(401);
    await getDb().update(users).set({ suspendedAt: null }).where(eq(users.id, m.user.id));
    expect((await getDay(key)).status).toBe(200);
    await getDb()
      .update(users)
      .set({ preferences: { ...m.user.preferences, ageBlockedAt: new Date().toISOString() } })
      .where(eq(users.id, m.user.id));
    expect((await getDay(key)).status).toBe(401);
  });
});

describe("the key is not a sign-in", () => {
  it("every other route that asks who is calling refuses it, and the session layer does not know it", async () => {
    const m = await makeUser();
    const key = await makeKey(m); // h.user is null from here on: nobody has a session
    const next = await import("@/app/api/widget/next/route");
    const healthKey = await import("@/app/api/apple-health/app-key/route");
    const pushNative = await import("@/app/api/push/native/route");
    const ingest = await import("@/app/api/apple-health/ingest/route");
    const attempts: Response[] = [
      await next.GET(),
      await healthKey.POST(req("POST", "/api/apple-health/app-key", { key })),
      await healthKey.DELETE(req("DELETE", "/api/apple-health/app-key", { key })),
      await pushNative.POST(req("POST", "/api/push/native", { key, body: { token: "ab".repeat(32), platform: "ios", environment: "sandbox" } })),
      await keyRoute.POST(req("POST", "/api/native/widget-key", { key, body: { device: "x" } })),
      await liveRoute.POST(req("POST", "/api/native/live-token", { key, body: { device: "x", pushToStartToken: "ab".repeat(20) } })),
      await ingest.POST(req("POST", "/api/apple-health/ingest", { key, body: { metrics: { steps: 1 } } })),
    ];
    for (const r of attempts) expect(r.status).toBe(401);
    const { validateSession } = await import("@/server/auth/sessions");
    expect(await validateSession(getDb(), key)).toBeNull();
    // and it still works where it should
    expect((await getDay(key)).status).toBe(200);
  });
});

describe("GET /api/widget/day", () => {
  it("gives the contract's shape to a key and the same body to a session; 401 without either", async () => {
    const m = await makeUser("Sam");
    const key = await makeKey(m);
    expect((await getDay()).status).toBe(401);
    const byKey = (await (await getDay(key)).json()) as Record<string, unknown>;
    asUser(m.user);
    const bySession = (await (await getDay()).json()) as Record<string, unknown>;
    expect(Object.keys(byKey).sort()).toEqual(
      ["v", "asOf", "tz", "skyling", "moneyLock", "items", "next", "now", "todos", "starWaiting", "clash", "tomorrowFirst", "then"].sort(),
    );
    expect({ ...byKey, asOf: 0 }).toEqual({ ...bySession, asOf: 0 });
    expect(byKey.v).toBe(1);
    expect(byKey.tz).toBe(TZ);
    expect((byKey.skyling as { key: string }).key).toMatch(/^(ray|dawn|goldie|star|moon)$/);
  });

  it("is limited per key", async () => {
    const m = await makeUser();
    const key = await makeKey(m);
    let last = 200;
    for (let i = 0; i < 121; i++) last = (await getDay(key)).status;
    expect(last).toBe(429);
  });

  it("is refused for someone on the waitlist", async () => {
    const m = await makeUser();
    const key = await makeKey(m);
    const { accessSettings } = await import("@/server/services/waitlist");
    void accessSettings;
    await getDb().update(users).set({ access: "waiting" }).where(eq(users.id, m.user.id));
    const { sql } = await import("drizzle-orm");
    await getDb().execute(sql`insert into app_access (id, waitlist_on) values ('app', true) on conflict (id) do update set waitlist_on = true`);
    try {
      expect((await getDay(key)).status).toBe(401);
    } finally {
      await getDb().execute(sql`update app_access set waitlist_on = false`);
    }
  });
});

describe("the day payload", () => {
  const NOW = new Date("2026-12-07T15:00:00Z"); // 10:00 in New York
  const mk = async (prefs: Record<string, unknown> = {}) => {
    const m = await makeUser("Sam");
    const course = await m.run((s) => createCourse(s, { name: "MATH-2413-001 Calculus I (Fall 2026)" }));
    const health = await m.run((s) => createCourse(s, { name: "Health Clinic Practice" }));
    await m.run((s) =>
      createEvent(s, TZ, {
        title: "Pay rent $1200 lecture",
        date: "2026-12-07",
        startTime: "11:00",
        endTime: "12:00",
        kind: "class",
        courseId: course.id,
        location: "Secret Hall 12, 1 Main Street",
      }),
    );
    await m.run((s) =>
      createEvent(s, TZ, {
        title: "Insulin check",
        date: "2026-12-07",
        startTime: "13:00",
        endTime: "14:00",
        kind: "class",
        courseId: health.id,
        location: "Clinic Room 4",
      }),
    );
    await m.run((s) =>
      createEvent(s, TZ, {
        title: "Study group at Bob's house",
        date: "2026-12-07",
        startTime: "11:30",
        endTime: "12:30",
        kind: "personal",
        location: "Bob's house",
      }),
    );
    await m.run((s) => createAssignment(s, TZ, { courseId: course.id, title: "Lab report on blood tests", dueDate: "2026-12-07", dueTime: "23:59" }));
    await m.run((s) => createTask(s, TZ, { title: "Pick up my meds at CVS", dueDate: "2026-12-08" }));
    await m.run((s) => createTask(s, TZ, { title: "Email Prof. Lee", dueDate: "2026-12-09" }));
    await m.run((s) => createEvent(s, TZ, { title: "Study group", date: "2026-12-07", startTime: "15:00", endTime: "16:00", kind: "personal" }));
    await m.run((s) => createEvent(s, TZ, { title: "Chem lab", date: "2026-12-08", startTime: "09:00", endTime: "10:00", kind: "class", courseId: course.id }));
    const user = { timezone: TZ, preferences: { ...m.user.preferences, ...prefs } };
    return { m, day: await m.run((s) => widgetDay(s, user, NOW)), user };
  };

  it("lists today's items in time order with cleaned course names, the next one, to-dos and a clash", async () => {
    const { day } = await mk();
    const titles = day.items.map((i) => i.title);
    expect(titles[0]).toBe("Calculus I");
    expect(day.items[0].kind).toBe("class");
    expect(day.next).toBe(0);
    expect(day.now).toBeNull();
    expect(day.items.some((i) => i.kind === "assignment" && i.tickable)).toBe(true);
    expect(day.tomorrowFirst?.title).toBe("Calculus I");
    expect(day.then).toMatch(/^Then: /);
    expect(day.todos.length).toBeGreaterThan(0);
    expect(day.todos.every((t) => t.id.match(/^(task|assignment):[0-9a-f-]{36}$/) && !t.done)).toBe(true);
    expect(day.clash?.headline).toMatch(/^Calculus I overlaps /);
    expect(day.clash?.detail).toMatch(/ and /);
    expect(day.clash?.fixUrl).toMatch(/^\/today\?stop=/);
    expect(day.items.length).toBeLessThanOrEqual(16);
  });

  it("names every stop and the clash's fix by an id the app will open (letters, digits, colon, underscore, dash; 1 to 120)", async () => {
    const { day } = await mk();
    const SAFE = /^[A-Za-z0-9:_-]{1,120}$/;
    expect(day.items.length).toBeGreaterThan(3);
    for (const i of day.items) expect(i.id, i.id).toMatch(SAFE);
    expect(day.clash).not.toBeNull();
    const stop = new URL(day.clash!.fixUrl, "https://x.test").searchParams.get("stop")!;
    expect(stop).toMatch(SAFE);
    expect(day.items.map((i) => i.id)).toContain(stop); // the clash points at one of the day's own stops
    for (const t of day.todos) expect(t.id).toMatch(/^(task|assignment):[0-9a-f-]{36}$/);
  });

  it("never says a health title, a money title, a to-do's own words or a place", async () => {
    const { day } = await mk();
    const text = JSON.stringify(day);
    for (const bad of [
      "Health",
      "Clinic",
      "Insulin",
      "rent",
      "1200",
      "meds",
      "CVS",
      "blood",
      "Secret Hall",
      "Main Street",
      "Bob",
      "house",
      "Room 4",
      "Fall 2026",
      "MATH-2413",
    ])
      expect(text).not.toContain(bad);
    expect(day.todos.map((t) => t.title)).toContain("To-do"); // the medicine one is only its kind
    // a plain to-do and a plain event: their own words are in `homeTitle` only; `title` (the Lock Screen, the Live Activity) is their kind
    expect(day.todos.map((t) => t.homeTitle)).toContain("Email Prof. Lee");
    expect(day.items.map((i) => i.homeTitle)).toContain("Study group");
    expect(day.todos.map((t) => t.title)).not.toContain("Email Prof. Lee");
    expect(day.items.map((i) => i.title)).not.toContain("Study group");
    // the Lock Screen and Live Activity text carries no own words at all: `then`, the clash and tomorrow's first are the kind
    const lock = JSON.stringify({
      titles: [...day.items.map((i) => i.title), ...day.todos.map((t) => t.title)],
      then: day.then,
      clash: day.clash,
      tomorrowFirst: day.tomorrowFirst,
    });
    for (const own of ["Email Prof", "Study group", "Pick up my meds"]) expect(lock).not.toContain(own);
    expect(day.items.map((i) => i.title)).toContain("Class"); // the health course is only its kind
  });

  it("is generic under the Money lock (every title), and says so", async () => {
    const { day } = await mk({ moneyLock: { enabled: true, idleMinutes: 5 } });
    expect(day.moneyLock).toBe(true);
    const text = JSON.stringify(day);
    expect(text).not.toContain("Calculus");
    expect(text).not.toContain("Physics");
    expect(text).not.toContain("Email Prof");
    expect(text).not.toContain("Study group");
    expect(text).not.toContain("homeTitle"); // under the lock there are no own words anywhere
    for (const i of day.items) expect(["Class", "Something", "Assignment", "To-do", "Work shift"]).toContain(i.title);
    for (const t of day.todos) expect(["To-do", "Assignment"]).toContain(t.title);
    expect(day.clash?.headline ?? "").not.toContain("Calculus");
  });

  it("keeps the reviewer's list of private titles out of every title, and out of homeTitle too", async () => {
    const m = await makeUser("Sam");
    const bad = [
      "Ultrasound",
      "OB-GYN",
      "HIV test",
      "Plan B",
      "Zoloft",
      "Pick up Adderall",
      "Eating disorder group",
      "NA meeting",
      "Call parole officer",
      "Bail hearing",
      "Immigration hearing",
      "Grindr",
      "Meet Sam 5th & Main",
    ];
    for (const title of bad) {
      await m.run((s) => createTask(s, TZ, { title, dueDate: "2026-12-07" }));
      await m.run((s) => createEvent(s, TZ, { title, date: "2026-12-07", startTime: "13:00", endTime: "13:30", kind: "personal" }));
    }
    const day = await m.run((s) => widgetDay(s, { timezone: TZ, preferences: m.user.preferences }, NOW));
    const everything = JSON.stringify(day);
    for (const title of bad) expect(everything, title).not.toContain(title);
  });

  it("says a shift by its job's name and never its place", async () => {
    const m = await makeUser();
    const job = await m.run((s) => createEmployer(s, { name: "Target" }));
    await m.run((s) => createShift(s, TZ, { employerId: job.id, date: "2026-12-07", startTime: "17:00", endTime: "21:00" }));
    const day = await m.run((s) => widgetDay(s, { timezone: TZ, preferences: m.user.preferences }, NOW));
    expect(day.items[0]).toMatchObject({ kind: "shift", title: "Target shift", icon: "briefcase" });
  });

  it("is a pure read: no stars claimed, nothing saved", async () => {
    const { m } = await mk();
    const before = await rowsOf(m.user.id, (s) => s.tx.select().from(skyRewards));
    await m.run((s) => widgetDay(s, { timezone: TZ, preferences: m.user.preferences }, NOW));
    expect(await rowsOf(m.user.id, (s) => s.tx.select().from(skyRewards))).toEqual(before);
  });
});

describe("POST /api/widget/tick", () => {
  it("ticks a to-do through the same service (a star), is idempotent, and unticking takes it back", async () => {
    const m = await makeUser();
    const t = await m.run((s) => createTask(s, TZ, { title: "Email Prof. Lee" }));
    const key = await makeKey(m);
    const id = `task:${t.id}`;
    const r1 = (await (await tick(key, id, true)).json()) as { ok: boolean; done: boolean; star: boolean };
    expect(r1).toEqual({ ok: true, done: true, star: true });
    expect(await (await tick(key, id, true)).json()).toEqual({ ok: true, done: true, star: true });
    expect(await rowsOf(m.user.id, (s) => s.tx.select().from(skyRewards).where(eq(skyRewards.key, id)))).toHaveLength(1);
    expect((await rowsOf(m.user.id, (s) => s.tx.select().from(tasks).where(eq(tasks.id, t.id))))[0].status).toBe("done");
    expect(await (await tick(key, t.id, false)).json()).toEqual({ ok: true, done: false, star: false }); // a bare id works too
    expect(await rowsOf(m.user.id, (s) => s.tx.select().from(skyRewards).where(eq(skyRewards.key, id)))).toHaveLength(0);
  });

  it("ticks an assignment", async () => {
    const m = await makeUser();
    const c = await m.run((s) => createCourse(s, { name: "Calculus I" }));
    const a = await m.run((s) => createAssignment(s, TZ, { courseId: c.id, title: "Lab", dueDate: "2026-12-20" }));
    const key = await makeKey(m);
    const id = (a as { assignment?: { id: string }; id?: string }).id ?? (a as { assignment: { id: string } }).assignment.id;
    expect(await (await tick(key, `assignment:${id}`, true)).json()).toEqual({ ok: true, done: true, star: true });
  });

  it("finds only the caller's own to-dos: someone else's, a made-up id and junk are the same plain 404", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const theirs = await b.run((s) => createTask(s, TZ, { title: "Theirs" }));
    const key = await makeKey(a);
    for (const id of [`task:${theirs.id}`, theirs.id, "task:00000000-0000-4000-8000-000000000000"]) {
      const res = await tick(key, id, true);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Not found" });
    }
    expect((await tick(key, "not an id", true)).status).toBe(404);
    expect((await rowsOf(b.user.id, (s) => s.tx.select().from(tasks).where(eq(tasks.id, theirs.id))))[0].status).not.toBe("done");
  });

  it("refuses a bad body, no key, a revoked key; and limits a key to 60 an hour", async () => {
    const m = await makeUser();
    const t = await m.run((s) => createTask(s, TZ, { title: "x" }));
    const key = await makeKey(m);
    expect((await tick(undefined, `task:${t.id}`, true)).status).toBe(401);
    expect((await tickRoute.POST(req("POST", "/api/widget/tick", { key, body: { id: "a", done: "yes" } }))).status).toBe(400);
    expect((await tickRoute.POST(req("POST", "/api/widget/tick", { key, body: { id: "a", done: true, extra: 1 } }))).status).toBe(400);
    let last = 200;
    for (let i = 0; i < 61; i++) last = (await tick(key, `task:${t.id}`, i % 2 === 0)).status;
    expect(last).toBe(429);
    await removeAllNativeDevices(getDb(), m.user.id);
    expect((await tick(key, `task:${t.id}`, true)).status).toBe(401);
  });
});

describe("POST /api/native/live-token", () => {
  it("signing out on a phone removes that phone's key and its Live Activity tokens only", async () => {
    const m = await makeUser();
    await makeKey(m, "phone-1");
    await makeKey(m, "phone-2");
    await m.run(async (s) => {
      await saveLiveToken(s, { device: "phone-1", pushToStartToken: "ab".repeat(20) });
      await saveLiveToken(s, { device: "phone-2", pushToStartToken: "cd".repeat(20) });
    });
    asUser(m.user);
    expect((await keyRoute.DELETE(req("DELETE", "/api/native/widget-key", { body: { device: "phone-1" } }))).status).toBe(200);
    const tokens = await m.run((s) => s.tx.select().from(liveActivityTokens));
    expect(tokens.map((t) => t.device)).toEqual(["phone-2"]);
    expect((await liveKeys(m.user.id)).length).toBe(1);
  });

  it("is for the signed-in app only (a widget key is refused), stores sealed tokens and replaces one per phone and activity", async () => {
    const m = await makeUser();
    const key = await makeKey(m);
    const post = (body: unknown, k?: string) => liveRoute.POST(req("POST", "/api/native/live-token", { key: k, body }));
    expect((await post({ device: "phone-1", pushToStartToken: "ab".repeat(20) })).status).toBe(401);
    asUser(m.user);
    expect((await post({ device: "phone-1", pushToStartToken: "ab".repeat(20) }, key)).status).toBe(401);
    expect((await post({ device: "phone-1", pushToStartToken: "zz" })).status).toBe(400);
    expect((await post({ device: "phone-1" })).status).toBe(400);
    expect((await post({ device: "phone-1", pushToStartToken: "ab".repeat(20) })).status).toBe(200);
    expect((await post({ device: "phone-1", pushToStartToken: "cd".repeat(20) })).status).toBe(200);
    expect((await post({ device: "phone-1", activityId: "A-1", updateToken: "ef".repeat(20) })).status).toBe(200);
    const rows = await m.run((s) => s.tx.select().from(liveActivityTokens));
    expect(rows).toHaveLength(2);
    const { sql } = await import("drizzle-orm");
    const raw = await m.run((s) => s.tx.execute<{ token: string }>(sql`select token from live_activity_tokens where kind = 'start'`));
    expect(JSON.stringify(raw.rows)).not.toContain("cdcd");
    expect((await liveRoute.DELETE(req("DELETE", "/api/native/live-token", { body: { device: "phone-1", activityId: "A-1" } }))).status).toBe(200);
    expect(await m.run((s) => s.tx.select().from(liveActivityTokens))).toHaveLength(1);
  });
});
