import { and, eq } from "drizzle-orm";
import { assignments, tasks } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { notFound } from "./errors";
import { hasStar } from "./sky-home";
import { updateAssignment } from "./school";
import { updateTask } from "./tasks";

/**
 * A to-do ticked from the widget: the same services Today's tick uses (`updateTask`, `updateAssignment`), so the star rules
 * (`sky_rewards`, the daily limit, unticking takes it back) are the same. Only this person's own to-dos and assignments are ever found
 * (their rows, in their scope); anything else is "not found" with nothing said about it. Ticking twice is the same as once.
 */
const ID_RE = /^(?:(task|assignment):)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export async function tickWidgetTodo(scope: UserScope, tz: string, rawId: string, done: boolean): Promise<{ done: boolean; star: boolean }> {
  const m = ID_RE.exec(rawId);
  if (!m) throw notFound("To-do");
  const [prefix, id] = [m[1]?.toLowerCase(), m[2].toLowerCase()];
  let kind: "task" | "assignment" | null = null;
  if (prefix !== "assignment") {
    const [t] = await scope.tx
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.userId, scope.userId)));
    if (t) kind = "task";
  }
  if (!kind && prefix !== "task") {
    const [a] = await scope.tx
      .select({ id: assignments.id })
      .from(assignments)
      .where(and(eq(assignments.id, id), eq(assignments.userId, scope.userId)));
    if (a) kind = "assignment";
  }
  if (!kind) throw notFound("To-do");
  if (kind === "task") await updateTask(scope, tz, id, { status: done ? "done" : "todo" });
  else await updateAssignment(scope, tz, id, { status: done ? "done" : "todo" });
  const star = done ? await hasStar(scope, `${kind}:${id}`) : false;
  return { done, star };
}
