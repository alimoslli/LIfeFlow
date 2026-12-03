import { eq } from "drizzle-orm";
import type OpenAI from "openai";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/server/auth/sessions";
import { todayIn } from "@/lib/dates";
import { closeDb } from "@/server/db/client";
import { aiUsage } from "@/server/db/schema";
import { withUser } from "@/server/db/with-user";
import { recordVoiceRun, startVoiceSession } from "@/server/jarvis/voice";
import { settleVoiceUsage } from "@/server/services/ai-usage";
import { readBudgets } from "@/server/services/ai-budget";
import { AiRefusedError } from "@/server/services/ai-gate";
import { companyKey, companyMonth } from "@/server/services/ai-limits";
import { makeUser, TZ } from "../helpers";

// Made-up prices (not a provider's) set through a mocked environment. Only an injected fake voice service is used: nothing real is called.
const prices = vi.hoisted(() => ({ values: {} as Record<string, unknown> }));
vi.mock("@/server/env", async (orig) => {
  const real = (await orig()) as { env: () => Record<string, unknown> };
  return { ...real, env: () => ({ ...real.env(), ...prices.values }) };
});

const PRICED = {
  OPENAI_REALTIME_MODEL: "rt-test",
  JARVIS_PRICE_REALTIME_AUDIO_IN_PER_MTOK: 10,
  JARVIS_PRICE_REALTIME_AUDIO_OUT_PER_MTOK: 20,
  JARVIS_PRICE_REALTIME_TEXT_IN_PER_MTOK: 4,
  JARVIS_PRICE_REALTIME_TEXT_OUT_PER_MTOK: 16,
  JARVIS_PRICE_TRANSCRIBE_PER_MIN: 0.003,
};

afterAll(closeDb);
beforeEach(() => {
  prices.values = {};
});

const fakeOpenAI = () =>
  ({ realtime: { clientSecrets: { create: async () => ({ value: "ek_test", expires_at: 1_900_000_000, session: {} }) } } }) as unknown as OpenAI;
const ledger = (userId: string) => withUser(userId, (s) => s.tx.select().from(aiUsage).where(eq(aiUsage.userId, userId)));
async function voiceUser() {
  const u = await makeUser("Caller");
  const session: SessionUser = {
    id: u.user.id,
    email: u.user.email,
    name: u.user.name,
    timezone: TZ,
    accountKind: "standard",
    preferences: { aiConsentAt: "2026-01-01T00:00:00.000Z" },
  };
  process.env.OPENAI_API_KEY ||= "sk-test";
  return { ...u, session };
}
// the call ends `secs` seconds after it started on OUR clock, with usage the page relayed
const endAt = (session: SessionUser, call: { conversationId: string }, secs: number, over: Record<string, unknown> = {}) =>
  settleVoiceUsage(
    session.id,
    call.conversationId,
    { inputTokens: 1500, outputTokens: 600, report: stats.talk, detail: stats.tokenDetail, ...over } as never,
    new Date(Date.now() + secs * 1000),
  );
const stats = {
  durationMs: 60_000,
  responses: 2,
  toolCalls: 0,
  toolErrors: 0,
  confirmations: 0,
  inputTokens: 1500,
  outputTokens: 600,
  talk: { userMs: 600_000, skylingMs: 0, outputAudioTokens: 0 },
  tokenDetail: { audioIn: 1000, textIn: 500, audioOut: 500, textOut: 100 },
};

