import { sql } from "drizzle-orm";
import { lifeSlot, type LifeSlot } from "@/lib/life";
import type { UserScope } from "../db/with-user";
import type { UserPreferences } from "../db/schema";

/**
 * Which life place the dock shows (lib/life `lifeSlot`), read from the person's own records in one small query: a class (a
 * course not archived, or a class on the calendar) means School; a job or a shift means Work. Rows only, nothing is guessed.
 */
export async function lifeSlotFor(scope: UserScope, stage: UserPreferences["lifeStage"]): Promise<LifeSlot> {
  const rows = await scope.tx.execute<{ school: boolean; work: boolean }>(sql`
    select
      (exists (select 1 from courses where user_id = ${scope.userId} and archived_at is null)
        or exists (select 1 from calendar_events where user_id = ${scope.userId} and kind = 'class')) as school,
      (exists (select 1 from employers where user_id = ${scope.userId} and archived_at is null)
        or exists (select 1 from work_shifts where user_id = ${scope.userId})) as work`);
  const r = (rows as unknown as { school: boolean; work: boolean }[])[0] ?? { school: false, work: false };
  return lifeSlot({ school: !!r.school, work: !!r.work }, stage);
}
