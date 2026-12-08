import { like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { localToInstant } from "@/lib/dates";
import type { SessionUser } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { rateLimitBuckets } from "@/server/db/schema";
import { createEvent } from "@/server/services/calendar";
import { createTask } from "@/server/services/tasks";
import { createAssignment, createCourse } from "@/server/services/school";
import { createEmployer, createShift } from "@/server/services/work";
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
  it("a class says its course's name, with the place left out", async () => {
    const u = await makeUser();
    const course = await u.run((s) => createCourse(s, { name: "CS 1301 Data Structures", code: "CS 1301" }));
    await u.run((s) =>
      createEvent(s, TZ, {
        title: "Pay rent $1200",
        date: "2026-11-16",
        startTime: "10:00",
        endTime: "10:50",
        kind: "class",
        courseId: course.id,
        location: "12 Maple Street, Apt 4",
      }),
    );
    const now = localToInstant("2026-11-16", "07:40", TZ);
    expect((await u.run((s) => nextUpNote(s, TZ, now)))?.text).toContain("12 Maple");
    const w = await u.run((s) => widgetNext(s, TZ, now));
    expect(w.line).toBe("Next: Data Structures at 10:00 AM");
    expect(w.state).toBe("next");
    expect(w.validUntil).toBe(localToInstant("2026-11-16", "10:00", TZ).toISOString());
    expect(w.asOf).toBe(now.toISOString());
    expect(Object.keys(w).sort()).toEqual(["asOf", "line", "state", "validUntil"]);
  });

  it("a shift says its job's name; a job with a private name goes generic", async () => {
    const u = await makeUser();
    const job = await u.run((s) => createEmployer(s, { name: "Target", hourlyRateCents: 1600 }));
    await u.run((s) => createShift(s, TZ, { employerId: job.id, date: "2026-11-16", startTime: "16:00", endTime: "20:00" }));
    const now = localToInstant("2026-11-16", "12:00", TZ);
    expect((await u.run((s) => widgetNext(s, TZ, now))).line).toBe("Next: Target shift at 4:00 PM");
    const v = await makeUser();
    const clinic = await v.run((s) => createEmployer(s, { name: "Planned Parenthood", hourlyRateCents: 1600 }));
    await v.run((s) => createShift(s, TZ, { employerId: clinic.id, date: "2026-11-16", startTime: "16:00", endTime: "20:00" }));
    const line = (await v.run((s) => widgetNext(s, TZ, now))).line;
    expect(line).toBe("Next: Work shift at 4:00 PM");
  });

  it("an assignment says its course's name and that it is due, never its own title", async () => {
    const u = await makeUser();
    const course = await u.run((s) => createCourse(s, { name: "Calculus", code: "MATH 151" }));
    await u.run((s) => createAssignment(s, TZ, { courseId: course.id, title: "Doctor note and rent", dueDate: "2026-11-16", dueTime: "23:59" }));
    const w = await u.run((s) => widgetNext(s, TZ, localToInstant("2026-11-16", "07:40", TZ)));
    expect(w.line).toMatch(/^Calculus Assignment due tonight 11:59 PM$/);
    expect(w.line).not.toMatch(/doctor|rent/i);
  });

  it("every probe title, as an event and as a to-do, comes out generic", async () => {
    const probes = [
      "Copay",
      "Send 500 to Sam",
      "١٢٠٠",
      "Landlord",
      "Birth control",
      "STD test",
      "Rx",
      "Refill",
      "AA meeting",
      "Urgent care",
      "Court date",
      "Lawyer",
      "Pay rent $1200",
      "Doctor",
      "Calculus",
    ];
    const now = localToInstant("2026-11-16", "07:40", TZ);
    for (const title of probes) {
      const u = await makeUser();
      await u.run((s) => createEvent(s, TZ, { title, date: "2026-11-16", startTime: "14:00", endTime: "15:00", kind: "personal" }));
      await u.run((s) => createTask(s, TZ, { title, dueDate: "2026-11-16", dueTime: "20:00" }));
      for (const moneyLock of [false, true]) {
        const w = await u.run((s) => widgetNext(s, TZ, now, { moneyLock }));
        expect(w.line, `${title} ${moneyLock}`).toBe("Next: Something at 2:00 PM · To-do due tonight 8:00 PM");
      }
    }
  });

  it("with the Money lock on, even a course's name is only its kind and time", async () => {
    const u = await makeUser();
    const course = await u.run((s) => createCourse(s, { name: "Calculus I", code: "MATH 151" }));
    await u.run((s) => createEvent(s, TZ, { title: "x", date: "2026-11-16", startTime: "10:00", endTime: "10:50", kind: "class", courseId: course.id }));
    const now = localToInstant("2026-11-16", "07:40", TZ);
    expect((await u.run((s) => widgetNext(s, TZ, now, { moneyLock: false }))).line).toBe("Next: Calculus I at 10:00 AM");
    expect((await u.run((s) => widgetNext(s, TZ, now, { moneyLock: true }))).line).toBe("Next: Class at 10:00 AM");
  });

  it("says what is on now, until when", async () => {
    const u = await makeUser();
    const course = await u.run((s) => createCourse(s, { name: "Studio", code: "ART 1" }));
    await u.run((s) => createEvent(s, TZ, { title: "x", date: "2026-11-16", startTime: "10:00", endTime: "12:00", kind: "class", courseId: course.id }));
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
