import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";
import type { Database } from "../db/client";
import { getDb } from "../db/client";
import { aiUsage, messages, voiceSessions, type AiFeature, type AiState, type AiUsageFrom } from "../db/schema";
import { withUser, type UserScope } from "../db/with-user";
import { settleBudget } from "./ai-budget";
import { countVoiceCall } from "./voice-stats";
import { TRANSCRIBE_MODEL, boundedVoiceCost, voiceCostMicros, type VoiceTokenDetail } from "./voice-price";
import { talkSecondsToCount, wordCount, type TalkReport } from "./voice-talk";
import type { TokenUsage } from "../jarvis/providers/types";

/**
 * The one record of paid AI use (ADR 0035). Every paid call writes a row through here: a chat or text turn, a voice call,
 * a web search, a document read, a tidying batch. Numbers only, never content. Cost is empty when unknown, never 0.
 */

export type AiDoor =
  | "chat_route"
  | "sms_inbound"
  | "voice_session"
  | "chat_tool"
  | "savings_check"
  | "cancel_help"
  | "upload"
  | "share"
  | "email_in"
  | "gmail_filing"
  | "plaid_sync"
  | "tidy_button"
  /** The sees-your-screen moment: a look (voice or chat) and the reading of a circled part. */
  | "screen"
  /** Retired (2026-12-01): HQ's own quick-answer helper. Old usage rows keep this door. */
  | "hq_room";

/** Who a paid call is for. Required by every paid-call function, so none can run without a user and an entrance. */
export type AiContext = { userId: string; door: AiDoor; parentId?: string | null };

export type AiUsageInput = {
  userId: string;
  feature: AiFeature;
  door: AiDoor;
  provider: string;
  model: string | null;
  state?: AiState;
  conversationId?: string | null;
  runId?: string | null;
  parentId?: string | null;
  holdId?: string | null;
  usage?: TokenUsage | null;
  usageFrom?: AiUsageFrom | null;
  searchCalls?: number | null;
  seconds?: number | null;
  steps?: number | null;
  /** Measured cost in millionths of a dollar; null/omitted = unknown. */
  costMicros?: number | null;
  priceKey?: string | null;
  /** The estimate set aside, used for `countedMicros` only when the cost isn't known. */
  estimateMicros?: number | null;
};

const whole0 = (n: number | undefined) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null);
const whole = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? null : Math.max(0, Math.round(n)));

function rowOf(i: AiUsageInput): typeof aiUsage.$inferInsert {
  const cost = whole(i.costMicros);
  const settled = (i.state ?? "settled") !== "held";
  return {
    userId: i.userId,
    feature: i.feature,
    door: i.door,
    provider: i.provider,
    model: i.model,
    state: i.state ?? "settled",
    settledAt: settled ? new Date() : null,
    conversationId: i.conversationId ?? null,
    runId: i.runId ?? null,
    parentId: i.parentId ?? null,
    holdId: i.holdId ?? null,
    inputTokens: whole(i.usage?.inputTokens),
    cachedInputTokens: whole(i.usage?.cachedInputTokens),
    outputTokens: whole(i.usage?.outputTokens),
    reasoningTokens: whole(i.usage?.reasoningTokens),
    searchCalls: whole(i.searchCalls),
    seconds: whole(i.seconds),
    steps: whole(i.steps),
    usageFrom: i.usageFrom ?? (i.usage ? "provider" : null),
    costMicros: cost,
    priceKey: cost == null ? null : (i.priceKey ?? null),
    countedMicros: cost ?? whole(i.estimateMicros),
  };
}

/** Writes one usage row in its own short transaction (never inside the person's own work, so a rollback can't erase it). Returns its id. */
export async function recordAi(input: AiUsageInput, db: Database = getDb()): Promise<string> {
  const [row] = await withUser(input.userId, (s) => s.tx.insert(aiUsage).values(rowOf(input)).returning({ id: aiUsage.id }), db);
  return row.id;
}

/** Like recordAi, but a failure to save is logged (class only, never details) and never breaks the work the person asked for. */
export async function recordAiQuiet(input: AiUsageInput, db?: Database): Promise<string | null> {
  try {
    return await recordAi(input, db);
  } catch (e) {
    console.error("[ai-usage] could not record", input.feature, e instanceof Error ? e.name : typeof e);
    return null;
  }
}

/** Adds the reported usage of several steps into one total (null when none reported any). */
export function sumUsage(parts: (TokenUsage | null | undefined)[]): TokenUsage | null {
  let total: TokenUsage | null = null;
  for (const p of parts) {
    if (!p) continue;
    total = total
      ? {
          inputTokens: total.inputTokens + p.inputTokens,
          cachedInputTokens: total.cachedInputTokens + p.cachedInputTokens,
          outputTokens: total.outputTokens + p.outputTokens,
          reasoningTokens: total.reasoningTokens + p.reasoningTokens,
        }
      : { ...p };
  }
  return total;
}

/** A held row that was never settled (a closed tab, a crashed request) is closed as expired after this long. */
export const HELD_ROW_MAX_AGE_MS = 60 * 60_000;