describe("a priced voice call", () => {
  it("with no prices the call is minutes only and its cost stays empty", async () => {
    const { session } = await voiceUser();
    const call = await startVoiceSession(session, "home", fakeOpenAI());
    await recordVoiceRun(session, call.conversationId, stats);
    const [r] = await ledger(session.id);
    expect(r.costMicros).toBeNull();
    expect(r.countedMicros).toBeNull();
  });

  it("with prices the cost is worked out when the call ends, and only the company's dollars count it, never the person's", async () => {
    prices.values = PRICED;
    const { session } = await voiceUser();
    const call = await startVoiceSession(session, "home", fakeOpenAI());
    const [held] = await ledger(session.id);
    expect(held.countedMicros).toBeGreaterThan(0); // the hold's estimate
    const key = `u:${session.id}:${todayIn(TZ).slice(0, 7)}:micros`;
    const dayKey = `u:${session.id}:${todayIn(TZ)}:micros`;
    // the estimate is set aside on the company's counters only, so a long call can't block the person's chat
    expect((await readBudgets([key, dayKey])).get(key)).toEqual({ used: 0, held: 0 });
    expect((await readBudgets([key, dayKey])).get(dayKey)).toEqual({ used: 0, held: 0 });
    const company = companyKey(companyMonth(new Date()), "micros");
    const before = (await readBudgets([company])).get(company)!;
    expect(before.held).toBeGreaterThanOrEqual(held.countedMicros!);
    await endAt(session, call, 60);
    const [r] = await ledger(session.id);
    // the speech counted is what the server accepted of the page's report (bounded by the call's clock)
    const speechMinutes = (r.seconds ?? 0) / 60;
    expect(r.costMicros).toBe(Math.round(10_000 + 2000 + 10_000 + 1600 + speechMinutes * 3000));
    expect(r.priceKey).toBe("rt-test");
    expect(r.countedMicros).toBe(r.costMicros);
    // the person's dollar allowance stays untouched; the company's counter took the real cost in place of the estimate
    expect((await readBudgets([key])).get(key)).toEqual({ used: 0, held: 0 });
    const after = (await readBudgets([company])).get(company)!;
    expect(after.used - before.used).toBe(r.costMicros);
    expect(before.held - after.held).toBeGreaterThanOrEqual(held.countedMicros!);
  });

  it("a forged tokenDetail can't set the cost: out of bounds is unknown, and the estimate stays counted", async () => {
    prices.values = PRICED;
    const { session } = await voiceUser();
    const call = await startVoiceSession(session, "home", fakeOpenAI());
    const [held] = await ledger(session.id);
    const company = companyKey(companyMonth(new Date()), "micros");
    const before = (await readBudgets([company])).get(company)!;
    // ten seconds in, the page claims 100 million audio tokens (thousands of dollars) in one request
    await endAt(session, call, 10, { detail: { audioIn: 100_000_000, audioOut: 100_000_000, textIn: 100_000_000, textOut: 100_000_000 } });
    const [r] = await ledger(session.id);
    expect(r.costMicros).toBeNull();
    expect(r.countedMicros).toBe(held.countedMicros);
    const after = (await readBudgets([company])).get(company)!;
    expect(after.used - before.used).toBeLessThanOrEqual(held.countedMicros!); // never more than the estimate
  });

  it("a cost far above or far below what the call's time could cost is unknown too", async () => {
    prices.values = PRICED;
    const a = await voiceUser();
    const callA = await startVoiceSession(a.session, "home", fakeOpenAI());
    // inside the physical bounds for 600 s but far above the estimate for 5 s of clock
    await endAt(a.session, callA, 5, { detail: { audioIn: 100_000, audioOut: 8000, textIn: 100_000, textOut: 5000 } });
    expect((await ledger(a.session.id))[0].costMicros).toBeNull();
    const b = await voiceUser();
    const callB = await startVoiceSession(b.session, "home", fakeOpenAI());
    // near zero after 5 minutes of clock: not believed, the estimate stays counted
    await endAt(b.session, callB, 300, { detail: { audioIn: 1, textIn: 1, audioOut: 1, textOut: 1 }, report: { userMs: 300_000, skylingMs: 0 } });
    const [rb] = await ledger(b.session.id);
    expect(rb.costMicros).toBeNull();
    expect(rb.countedMicros).toBeGreaterThan(0);
  });

  it("an empty or all-zero detail, or a detail with no usage relayed, gives no cost", async () => {
    prices.values = PRICED;
    const a = await voiceUser();
    const callA = await startVoiceSession(a.session, "home", fakeOpenAI());
    await endAt(a.session, callA, 60, { detail: {} });
    expect((await ledger(a.session.id))[0].costMicros).toBeNull();
    const b = await voiceUser();
    const callB = await startVoiceSession(b.session, "home", fakeOpenAI());
    await endAt(b.session, callB, 60, { detail: { audioIn: 0, textIn: 0, audioOut: 0, textOut: 0 } });
    expect((await ledger(b.session.id))[0].costMicros).toBeNull();
    const c = await voiceUser();
    const callC = await startVoiceSession(c.session, "home", fakeOpenAI());
    await endAt(c.session, callC, 60, { inputTokens: undefined, outputTokens: undefined }); // a detail but no usage relayed
    const [rc] = await ledger(c.session.id);
    expect(rc.costMicros).toBeNull();
    expect(rc.countedMicros).not.toBeNull();
  });

  it("a call whose model isn't the one priced has no cost", async () => {
    prices.values = { ...PRICED, JARVIS_PRICE_REALTIME_MODEL: "another" };
    const { session } = await voiceUser();
    const call = await startVoiceSession(session, "home", fakeOpenAI());
    await recordVoiceRun(session, call.conversationId, stats);
    expect((await ledger(session.id))[0].costMicros).toBeNull();
  });

  it("a priced call that reports no usage keeps cost empty and the estimate counted", async () => {
    prices.values = PRICED;
    const { session } = await voiceUser();
    const call = await startVoiceSession(session, "home", fakeOpenAI());
    const [held] = await ledger(session.id);
    await recordVoiceRun(session, call.conversationId, { durationMs: 1000, responses: 0, toolCalls: 0, toolErrors: 0, confirmations: 0 });
    const [r] = await ledger(session.id);
    expect(r.costMicros).toBeNull();
    expect(r.countedMicros).toBe(held.countedMicros);
  });

  it("a dollar cap blocks a call whose estimate would pass it, with the usual words", async () => {
    // the company's day ceiling is far below what a call could cost at these prices
    prices.values = { ...PRICED, AI_GLOBAL_DAY_DOLLARS: 0.001, AI_GLOBAL_MONTH_DOLLARS: 0.001 };
    const { session } = await voiceUser();
    const refused = await startVoiceSession(session, "home", fakeOpenAI()).catch((e) => e);
    expect(refused).toBeInstanceOf(AiRefusedError);
    expect(String(refused.message)).not.toMatch(/token|model|setting|dollar/i);
    expect(await ledger(session.id)).toHaveLength(0);
  });
});
