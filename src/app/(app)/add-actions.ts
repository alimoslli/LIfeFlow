"use server";
import { mutate, type ActionState } from "@/server/actions";
import { undoAdded, undoAddedSchema } from "@/server/services/undo-add";
import { moneyLocked } from "@/server/auth/money-lock";
import { MONEY_ADDED_KINDS, MONEY_LOCKED_LINE } from "@/server/auth/money-writes";
import { ServiceError } from "@/server/services/errors";

/** The Undo on the skyling's "I put it on your sky" line: takes back exactly that one thing, for real. */
export async function undoAddedAction(kind: unknown, id: unknown): Promise<ActionState> {
  const d = undoAddedSchema.parse({ kind, id });
  return mutate("add.undo", async (s, u) => {
    // taking back a spend, a money goal or a bill is a money write: refused while Money is locked (auth/money-writes.ts)
    if (MONEY_ADDED_KINDS.has(d.kind) && (await moneyLocked(u))) throw new ServiceError(MONEY_LOCKED_LINE, "forbidden");
    await undoAdded(s, d.kind, d.id);
    return "Took that back.";
  });
}
