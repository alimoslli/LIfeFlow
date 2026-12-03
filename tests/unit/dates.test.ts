import { describe, expect, it } from "vitest";
import { timeRangeIn } from "@/lib/dates";

describe("timeRangeIn", () => {
  it("shows AM and PM on both ends of a night shift, and once when they match", () => {
    expect(timeRangeIn(new Date("2026-11-26T04:00:00Z"), new Date("2026-11-26T12:30:00Z"), "America/Chicago")).toBe("10:00 PM to 6:30 AM");
    expect(timeRangeIn(new Date("2026-11-26T20:00:00Z"), new Date("2026-11-26T23:30:00Z"), "America/Chicago")).toBe("2:00 to 5:30 PM");
  });
});

describe("dayWords and the voice tools' day words", () => {
  it("says today, tomorrow and the weekday in plain words", async () => {
    const { dayWords } = await import("@/lib/dates");
    expect(dayWords("2026-12-03", "2026-12-03")).toBe("today");
    expect(dayWords("2026-12-04", "2026-12-03")).toBe("tomorrow (Friday)");
    expect(dayWords("2026-12-02", "2026-12-03")).toBe("yesterday (Wednesday)");
    expect(dayWords("2026-12-07", "2026-12-03")).toBe("in 4 days (Monday)");
    expect(dayWords("2026-11-30", "2026-12-03")).toBe("3 days ago (Monday)");
  });
  it("tool results carry them, from the person's own zone (a 9 PM Chicago exam is tonight or tomorrow by their clock)", async () => {
    const { presentAssignment } = await import("@/server/jarvis/tools/school");
    const { presentTask } = await import("@/server/jarvis/tools/tasks");
    const { presentAgendaItem } = await import("@/server/jarvis/tools/calendar");
    // 2026-12-04 03:00 UTC is Dec 3, 9 PM in Chicago (today); 2026-12-05 03:00 UTC is Dec 4, 9 PM (tomorrow)
    const ctx = { tz: "America/Chicago", today: "2026-12-03" } as never;
    const course = { id: "c", name: "Chemistry", code: "CHEM 101" };
    const mk = (dueAt: string) => ({
      id: "a",
      title: "Exam",
      kind: "exam",
      status: "open",
      dueAt: new Date(dueAt),
      dueAllDay: false,
      source: "manual",
      url: null,
      course,
    });
    expect(presentAssignment(mk("2026-12-04T03:00:00Z"), ctx).dueDay).toBe("today");
    expect(presentAssignment(mk("2026-12-05T03:00:00Z"), ctx).dueDay).toBe("tomorrow (Friday)");
    const t = presentTask({ id: "t", title: "x", status: "open", priority: "low", dueAt: new Date("2026-12-05T03:00:00Z"), dueAllDay: false }, ctx);
    expect(t.dueDay).toBe("tomorrow (Friday)");
    expect(presentTask({ id: "t", title: "x", status: "open", priority: "low", dueAt: null, dueAllDay: false }, ctx).dueDay).toBeUndefined();
    const item = {
      origin: "event",
      id: "e",
      title: "Class",
      kind: "class",
      startsAt: new Date("2026-12-04T15:00:00Z"),
      endsAt: null,
      allDay: false,
      subtitle: null,
      blocksTime: true,
    };
    expect(presentAgendaItem(item as never, ctx).day).toBe("tomorrow (Friday)");
  });
});
