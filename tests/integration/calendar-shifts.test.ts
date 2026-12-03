import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb } from "@/server/db/client";
import { calendarEvents, workShifts } from "@/server/db/schema";
import { disconnectGoogle, saveGoogleConnection, syncGoogleCalendar } from "@/server/integrations/google";
import { shiftJobFor } from "@/server/services/calendar-shifts";
import { getAgenda } from "@/server/services/calendar";
import { moveToTrash, restoreFromTrash } from "@/server/services/trash";
import { archiveEmployer, createEmployer, createShift, listShifts, updateEmployer, updateShift } from "@/server/services/work";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

const SCOPE = "openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly";
const NOW = new Date("2026-12-03T15:00:00Z");
const at = (d: string, h: number, m = 0) => new Date(`${d}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00Z`);
const ev = (title: string, startH: number, endH: number, allDay = false) => ({
  title,
  startsAt: at("2026-12-05", startH),
  endsAt: at("2026-12-05", endH),
  allDay,
});

describe("which calendar events are shifts (strict)", () => {
  const target = { id: "j1", name: "Target", position: "Cashier" };
  const cafe = { id: "j2", name: "Campus Cafe" };
  const one = [target];
  const two = [target, cafe];

  it("takes a title that names the job with only shift words, times or its position around it", () => {
    for (const t of ["Target shift", "Shift at Target", "Closing at Target", "Target 9-5", "TARGET", "Target - Cashier", "Target (9am-5pm)"])
      expect(shiftJobFor(ev(t, 14, 22), one)?.id, t).toBe("j1");
    expect(shiftJobFor(ev("Campus Cafe shift", 14, 20), two)?.id).toBe("j2");
  });

  it("takes plain 'shift' or 'work' only with exactly one job set up", () => {
    for (const t of ["Shift", "Closing shift", "Work", "At work", "Work shift", "Work 9-5", "My shift"]) {
      expect(shiftJobFor(ev(t, 14, 22), one)?.id, t).toBe("j1");
      expect(shiftJobFor(ev(t, 14, 22), two), `${t} with two jobs`).toBeNull();
      expect(shiftJobFor(ev(t, 14, 22), []), `${t} with no job`).toBeNull();
    }
  });

  it("never takes look-alikes", () => {
    for (const t of [
      "Work on essay",
      "Homework",
      "Homework 3 due",
      "Work meeting",
      "Work from home",
      "Workout",
      "Shift key tutorial",
      "Target audience analysis",
      "Coffee with Sam",
      "Target run with Sam",
      "Lunch at Target",
      "Interview at Target",
      "Target training",
      "Marketing class: Target markets",
      "Gear shift",
      "Work-study orientation",
      "Network shifts in demand: lecture",
    ])
      expect(shiftJobFor(ev(t, 14, 22), one), t).toBeNull();
  });

  it("never finds a job by a one- or two-letter name", () => {
    const go = [{ id: "j9", name: "Go" }, cafe];
    expect(shiftJobFor(ev("Go shift", 14, 22), go)).toBeNull();
    expect(shiftJobFor(ev("Lets go work out", 14, 22), go)).toBeNull();
    expect(shiftJobFor(ev("Campus Cafe shift", 14, 22), go)?.id).toBe("j2");
  });

  it("never takes an all-day event, a very short or a 20-hour block, a short name-only event, or a title naming two jobs", () => {
    expect(shiftJobFor(ev("Target shift", 0, 0, true), one)).toBeNull();
    expect(shiftJobFor({ title: "Target shift", startsAt: at("2026-12-05", 14), endsAt: at("2026-12-05", 14, 30), allDay: false }, one)).toBeNull();
    expect(shiftJobFor({ title: "Target shift", startsAt: at("2026-12-05", 2), endsAt: at("2026-12-05", 22), allDay: false }, one)).toBeNull();
    expect(shiftJobFor({ title: "Target", startsAt: at("2026-12-05", 14), endsAt: at("2026-12-05", 15), allDay: false }, one)).toBeNull();
    expect(shiftJobFor(ev("Target and Campus Cafe shift", 14, 20), two)).toBeNull();
  });
});

