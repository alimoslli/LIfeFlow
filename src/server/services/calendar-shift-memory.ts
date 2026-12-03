import { and, eq, inArray, lt } from "drizzle-orm";
import { calendarShiftMarks, type DataSource } from "../db/schema";
import type { UserScope } from "../db/with-user";

/**
 * What the person did to shifts a calendar made, remembered in `calendar_shift_marks` (one row per calendar event and kind) so
 * the next sync respects it: `dismissedShifts` (they deleted the shift: never made again) and `editedShifts` (they changed its
 * times, job or notes by hand: their version stays). Event ids only, never any content. It outlives the connection (reconnecting
 * a calendar doesn't bring deleted shifts back), and goes with the account (a user-owned table: deletion and the under-13 wipe
 * clear it). A write is one insert on a unique key, so two at once can't lose one, and a sync asks again right before it acts.
 */
export type ShiftMemoryKey = "dismissedShifts" | "editedShifts";
export type ShiftSource = Extract<DataSource, "google" | "outlook">;

/** A mark is only useful while its event can still come back from a calendar (it reads about 60 days ahead). */
const MARK_DAYS = 400;

export const isCalendarSource = (s: string | null | undefined): s is ShiftSource => s === "google" || s === "outlook";

/** Remembers that the person deleted or edited the shift made from this calendar event. Safe to repeat. */
export async function rememberShift(scope: UserScope, source: string | null | undefined, key: ShiftMemoryKey, providerId: string | null | undefined) {
  if (!isCalendarSource(source) || !providerId) return;
  await scope.tx.insert(calendarShiftMarks).values({ userId: scope.userId, source, providerId, kind: key }).onConflictDoNothing();
}

/** Takes it back (the person restored a deleted shift). */
export async function forgetShift(scope: UserScope, source: string | null | undefined, key: ShiftMemoryKey, providerId: string | null | undefined) {
  if (!isCalendarSource(source) || !providerId) return;
  await scope.tx
    .delete(calendarShiftMarks)
    .where(
      and(
        eq(calendarShiftMarks.userId, scope.userId),
        eq(calendarShiftMarks.source, source),
        eq(calendarShiftMarks.providerId, providerId),
        eq(calendarShiftMarks.kind, key),
      ),
    );
}

/** Whether it is remembered right now (read at the moment a sync is about to act, not once at its start). */
export async function isRemembered(scope: UserScope, source: ShiftSource, key: ShiftMemoryKey, providerId: string): Promise<boolean> {
  const rows = await scope.tx
    .select({ id: calendarShiftMarks.id })
    .from(calendarShiftMarks)
    .where(
      and(
        eq(calendarShiftMarks.userId, scope.userId),
        eq(calendarShiftMarks.source, source),
        eq(calendarShiftMarks.providerId, providerId),
        eq(calendarShiftMarks.kind, key),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** After a sync: edits to shifts the calendar no longer has are forgotten, and marks too old to matter. */
export async function pruneShiftMarks(scope: UserScope, source: ShiftSource, goneProviderIds: string[], now = new Date()) {
  if (goneProviderIds.length)
    await scope.tx
      .delete(calendarShiftMarks)
      .where(
        and(
          eq(calendarShiftMarks.userId, scope.userId),
          eq(calendarShiftMarks.source, source),
          eq(calendarShiftMarks.kind, "editedShifts"),
          inArray(calendarShiftMarks.providerId, goneProviderIds),
        ),
      );
  await scope.tx
    .delete(calendarShiftMarks)
    .where(
      and(
        eq(calendarShiftMarks.userId, scope.userId),
        eq(calendarShiftMarks.source, source),
        lt(calendarShiftMarks.createdAt, new Date(now.getTime() - MARK_DAYS * 86_400_000)),
      ),
    );
}
