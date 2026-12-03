import { and, eq, gte, inArray, isNull, lt, lte, notInArray } from "drizzle-orm";
import { calendarEvents, employers, workShifts } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { breakForLength } from "./work";
import { isRemembered, pruneShiftMarks, type ShiftSource } from "./calendar-shift-memory";

/**
 * A work shift in a connected calendar (Google, Outlook) counts as a shift (owner, 2026-12-03): on the sky, in Work and in
 * the hours, as one record. The calendar keeps its place as the source (a change or a deletion there wins); the shift is
 * kept as `work_shifts` with the event's id in `providerShiftId`, and the event isn't saved as a second copy.
 * Strict on purpose: a title is a shift only when it says so (the job's name with only shift words around it, or "shift" /
 * "work" by itself with one job set up); "work on essay", "homework" and "coffee at Starbucks" are never one.
 */

type Job = { id: string; name: string; position?: string | null };

const norm = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Words that make a title something else, whatever job it names. */
const NOT_A_SHIFT =
  /\b(?:homework|class|lecture|exam|quiz|interview|party|dinner|lunch|brunch|breakfast|coffee|meeting|meet|call|appointment|essay|study|studying|assignment|lab|office hours|doctor|dentist|birthday|flight|trip|vacation|training|orientation|review|session|with)\b/;
/** Words that sit around a job's name on a shift's title ("Target shift", "Closing at Target", "Target 9-5"). */
const FILLER = new Set([
  "shift",
  "shifts",
  "work",
  "working",
  "at",
  "my",
  "the",
  "a",
  "open",
  "opening",
  "close",
  "closing",
  "am",
  "pm",
  "to",
  "and",
  "day",
  "night",
  "morning",
  "evening",
  "early",
  "late",
  "mid",
  "weekend",
]);
/** "Shift", "Closing shift", "Work", "At work", "Work 9 5" with nothing else: only ever read with exactly one job set up. */
const GENERIC =
  /^(?:(?:my|work|morning|evening|night|day|closing|opening|mid|swing|weekend|early|late)\s+)*shift(?:\s+[0-9 ]+(?:am|pm)?)?$|^(?:at |my )?(?:work|working)(?: shift| day)?(?:\s+[0-9 ]+(?:am|pm)?)?$/;
const SHIFT_WORD = /\b(?:shift|shifts|working|work|open|opening|close|closing)\b/;

/** A job whose name is shorter than this is never found by name in a title (it sits inside too many words). */
const MIN_NAME_LENGTH = 3;
const MIN_MINUTES = 60;
const NAME_ONLY_MIN_MINUTES = 120;
const MAX_MINUTES = 16 * 60;

/**
 * The job a calendar event is a shift of, or null when it isn't clearly one. Never an all-day event. Several jobs named by
 * the title are never a guess (null).
 */
export function shiftJobFor(ev: { title: string; startsAt: Date; endsAt: Date; allDay: boolean }, jobs: Job[]): Job | null {
  if (ev.allDay || !jobs.length) return null;
  const minutes = (ev.endsAt.getTime() - ev.startsAt.getTime()) / 60_000;
  if (!(minutes >= MIN_MINUTES && minutes <= MAX_MINUTES)) return null;
  const title = norm(ev.title);
  if (!title || NOT_A_SHIFT.test(title)) return null;
  const padded = ` ${title} `;
  const named = jobs.filter((j) => {
    const n = norm(j.name);
    return n.length >= MIN_NAME_LENGTH && padded.includes(` ${n} `);
  });
  if (named.length > 1) return null;
  if (named.length === 1) {
    const job = named[0];
    // what's left of the title once the job's name is out: only shift words, the job's position and times
    const position = new Set(
      norm(job.position ?? "")
        .split(" ")
        .filter(Boolean),
    );
    const rest = padded
      .replace(` ${norm(job.name)} `, " ")
      .split(" ")
      .filter((w) => w && !/^\d+(?:am|pm|a|p)?$/.test(w) && !FILLER.has(w) && !position.has(w));
    if (rest.length) return null;
    // the name with nothing around it needs a longer block (a short "Starbucks" is a coffee, not a shift)
    return SHIFT_WORD.test(title) || minutes >= NAME_ONLY_MIN_MINUTES ? job : null;
  }
  return jobs.length === 1 && GENERIC.test(title) ? jobs[0] : null;
}

/** A typed or filled-in shift for the same job that starts within this long of the event is the same shift. */
const SAME_START_MS = 30 * 60_000;

/**
 * Called by a calendar sync for each event. When the event is a shift of one of the person's jobs it is kept as that
 * shift (added, or its times followed) and true comes back: the caller then saves no calendar event for it. Otherwise false.
 * What the person did stays: a shift they deleted is never made again (`dismissedShifts`), one they edited by hand keeps
 * their version (`editedShifts`), one they worked or cancelled isn't touched, and a shift already typed or filled in for
 * the same job and time is the record, so nothing is doubled. A shift made earlier stays tied to its job (by id) when the job is
 * renamed or archived, and goes only when the calendar event is gone (`dropStaleCalendarShifts`) or is clearly not a shift now.
 */
