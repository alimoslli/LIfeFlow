import { and, eq } from "drizzle-orm";
import { calendarShiftMarks } from "../db/schema";
import type { UserScope } from "../db/with-user";

/**
 * What the person answered about a Canvas assignment ("Drop it", "Still on it"), kept in `calendar_shift_marks` (source "canvas",
 * the Canvas assignment id only, never content) so a Canvas sync never undoes it: a dropped one is not made again, and a moved one
 * keeps the person's due day. Same idea as the shift marks: the person's choice wins, and it goes with the account.
 */
/** The Canvas id of an assignment row when it came from Canvas. */
export const canvasMarkId = (source: string, providerAssignmentId: string | null) => (source === "canvas" ? providerAssignmentId : null);
export type CanvasMark = "droppedAssignments" | "movedAssignments";

const where = (scope: UserScope, providerId: string, kind: CanvasMark) =>
  and(
    eq(calendarShiftMarks.userId, scope.userId),
    eq(calendarShiftMarks.source, "canvas"),
    eq(calendarShiftMarks.providerId, providerId),
    eq(calendarShiftMarks.kind, kind),
  );

export async function rememberCanvas(scope: UserScope, providerId: string | null | undefined, kind: CanvasMark) {
  if (!providerId) return;
  await scope.tx.insert(calendarShiftMarks).values({ userId: scope.userId, source: "canvas", providerId, kind }).onConflictDoNothing();
}
export async function forgetCanvas(scope: UserScope, providerId: string | null | undefined, kind: CanvasMark) {
  if (!providerId) return;
  await scope.tx.delete(calendarShiftMarks).where(where(scope, providerId, kind));
}
export async function canvasRemembered(scope: UserScope, providerId: string, kind: CanvasMark) {
  const rows = await scope.tx
    .select({ id: calendarShiftMarks.id })
    .from(calendarShiftMarks)
    .where(where(scope, providerId, kind))
    .limit(1);
  return rows.length > 0;
}
/** Right before a sync writes: false when the person dropped it; the fields lose the due day when they moved it. */
export async function canvasFields<T extends { dueAt: Date | null; dueAllDay: boolean }>(scope: UserScope, providerId: string, fields: T): Promise<T | null> {
  if (await canvasRemembered(scope, providerId, "droppedAssignments")) return null;
  if (await canvasRemembered(scope, providerId, "movedAssignments")) {
    const { dueAt: _a, dueAllDay: _b, ...rest } = fields;
    return rest as T;
  }
  return fields;
}
