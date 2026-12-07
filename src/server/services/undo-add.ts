import { z } from "zod";
import { ADDED_KINDS, type AddedKind } from "@/lib/added";
import type { UserScope } from "../db/with-user";
import { and, eq } from "drizzle-orm";
import { recurringItems } from "../db/schema";
import { deleteMilestone } from "./milestones";
import { deletePersonalGoal } from "./personal-goals";
import { ServiceError } from "./errors";
import { deleteForever, moveToTrash } from "./trash";

const TRASHED = { task: "task", event: "event", assignment: "assignment", shift: "shift", transaction: "transaction", goal: "goal", course: "course" } as const;

export const undoAddedSchema = z.object({ kind: z.enum(ADDED_KINDS), id: z.string().uuid() });

/**
 * Takes back one thing just added from the add sheet or an add form, for real (it is not left in the trash). It only ever acts on
 * the person's own rows (their scope), and a second tap finds it already gone and says so. Bank-synced transactions can't be
 * undone this way (the trash refuses them, and only a manual one can be added here).
 */
export async function undoAdded(scope: UserScope, kind: AddedKind, id: string): Promise<{ title: string }> {
  const gone = () => new ServiceError("That was already taken back.", "not_found");
  try {
    if (kind in TRASHED) {
      const t = await moveToTrash(scope, TRASHED[kind as keyof typeof TRASHED], id);
      await deleteForever(scope, [t.trashId]);
      return { title: t.label };
    }
    if (kind === "personal_goal") return { title: (await deletePersonalGoal(scope, id)).title };
    if (kind === "milestone") return { title: (await deleteMilestone(scope, id)).title };
    const [b] = await scope.tx
      .delete(recurringItems)
      .where(and(eq(recurringItems.id, id), eq(recurringItems.userId, scope.userId)))
      .returning({ name: recurringItems.name });
    if (!b) throw gone();
    return { title: b.name };
  } catch (e) {
    if (e instanceof ServiceError && e.code === "not_found") throw gone();
    throw e;
  }
}
