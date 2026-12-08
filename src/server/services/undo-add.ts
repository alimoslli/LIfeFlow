import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ADDED_KINDS, type AddedKind } from "@/lib/added";
import {
  assignments,
  calendarEvents,
  courses,
  financialGoals,
  lifeMilestones,
  personalGoals,
  recurringItems,
  tasks,
  transactions,
  workShifts,
} from "../db/schema";
import type { UserScope } from "../db/with-user";
import { ServiceError } from "./errors";
import { deleteMilestone } from "./milestones";
import { deletePersonalGoal } from "./personal-goals";
import { moveToTrash } from "./trash";

const TRASHED = { task: "task", event: "event", assignment: "assignment", shift: "shift", transaction: "transaction", goal: "goal", course: "course" } as const;

/** Undo is only for what was added a moment ago (the line stays about 8 seconds); anything older is changed where it is. */
export const UNDO_ADD_WINDOW_MS = 2 * 60_000;

export const undoAddedSchema = z.object({ kind: z.enum(ADDED_KINDS), id: z.string().uuid() });

const TABLE = {
  task: tasks,
  event: calendarEvents,
  assignment: assignments,
  shift: workShifts,
  transaction: transactions,
  goal: financialGoals,
  course: courses,
  personal_goal: personalGoals,
  milestone: lifeMilestones,
  bill: recurringItems,
} as const;

/**
 * Takes back one thing just added from the add sheet or an add form. It only acts on the person's own rows, only when the row was
 * created in the last two minutes (server-checked, so a crafted call can't remove older things), and a second tap says it is already
 * gone. Trash-backed kinds go to the trash (restorable for 30 days, like any delete); a bill is stopped like "Stop tracking", which
 * keeps its history. A personal goal or milestone has no trash, so it is removed. Bank-synced transactions are refused by the trash.
 */
export async function undoAdded(scope: UserScope, kind: AddedKind, id: string, now = new Date()): Promise<{ title: string }> {
  const gone = () => new ServiceError("That was already taken back.", "not_found");
  const t = TABLE[kind];
  const [row] = await scope.tx
    .select({ createdAt: t.createdAt })
    .from(t)
    .where(and(eq(t.id, id), eq(t.userId, scope.userId)));
  if (!row) throw gone();
  if (now.getTime() - row.createdAt.getTime() > UNDO_ADD_WINDOW_MS) throw new ServiceError("That's already settled. You can change it where it is.", "invalid");
  if (kind in TRASHED) return { title: (await moveToTrash(scope, TRASHED[kind as keyof typeof TRASHED], id)).label };
  if (kind === "personal_goal") return { title: (await deletePersonalGoal(scope, id)).title };
  if (kind === "milestone") return { title: (await deleteMilestone(scope, id)).title };
  const [b] = await scope.tx
    .update(recurringItems)
    .set({ status: "cancelled" })
    .where(and(eq(recurringItems.id, id), eq(recurringItems.userId, scope.userId)))
    .returning({ name: recurringItems.name });
  if (!b) throw gone();
  return { title: b.name };
}