export async function claimCalendarShift(
  scope: UserScope,
  source: ShiftSource,
  providerId: string,
  ev: { title: string; startsAt: Date; endsAt: Date; allDay: boolean },
  jobs: Job[],
): Promise<boolean> {
  const [mine] = await scope.tx
    .select()
    .from(workShifts)
    .where(and(eq(workShifts.userId, scope.userId), eq(workShifts.source, source), eq(workShifts.providerShiftId, providerId)));
  const job = mine ? null : shiftJobFor(ev, jobs);
  if (mine) {
    const open = mine.status === "scheduled" && !mine.recordedStart && !mine.recordedEnd;
    // retitled into something that is plainly not a shift: it goes back to being a calendar event
    if (open && NOT_A_SHIFT.test(norm(ev.title))) {
      await scope.tx.delete(workShifts).where(and(eq(workShifts.id, mine.id), eq(workShifts.userId, scope.userId)));
      return false;
    }
    await dropEventCopy(scope, source, providerId);
    const moved = mine.startsAt.getTime() !== ev.startsAt.getTime() || mine.endsAt.getTime() !== ev.endsAt.getTime();
    if (open && moved && !(await isRemembered(scope, source, "editedShifts", providerId)))
      await scope.tx
        .update(workShifts)
        .set({ startsAt: ev.startsAt, endsAt: ev.endsAt, updatedAt: new Date() })
        .where(and(eq(workShifts.id, mine.id), eq(workShifts.userId, scope.userId)));
    return true;
  }
  if (!job) return false;
  // the same event saved earlier as a plain calendar event becomes the shift
  await dropEventCopy(scope, source, providerId);
  // asked right before acting (not once at the start of the sync): a shift deleted while the sync runs isn't made again
  if (await isRemembered(scope, source, "dismissedShifts", providerId)) return true; // the person deleted this shift: it stays deleted
  const near = await scope.tx
    .select({ id: workShifts.id })
    .from(workShifts)
    .where(
      and(
        eq(workShifts.userId, scope.userId),
        eq(workShifts.employerId, job.id),
        gte(workShifts.startsAt, new Date(ev.startsAt.getTime() - SAME_START_MS)),
        lte(workShifts.startsAt, new Date(ev.startsAt.getTime() + SAME_START_MS)),
      ),
    );
  if (near.length) return true; // already a shift of that job at that time: that one is the record
  const rules = (await scope.tx.select({ schedule: employers.schedule }).from(employers).where(eq(employers.id, job.id)))[0]?.schedule?.breakRules;
  await scope.tx.insert(workShifts).values({
    userId: scope.userId,
    employerId: job.id,
    startsAt: ev.startsAt,
    endsAt: ev.endsAt,
    breakMinutes: breakForLength(rules, (ev.endsAt.getTime() - ev.startsAt.getTime()) / 60_000),
    source,
    providerShiftId: providerId,
  });
  return true;
}

const dropEventCopy = (scope: UserScope, source: ShiftSource, providerId: string) =>
  scope.tx
    .delete(calendarEvents)
    .where(and(eq(calendarEvents.userId, scope.userId), eq(calendarEvents.source, source), eq(calendarEvents.providerEventId, providerId)));

/** The person's jobs, as the shift rule reads them. */
export async function calendarJobs(scope: UserScope): Promise<Job[]> {
  return scope.tx
    .select({ id: employers.id, name: employers.name, position: employers.position })
    .from(employers)
    .where(and(eq(employers.userId, scope.userId), isNull(employers.archivedAt)));
}

/**
 * After a sync: shifts the calendar made whose event is gone (deleted there) go, but only inside the part of the calendar the sync
 * fully read: `keep` is every event id it read and `to` the end of what it read. A shift whose job was renamed or archived stays. One the person worked, cancelled or recorded stays.
 */
export async function dropStaleCalendarShifts(scope: UserScope, source: ShiftSource, from: Date, to: Date, keep: string[], opts: { cut?: boolean } = {}) {
  const stale = await scope.tx
    .select({ id: workShifts.id, providerShiftId: workShifts.providerShiftId })
    .from(workShifts)
    .where(
      and(
        eq(workShifts.userId, scope.userId),
        eq(workShifts.source, source),
        eq(workShifts.status, "scheduled"),
        isNull(workShifts.recordedStart),
        gte(workShifts.startsAt, from),
        // a list that stopped early was read only before its last start time (events share one), so that time itself isn't judged
        opts.cut ? lt(workShifts.startsAt, to) : lte(workShifts.startsAt, to),
        ...(keep.length ? [notInArray(workShifts.providerShiftId, keep)] : []),
      ),
    );
  const ids = stale.filter((r) => r.providerShiftId).map((r) => r.id);
  if (ids.length) await scope.tx.delete(workShifts).where(and(eq(workShifts.userId, scope.userId), inArray(workShifts.id, ids)));
  await pruneShiftMarks(
    scope,
    source,
    stale.flatMap((r) => (r.providerShiftId ? [r.providerShiftId] : [])),
  );
  return ids.length;
}
