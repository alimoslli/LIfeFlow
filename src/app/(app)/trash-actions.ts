"use server";
import { z } from "zod";
import { mutate, type ActionState } from "@/server/actions";
import type { TrashKind } from "@/server/db/schema";
import { deleteForever, moveToTrash, restoreFromTrash, trashKinds } from "@/server/services/trash";
import { moneyLocked } from "@/server/auth/money-lock";
import { MONEY_LOCKED_LINE, MONEY_TRASH_KINDS } from "@/server/auth/money-writes";
import type { SessionUser } from "@/server/auth/sessions";
import type { UserScope } from "@/server/db/with-user";
import { ServiceError } from "@/server/services/errors";

/** Restoring or deleting a money item from the trash is a money write: refused while Money is locked (money-writes.ts). */
async function refuseLockedMoney(s: UserScope, u: SessionUser, ids: string[]) {
  const kinds = await trashKinds(s, ids);
  if (kinds.some((k) => MONEY_TRASH_KINDS.has(k)) && (await moneyLocked(u))) throw new ServiceError(MONEY_LOCKED_LINE, "forbidden");
}

// A budget is never moved to the trash: deleting a month's row would bring back an earlier month's limit. Limits end
// through `removeBudget` (a removed row); older trash entries for one still restore.
const KINDS = ["task", "note", "event", "assignment", "shift", "transaction", "goal", "course", "project"] as const satisfies TrashKind[];
const NOUN: Record<TrashKind, string> = {
  task: "To-do",
  note: "Note",
  event: "Event",
  assignment: "Assignment",
  shift: "Shift",
  transaction: "Transaction",
  goal: "Goal",
  budget: "Budget",
  course: "Class",
  project: "Project",
};

/** The one delete used across the app: moves to the trash and offers Undo. */
export async function trashAction(kind: TrashKind, id: string): Promise<ActionState> {
  const k = z.enum(KINDS).parse(kind);
  const uuid = z.string().uuid().parse(id);
  return mutate(`${k}.delete`, async (s) => {
    const t = await moveToTrash(s, k, uuid);
    return { message: `${NOUN[k]} "${t.label}" moved to trash.`, undo: t.trashId };
  });
}

export async function restoreAction(trashId: string): Promise<ActionState> {
  const id = z.string().uuid().parse(trashId);
  return mutate("trash.restore", async (s, u) => {
    await refuseLockedMoney(s, u, [id]);
    const r = await restoreFromTrash(s, id);
    return `Restored "${r.label}".${r.note ? ` ${r.note}` : ""}`;
  });
}

export async function deleteForeverAction(trashId: string): Promise<ActionState> {
  const id = z.string().uuid().parse(trashId);
  return mutate("trash.delete_forever", async (s, u) => {
    await refuseLockedMoney(s, u, [id]);
    await deleteForever(s, [id]);
    return "Deleted permanently.";
  });
}
