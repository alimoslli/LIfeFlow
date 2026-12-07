"use server";
import { mutate, type ActionState } from "@/server/actions";
import { undoAdded, undoAddedSchema } from "@/server/services/undo-add";

/** The Undo on the skyling's "I put it on your sky" line: takes back exactly that one thing, for real. */
export async function undoAddedAction(kind: unknown, id: unknown): Promise<ActionState> {
  const d = undoAddedSchema.parse({ kind, id });
  return mutate("add.undo", async (s) => {
    await undoAdded(s, d.kind, d.id);
    return "Took that back.";
  });
}