/** Closes this person's held rows older than an hour as expired: the reserved amount stays counted, the cost stays unknown. */
export async function expireStaleAiUsage(s: UserScope, now = new Date()) {
  await s.tx
    .update(aiUsage)
    .set({ state: "expired", settledAt: now })
    .where(and(eq(aiUsage.userId, s.userId), eq(aiUsage.state, "held"), lt(aiUsage.createdAt, new Date(now.getTime() - HELD_ROW_MAX_AGE_MS))));
}

/**
 * Closes a voice call's row when the browser says the call ended. Minutes are the talk that really happened (owner, 2026-12-03; ADR 0035
 * addendum): the browser's own count of the person's speech and of the skyling's voice played, held inside bounds the server works out
 * itself (`talkSecondsToCount`: our clock above, the service's audio tokens and the lines saved to the chat below). With no usable report
 * the whole hold counts, as before. The rest of the hold goes back. Whatever the browser reported (token counts) is kept but marked as
 * the browser's. The call's session stops taking tool calls once it has ended. A repeat finds nothing held and changes nothing.
 */
export async function settleVoiceUsage(
  userId: string,
  conversationId: string,
  browser: { inputTokens?: number; outputTokens?: number; cachedInputTokens?: number; error?: boolean; report?: TalkReport; detail?: VoiceTokenDetail },
  now = new Date(),
  graceSeconds = 60,
  db: Database = getDb(),
) {
  return withUser(
    userId,
    async (s) => {
      const [held] = await s.tx
        .select()
        .from(aiUsage)
        .where(and(eq(aiUsage.userId, userId), eq(aiUsage.feature, "voice"), eq(aiUsage.state, "held"), eq(aiUsage.conversationId, conversationId)))
        .orderBy(desc(aiUsage.createdAt))
        .limit(1)
        .for("update");
      if (!held) return null;
      const elapsed = Math.max(0, Math.round((now.getTime() - held.createdAt.getTime()) / 1000));
      const reserved = held.seconds ?? elapsed;
      // What the call saved to the chat while it ran: the server wrote these rows, so the browser can't hide them.
      const lines = await s.tx
        .select({ content: messages.content })
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, conversationId),
            eq(messages.userId, userId),
            inArray(messages.role, ["user", "assistant"]),
            gte(messages.createdAt, held.createdAt),
          ),
        );
      const savedWords = lines.reduce((n, l) => n + wordCount(l.content ?? ""), 0);
      // Defence in depth (no migration: the caller clamps what ai_settle is told to add): never above the hold.
      const seconds = Math.min(reserved, talkSecondsToCount({ heldSeconds: reserved, elapsedSeconds: elapsed, report: browser.report ?? null, savedWords }));
      const reported = browser.inputTokens != null || browser.outputTokens != null;
      // The cost, from the usage the page relayed and the person's speech minutes (never more than the talk counted), at the configured
      // prices. Unknown (no prices, another model, no usage) stays null; the hold's estimate then stays counted.
      const speechSeconds = Math.min(seconds, Math.ceil((whole0(browser.report?.userMs) ?? 0) / 1000));
      // Only usage the page really relayed counts, and only inside what the call could physically have produced (voice-price.ts).
      const priced =
        browser.error || !reported
          ? null
          : voiceCostMicros({ realtimeModel: held.model, transcribeModel: TRANSCRIBE_MODEL, detail: browser.detail, speechSeconds });
      const cost = boundedVoiceCost({ cost: priced, detail: browser.detail, callSeconds: elapsed, heldSeconds: reserved, estimateMicros: held.countedMicros });
      await s.tx
        .update(aiUsage)
        .set({
          state: browser.error ? "failed" : "settled",
          settledAt: now,
          seconds,
          usageFrom: reported ? "browser" : "server_clock",
          inputTokens: reported ? (browser.inputTokens ?? null) : null,
          cachedInputTokens: reported ? (browser.cachedInputTokens ?? null) : null,
          outputTokens: reported ? (browser.outputTokens ?? null) : null,
          costMicros: cost,
          priceKey: cost == null ? null : (held.model ?? null),
          countedMicros: cost ?? held.countedMicros,
        })
        .where(eq(aiUsage.id, held.id));
      // the call is over: its session takes no more tool calls (the same client secret can't keep acting on their data)
      if (held.holdId)
        await s.tx
          .update(voiceSessions)
          .set({ expiresAt: now })
          .where(and(eq(voiceSessions.id, held.holdId), eq(voiceSessions.userId, userId)));
      return { id: held.id, seconds, holdId: held.holdId, cost, model: held.model, failed: !!browser.error };
    },
    db,
  ).then(async (done) => {
    // The hold becomes "used" at the talk counted; the rest goes back. A hold that already expired was counted in full and stays so.
    if (done?.holdId)
      await settleBudget(done.holdId, { seconds: done.seconds, micros: done.cost }, db).catch((e) =>
        console.error("[ai-budget] settle", e instanceof Error ? e.name : typeof e),
      );
    // The call counted for the voice comparison on the Admin page: numbers per day and model, no person (voice-stats.ts).
    if (done) await countVoiceCall(db, { model: done.model, seconds: done.seconds, cost: done.cost, failed: done.failed });
    return done && { id: done.id, seconds: done.seconds };
  });
}
