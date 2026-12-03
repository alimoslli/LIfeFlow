import { and, eq, sql } from "drizzle-orm";
import { integrations, type DataSource } from "../db/schema";
import type { UserScope } from "../db/with-user";

/**
 * What the person did to shifts a calendar made, remembered on that calendar's connection (`integrations.metadata`) so the
 * next sync respects it: `dismissedShifts` (they deleted the shift: never made again) and `editedShifts` (they changed its
 * times, job or notes by hand: their version stays). Event ids only, newest kept, never any content. It goes with the
 * connection (disconnecting forgets it, as everything else about that calendar).
 */
export type ShiftMemoryKey = "dismissedShifts" | "editedShifts";
export type ShiftSource = Extract<DataSource, "google" | "outlook">;
const KEEP = 2000;

export const isCalendarSource = (s: string | null | undefined): s is ShiftSource => s === "google" || s === "outlook";

async function read(scope: UserScope, source: ShiftSource): Promise<Record<string, unknown>> {
  const [row] = await scope.tx
    .select({ metadata: integrations.metadata })
    .from(integrations)
    .where(and(eq(integrations.userId, scope.userId), eq(integrations.provider, source)));
  return row?.metadata ?? {};
}

const idsOf = (meta: Record<string, unknown>, key: ShiftMemoryKey): string[] =>
  Array.isArray(meta[key]) ? (meta[key] as unknown[]).filter((x): x is string => typeof x === "string") : [];

/** Both lists for one calendar. */
export async function shiftMemory(scope: UserScope, source: ShiftSource) {
  const meta = await read(scope, source);
  return { dismissed: new Set(idsOf(meta, "dismissedShifts")), edited: new Set(idsOf(meta, "editedShifts")) };
}
export type ShiftMemory = Awaited<ReturnType<typeof shiftMemory>>;

async function write(scope: UserScope, source: ShiftSource, key: ShiftMemoryKey, ids: string[]) {
  await scope.tx
    .update(integrations)
    .set({ metadata: sql`jsonb_set(${integrations.metadata}, ${`{${key}}`}::text[], ${JSON.stringify(ids.slice(-KEEP))}::jsonb, true)` })
    .where(and(eq(integrations.userId, scope.userId), eq(integrations.provider, source)));
}

/** Remembers that the person deleted or edited the shift made from this calendar event. */
export async function rememberShift(scope: UserScope, source: string | null | undefined, key: ShiftMemoryKey, providerId: string | null | undefined) {
  if (!isCalendarSource(source) || !providerId) return;
  const ids = idsOf(await read(scope, source), key);
  if (!ids.includes(providerId)) await write(scope, source, key, [...ids, providerId]);
}

/** Takes it back (the person restored a deleted shift). */
export async function forgetShift(scope: UserScope, source: string | null | undefined, key: ShiftMemoryKey, providerId: string | null | undefined) {
  if (!isCalendarSource(source) || !providerId) return;
  const ids = idsOf(await read(scope, source), key);
  if (ids.includes(providerId))
    await write(
      scope,
      source,
      key,
      ids.filter((x) => x !== providerId),
    );
}