describe("a Google Calendar shift counts as a shift, once", () => {
  const fakeGoogle = (events: object[]) =>
    (async (input: string | URL) => {
      const url = String(input);
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
      if (url.includes("/calendars/primary/events?")) return json({ items: events, ...(events.length >= 2000 && { nextPageToken: "more" }) });
      if (url.includes("/users/me/calendarList?")) return json({ items: [{ id: "me@example.com", primary: true }] });
      return json({ error: { message: "unhandled" } });
    }) as typeof fetch;
  const g = (id: string, summary: string, start: string, end: string) => ({ id, summary, start: { dateTime: start }, end: { dateTime: end } });

  const connected = async () => {
    const u = await makeUser("Shift Person");
    await u.run((s) => saveGoogleConnection(s, { refreshToken: "rt", accessToken: "at", expiresAt: Date.now() + 3_600_000, scope: SCOPE }, "x@y.z"));
    const job = await u.run((s) => createEmployer(s, { name: "Target" }));
    return { ...u, job };
  };
  const sync = (u: Awaited<ReturnType<typeof connected>>, events: object[]) => u.run((s) => syncGoogleCalendar(s, TZ, NOW, fakeGoogle(events)));
  const shifts = (u: Awaited<ReturnType<typeof connected>>) => u.run((s) => s.tx.select().from(workShifts).where(eq(workShifts.userId, s.userId)));
  const events = (u: Awaited<ReturnType<typeof connected>>) => u.run((s) => s.tx.select().from(calendarEvents).where(eq(calendarEvents.userId, s.userId)));

  it("makes a shift of the job (not a calendar event), follows the calendar's changes and removal, and leaves other events alone", async () => {
    const u = await connected();
    const shift = g("s1", "Target shift", "2026-12-05T14:00:00Z", "2026-12-05T22:00:00Z");
    await sync(u, [shift, g("e1", "Work on essay", "2026-12-05T16:00:00Z", "2026-12-05T17:00:00Z")]);
    expect((await shifts(u)).map((x) => [x.employerId, x.source, x.providerShiftId, x.startsAt.toISOString()])).toEqual([
      [u.job.id, "google", "s1", "2026-12-05T14:00:00.000Z"],
    ]);
    expect((await events(u)).map((e) => e.title)).toEqual(["Work on essay"]);
    // on the sky and in Work it is that one shift
    const agenda = await u.run((s) => getAgenda(s, TZ, "2026-12-05", "2026-12-05", { include: ["event", "shift"] }));
    expect(agenda.filter((a) => a.origin === "shift")).toHaveLength(1);
    expect(agenda.filter((a) => a.title.includes("Target"))).toHaveLength(1);
    // syncing again changes nothing; a move in Google moves the shift
    await sync(u, [shift]);
    expect(await shifts(u)).toHaveLength(1);
    await sync(u, [g("s1", "Target shift", "2026-12-05T15:00:00Z", "2026-12-05T21:00:00Z")]);
    expect((await shifts(u))[0].endsAt.toISOString()).toBe("2026-12-05T21:00:00.000Z");
    // deleted in Google, so the shift goes
    await sync(u, []);
    expect(await shifts(u)).toHaveLength(0);
  });

  it("a shift already typed for that job and time is the record: nothing is doubled, and no event copy is saved", async () => {
    const u = await connected();
    await u.run((s) => createShift(s, TZ, { employerId: u.job.id, date: "2026-12-05", startTime: "09:00", endTime: "17:00" }));
    const [typed] = await shifts(u);
    await sync(u, [g("s1", "Target shift", typed.startsAt.toISOString(), typed.endsAt.toISOString())]);
    expect(await shifts(u)).toHaveLength(1);
    expect(await events(u)).toHaveLength(0);
    expect(await u.run((s) => listShifts(s, TZ, "2026-12-05", "2026-12-05"))).toHaveLength(1);
  });

  it("one the person worked stays when Google drops the event, and an event first saved as a plain event becomes the shift", async () => {
    const u = await connected();
    const plain = g("s1", "Target shift", "2026-12-05T14:00:00Z", "2026-12-05T22:00:00Z");
    // saved before the person had the job: a plain event
    await u.run((s) => updateEmployer(s, u.job.id, { name: "Somewhere else" }));
    await sync(u, [plain]);
    expect(await events(u)).toHaveLength(1);
    expect(await shifts(u)).toHaveLength(0);
    await u.run((s) => updateEmployer(s, u.job.id, { name: "Target" }));
    await sync(u, [plain]);
    expect(await events(u)).toHaveLength(0);
    expect(await shifts(u)).toHaveLength(1);
    await u.run((s) => s.tx.update(workShifts).set({ status: "worked" }).where(eq(workShifts.userId, s.userId)));
    await sync(u, []);
    expect(await shifts(u)).toHaveLength(1);
  });

  it("a shift the person deletes stays deleted (and comes back if they restore it); one they edited by hand keeps their times", async () => {
    const u = await connected();
    const day = (id: string, h1: string, h2: string) => g(id, "Target shift", `2026-12-05T${h1}:00Z`, `2026-12-05T${h2}:00Z`);
    await sync(u, [day("s1", "14:00", "22:00"), day("s2", "09:00", "12:00")]);
    const [first, second] = (await shifts(u)).sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
    // deleted in Work (it goes to the trash): the next syncs never make it again, and no event copy appears
    const trashed = await u.run((s) => moveToTrash(s, "shift", first.id));
    await sync(u, [day("s1", "14:00", "22:00"), day("s2", "09:00", "12:00")]);
    await sync(u, [day("s1", "14:00", "22:00"), day("s2", "09:00", "12:00")]);
    expect((await shifts(u)).map((x) => x.providerShiftId)).toEqual([second.providerShiftId]);
    expect(await events(u)).toHaveLength(0);
    // restoring it takes the deletion back
    await u.run((s) => restoreFromTrash(s, trashed.trashId));
    expect(await shifts(u)).toHaveLength(2);
    // edited by hand: times and notes are theirs, Google moving the event doesn't move it back
    await u.run((s) => updateShift(s, TZ, second.id, { startTime: "10:00", endTime: "13:00", notes: "swapped" }));
    const mine = (await shifts(u)).find((x) => x.id === second.id)!;
    await sync(u, [day("s1", "14:00", "22:00"), g("s2", "Target shift", "2026-12-05T08:00:00Z", "2026-12-05T11:00:00Z")]);
    const after = (await shifts(u)).find((x) => x.id === second.id)!;
    expect([after.startsAt.getTime(), after.endsAt.getTime(), after.notes]).toEqual([mine.startsAt.getTime(), mine.endsAt.getTime(), "swapped"]);
    // but when the event itself is removed from Google, it goes
    await sync(u, [day("s1", "14:00", "22:00")]);
    expect((await shifts(u)).map((x) => x.providerShiftId)).toEqual(["s1"]);
  });

  it("renaming or archiving the job keeps its calendar-made shifts (tied to the job, not its name)", async () => {
    const u = await connected();
    const shift = g("s1", "Target shift", "2026-12-05T14:00:00Z", "2026-12-05T22:00:00Z");
    await sync(u, [shift]);
    await u.run((s) => updateEmployer(s, u.job.id, { name: "Target Corp (new name)" }));
    await sync(u, [shift]);
    expect(await shifts(u)).toHaveLength(1);
    expect(await events(u)).toHaveLength(0);
    await u.run((s) => archiveEmployer(s, u.job.id));
    await sync(u, [shift]);
    expect((await shifts(u)).map((x) => x.employerId)).toEqual([u.job.id]);
    expect(await events(u)).toHaveLength(0);
    // a title that is plainly something else now makes it a calendar event again
    await sync(u, [g("s1", "Dentist", "2026-12-05T14:00:00Z", "2026-12-05T22:00:00Z")]);
    expect(await shifts(u)).toHaveLength(0);
    expect(await events(u)).toHaveLength(1);
  });

  it("a calendar list that stopped early never drops shifts after the part it read; a whole one drops what Google no longer has", async () => {
    const u = await connected();
    const far = g("far", "Target shift", "2027-01-20T14:00:00Z", "2027-01-20T22:00:00Z");
    await sync(u, [far]);
    expect(await shifts(u)).toHaveLength(1);
    // 2000 events (the most one sync reads) all before that shift: the list was cut short, so nothing past them is judged
    const filler = Array.from({ length: 2000 }, (_, i) =>
      g(`f${i}`, `Study block ${i}`, new Date(Date.UTC(2026, 11, 4, 0, i)).toISOString(), new Date(Date.UTC(2026, 11, 4, 0, i + 1)).toISOString()),
    );
    await sync(u, filler);
    expect((await shifts(u)).map((x) => x.providerShiftId)).toEqual(["far"]);
    // a short list is the whole calendar: the shift is gone from it, so it goes
    await sync(u, filler.slice(0, 5));
    expect(await shifts(u)).toHaveLength(0);
  });

  it("what the person did outlives the connection: reconnecting Google doesn't bring a deleted shift back or overwrite an edited one", async () => {
    const u = await connected();
    const day = (id: string, h1: string, h2: string) => g(id, "Target shift", `2026-12-05T${h1}:00Z`, `2026-12-05T${h2}:00Z`);
    await sync(u, [day("s1", "14:00", "22:00"), day("s2", "09:00", "12:00")]);
    const [first, second] = (await shifts(u)).sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
    await u.run((s) => moveToTrash(s, "shift", first.id));
    await u.run((s) => updateShift(s, TZ, second.id, { startTime: "10:00", endTime: "13:00" }));
    const edited = (await shifts(u)).find((x) => x.id === second.id)!;
    await u.run((s) => disconnectGoogle(s, fakeGoogle([])));
    await u.run((s) => saveGoogleConnection(s, { refreshToken: "rt", accessToken: "at", expiresAt: Date.now() + 3_600_000, scope: SCOPE }, "x@y.z"));
    await sync(u, [day("s1", "14:00", "22:00"), g("s2", "Target shift", "2026-12-05T08:00:00Z", "2026-12-05T11:00:00Z")]);
    const rows = await shifts(u);
    expect(rows.map((x) => x.providerShiftId)).toEqual(["s2"]);
    expect(rows[0].startsAt.getTime()).toBe(edited.startsAt.getTime());
  });

  it("two deletes at once both stick, and a shift deleted while a sync is running is not made again", async () => {
    const u = await connected();
    const day = (id: string, h: number) =>
      g(id, "Target shift", `2026-12-05T${String(h).padStart(2, "0")}:00:00Z`, `2026-12-05T${String(h + 3).padStart(2, "0")}:00:00Z`);
    await sync(u, [day("a", 8), day("b", 12), day("c", 16)]);
    const rows = await shifts(u);
    const id = (p: string) => rows.find((x) => x.providerShiftId === p)!.id;
    await Promise.all([u.run((s) => moveToTrash(s, "shift", id("a"))), u.run((s) => moveToTrash(s, "shift", id("b")))]);
    // c is deleted by the person while the sync is reading Google
    const slow = (async (input: string | URL) => {
      const url = String(input);
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
      if (url.includes("/calendars/primary/events?")) {
        await u.run((s) => moveToTrash(s, "shift", id("c")));
        return json({ items: [day("a", 8), day("b", 12), day("c", 16)] });
      }
      return json({ items: [{ id: "me@example.com", primary: true }] });
    }) as typeof fetch;
    await u.run((s) => syncGoogleCalendar(s, TZ, NOW, slow));
    expect(await shifts(u)).toHaveLength(0);
  });

  it("a list that stopped early is judged by its page links, not by what is left after filtering, and never at its last start time", async () => {
    const u = await connected();
    const cutFake = (items: object[]) =>
      (async (input: string | URL) => {
        const url = String(input);
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
        if (url.includes("/calendars/primary/events?")) return json({ items, nextPageToken: "more" });
        return json({ items: [{ id: "me@example.com", primary: true }] });
      }) as typeof fetch;
    const edgeStart = new Date("2026-12-04T10:00:00Z");
    await sync(u, [
      g("far", "Target shift", "2027-01-20T14:00:00Z", "2027-01-20T22:00:00Z"),
      g("edge", "Target shift", edgeStart.toISOString(), "2026-12-04T13:00:00Z"),
    ]);
    expect(await shifts(u)).toHaveLength(2);
    // 2000 items, 20 of them without a start (so 1980 are left after filtering), the last one starting exactly when "edge" does
    const filler = Array.from({ length: 1980 }, (_, i) =>
      g(
        `f${i}`,
        `Study block ${i}`,
        new Date(edgeStart.getTime() - (1979 - i) * 60_000).toISOString(),
        new Date(edgeStart.getTime() - (1978 - i) * 60_000).toISOString(),
      ),
    );
    const noStart = Array.from({ length: 20 }, (_, i) => ({ id: `n${i}`, summary: "No start" }));
    await u.run((s) => syncGoogleCalendar(s, TZ, NOW, cutFake([...filler, ...noStart])));
    expect((await shifts(u)).map((x) => x.providerShiftId).sort()).toEqual(["edge", "far"]);
  });
});
