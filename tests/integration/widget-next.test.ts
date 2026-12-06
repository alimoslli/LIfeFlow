import { like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { localToInstant } from "@/lib/dates";
import type { SessionUser } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { rateLimitBuckets } from "@/server/db/schema";
import { createEvent } from "@/server/services/calendar";
import { createTask } from "@/server/services/tasks";
import { nextUpNote } from "@/server/services/next-up";
import { widgetNext, WIDGET_NONE } from "@/server/services/widget-next";
import { makeUser, TZ } from "../helpers";

const h = vi.hoisted(() => ({ user: null as SessionUser | null }));
vi.mock("@/server/auth/current-user", () => ({ getSessionUser: async () => h.user }));
const route = await import("@/app/api/widget/next/route");

afterAll(closeDb);
beforeEach(async () => {
  await getDb().delete(rateLimitBuckets).where(like(rateLimitBuckets.key, "widget-next:%"));
});

const asUser = (u: Awaited<ReturnType<typeof makeUser>>["user"] | null) => {
  h.user = u && { id: u.id, email: u.email, name: u.name, timezone: u.timezone, accountKind: "standard", preferences: {} };
};

describe("the widget's line", () => {
  it("is the same fact Today's note says, with the place left out", async () => {
    const u = await makeUser();
    await u.run((s) =>
      createEvent(s, TZ, { title: "Calculus I", date: "2026-11-16", startTime: "10:00", endTime: "10:50", kind: "class", location: "12 Maple Street, Apt 4" }),
    );
    const now = localToInstant("2026-11-16", "07:40", TZ);
    const note = await u.run((s) => nextUpNote(s, TZ, now));
    expect(note?.text).toContain("12 Maple");
    const w = await u.run((s) => widgetNext(s, TZ, now));
    expect(w.line).toBe("Next: Calculus I at 10:00 AM");
    expect(w.state).toBe("next");
    expect(w.validUntil).toBe(localToInstant("2026-11-16", "10:00", TZ).toISOString());
    expect(w.asOf).toBe(now.toISOString());
    expect(Object.keys(w).sort()).toEqual(["asOf", "line", "state", "validUntil"]);
  });

  it("says what is on now, until when", async () => {
    const u = await makeUser();
    await u.run((s) => createEvent(s, TZ, { title: "Studio", date: "2026-11-16", startTime: "10:00", endTime: "12:00", kind: "class" }));
    const w = await u.run((s) => widgetNext(s, TZ, localToInstant("2026-11-16", "10:30", TZ)));
    expect(w.state).toBe("now");
    expect(w.line).toBe("Now: Studio until 12:00 PM");
    expect(w.validUntil).toBe(localToInstant("2026-11-16", "12:00", TZ).toISOString());
  });

  it("says plainly when there is nothing", async () => {
    const u = await makeUser();
    const w = await u.run((s) => widgetNext(s, TZ, localToInstant("2026-11-16", "07:40", TZ)));
    expect(w).toMatchObject({ line: WIDGET_NONE, state: "none", validUntil: null });
  });

  it("never says a private title, with the Money lock off or on: an event and a to-do named 'Pay rent $1200'", async () => {
    const u = await makeUser();
    await u.run((s) => createEvent(s, TZ, { title: "Pay rent $1200", date: "2026-11-16", startTime: "10:00", endTime: "10:30", kind: "personal" }));
    await u.run((s) => createTask(s, TZ, { title: "Pay rent $1200", dueDate: "2026-11-16", dueTime: "20:00" }));
    await u.run((s) => createEvent(s, TZ, { title: "Doctor", date: "2026-11-16", startTime: "15:00", endTime: "15:30", kind: "personal" }));
    const now = localToInstant("2026-11-16", "07:40", TZ);
    for (const moneyLock of [false, true]) {
      const w = await u.run((s) => widgetNext(s, TZ, now, { moneyLock }));
      expect(w.line, String(moneyLock)).toBe("Next: Something at 10:00 AM · To-do due tonight 8:00 PM");
      expect(JSON.stringify(w)).not.toMatch(/rent|1200|\$|doctor/i);
    }
    // the to-do on its own is "To-do", not its words
    const t = await makeUser();
    await t.run((s) => createTask(s, TZ, { title: "Pay rent $1200", dueDate: "2026-11-16", dueTime: "20:00" }));
    const w = await t.run((s) => widgetNext(s, TZ, now, { moneyLock: false }));
    expect(w.line).toBe("To-do due tonight 8:00 PM");
    expect(w.line).not.toMatch(/rent|1200/i);
  });

  it("with the Money lock on, even a plain title is only its kind and time", async () => {
    const u = await makeUser();
    await u.run((s) => createEvent(s, TZ, { title: "Calculus I", date: "2026-11-16", startTime: "10:00", endTime: "10:50", kind: "class" }));
    const now = localToInstant("2026-11-16", "07:40", TZ);
    expect((await u.run((s) => widgetNext(s, TZ, now, { moneyLock: false }))).line).toBe("Next: Calculus I at 10:00 AM");
    expect((await u.run((s) => widgetNext(s, TZ, now, { moneyLock: true }))).line).toBe("Next: Class at 10:00 AM");
  });
});

describe("GET /api/widget/next", () => {
  it("needs a signed-in session", async () => {
    asUser(null);
    expect((await route.GET()).status).toBe(401);
  });

  it("answers the signed-in person, uncached, with only those four fields", async () => {
    const { user } = await makeUser();
    asUser(user);
    const res = await route.GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(Object.keys(await res.json()).sort()).toEqual(["asOf", "line", "state", "validUntil"]);
  });

  it("is limited to 120 calls an hour per person", async () => {
    const { user } = await makeUser();
    asUser(user);
    for (let i = 0; i < 120; i++) expect((await route.GET()).status).toBe(200);
    expect((await route.GET()).status).toBe(429);
  });
});
