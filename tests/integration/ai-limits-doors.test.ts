import { eq } from "drizzle-orm";
import OpenAI from "openai";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/server/auth/sessions";
import { todayIn } from "@/lib/dates";
import { closeDb } from "@/server/db/client";
import { transactions } from "@/server/db/schema";
import { searchWeb, WebSearchError } from "@/server/integrations/web-search";
import { saveVoiceTranscript, startVoiceSession, VOICE_REPLY_TOKEN_CAP } from "@/server/jarvis/voice";
import { settleVoiceUsage } from "@/server/services/ai-usage";
import { readBudgets, reserveBudget, settleBudget } from "@/server/services/ai-budget";
import { AiRefusedError } from "@/server/services/ai-gate";
import { createManualAccount } from "@/server/services/finance/accounts";
import { openAiTidy, tidyTransactions } from "@/server/services/finance/tidy";
import { createTransaction } from "@/server/services/finance/transactions";
import { processDocument } from "@/server/services/inbox";
import { extractDocument } from "@/server/services/inbox/extract";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

// Every client here is a fake: a counter that answers nothing. Nothing can reach a real provider.
const day = () => todayIn(TZ);
const month = () => day().slice(0, 7);
async function fillUp(userId: string, period: string, what: string, amount: number, kind: "count" | "seconds" = "count") {
  const r = await reserveBudget([{ key: `u:${userId}:${period}:${what}`, kind, amount, limit: null }], 60);
  if (!r.ok || !r.holdId) throw new Error("could not fill the counter");
  await settleBudget(r.holdId, { seconds: amount });
}
const fakeFetchClient = () => {
  const calls = { n: 0 };
  const client = new OpenAI({
    apiKey: "sk",
    baseURL: "http://fake.invalid/v1",
    maxRetries: 0,
    fetch: (async () => {
      calls.n++;
      return new Response("{}", { status: 500 });
    }) as typeof fetch,
  });
  return { client, calls };
};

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
const fakeRealtime = () => {
  const calls = { n: 0 };
  const client = {
    realtime: { clientSecrets: { create: async () => (calls.n++, { value: "ek", expires_at: 1_900_000_000, session: {} }) } },
  } as unknown as OpenAI;
  return { client, calls };
};

describe("voice is limited by minutes of talk on the server", () => {
  it("10 minutes a day: a call asks for what is left, and a call that would find nothing left is refused before anything is created", async () => {
    const { session } = await voiceUser();
    const { client, calls } = fakeRealtime();
    const first = await startVoiceSession(session, "home", client);
    expect(first.maxSeconds).toBe(600); // one call may run up to 10 minutes
    // the first call's 10 minutes are set aside, so a second one at the same time has none left today
    await expect(startVoiceSession(session, "home", client)).rejects.toBeInstanceOf(AiRefusedError);
    expect(calls.n).toBe(1);
    await expect(startVoiceSession(session, "home", client)).rejects.toThrow(/You've used today's 10 minutes of talking.*everyone gets 10 a day/);
  });

  it("30 minutes a month says the date it opens; a call near the end gets only what is left", async () => {
    const a = await voiceUser();
    await fillUp(a.session.id, month(), "vsecs", 1800, "seconds");
    const { client, calls } = fakeRealtime();
    await expect(startVoiceSession(a.session, "home", client)).rejects.toThrow(/30 minutes of talking.*More open up on [A-Z][a-z]+ 1\./);
    const b = await voiceUser();
    await fillUp(b.session.id, month(), "vsecs", 1700, "seconds"); // 100 seconds left this month
    const call = await startVoiceSession(b.session, "home", client);
    expect(call.maxSeconds).toBe(100);
    expect(calls.n).toBe(1);
  });

  it("no limit counts calls: five short calls in a row are all allowed", async () => {
    const { session } = await voiceUser();
    const { client } = fakeRealtime();
    const { recordVoiceRun } = await import("@/server/jarvis/voice");
    for (let i = 0; i < 5; i++) {
      const call = await startVoiceSession(session, "home", client);
      await recordVoiceRun(session, call.conversationId, {
        durationMs: 1000,
        responses: 0,
        toolCalls: 0,
        toolErrors: 0,
        confirmations: 0,
        talk: { userMs: 0, skylingMs: 0 },
      });
    }
  });

  it("with no talk report, the call counts as long as it could have run (nothing is guessed in the person's favour)", async () => {
    const { session } = await voiceUser();
    const { client } = fakeRealtime();
    const call = await startVoiceSession(session, "home", client);
    const { recordVoiceRun } = await import("@/server/jarvis/voice");
    const key = `u:${session.id}:${month()}:vsecs`;
    expect((await readBudgets([key])).get(key)).toEqual({ used: 0, held: call.maxSeconds });
    await recordVoiceRun(session, call.conversationId, { durationMs: 99_999_999, responses: 1, toolCalls: 0, toolErrors: 0, confirmations: 0 });
    const after = (await readBudgets([key])).get(key)!;
    expect(after.held).toBe(0);
    expect(after.used).toBe(call.maxSeconds);
  });

  it("settles at the talk measured, in the day's and the month's minutes, and gives the rest back", async () => {
    const { session } = await voiceUser();
    const { client } = fakeRealtime();
    const call = await startVoiceSession(session, "home", client);
    const keys = [`u:${session.id}:${day()}:vsecs`, `u:${session.id}:${month()}:vsecs`];
    // five minutes in, the page says 40 s of speech and 50 s of the skyling's voice, and the service reported 900 audio tokens (45 s);
    // the call saved a few lines, so the report is believed (and 90 s is above the 25% floor of 75 s)
    await saveVoiceTranscript(session, call.conversationId, "user", "what is due this week");
    await saveVoiceTranscript(session, call.conversationId, "assistant", "Two things are due, a lab report and a quiz.");
    const done = await settleVoiceUsage(
      session.id,
      call.conversationId,
      { error: false, report: { userMs: 40_000, skylingMs: 50_000, outputAudioTokens: 900 } },
      new Date(Date.now() + 300_000),
    );
    expect(done?.seconds).toBe(90);
    for (const k of keys) expect((await readBudgets([k])).get(k)).toEqual({ used: 90, held: 0 });
  });

  it("a hand-made report can't charge more than the clock or less than the speech the service and the chat prove", async () => {
    const { session } = await voiceUser();
    const { client } = fakeRealtime();
    const key = `u:${session.id}:${month()}:vsecs`;
    // more than the clock: 2.5 minutes in, claims an hour
    const a = await startVoiceSession(session, "home", client);
    const big = await settleVoiceUsage(session.id, a.conversationId, { report: { userMs: 3_600_000, skylingMs: 0 } }, new Date(Date.now() + 150_000));
    expect(big?.seconds).toBe(150);
    // less than the audio the service reported (1,200 audio tokens, 60 s): the report isn't believed, the whole clock counts
    const b = await startVoiceSession(session, "home", client);
    const tokens = await settleVoiceUsage(
      session.id,
      b.conversationId,
      { report: { userMs: 0, skylingMs: 0, outputAudioTokens: 1200 } },
      new Date(Date.now() + 150_000),
    );
    expect(tokens?.seconds).toBe(150);
    // less than the lines the call saved (160 spoken words, at least 40 s at the fastest pace): the whole clock counts

    const c = await startVoiceSession(session, "home", client);
    await saveVoiceTranscript(session, c.conversationId, "assistant", Array.from({ length: 160 }, () => "word").join(" "));
    const words = await settleVoiceUsage(session.id, c.conversationId, { report: { userMs: 0, skylingMs: 0 } }, new Date(Date.now() + 150_000));
    expect(words?.seconds).toBe(150);
    expect((await readBudgets([key])).get(key)).toEqual({ used: 150 * 3, held: 0 });
  });

  it("a call that has ended takes no more tool calls", async () => {
    const { session } = await voiceUser();
    const { client } = fakeRealtime();
    const call = await startVoiceSession(session, "home", client);
    await settleVoiceUsage(session.id, call.conversationId, { report: { userMs: 0, skylingMs: 0 } });
    const { relayVoiceTool } = await import("@/server/jarvis/voice");
    await expect(
      relayVoiceTool(
        { ...session, plan: "pro" },
        { voiceSessionId: call.voiceSessionId, conversationId: call.conversationId, callId: "c1", name: "list_tasks", arguments: "{}" },
      ),
    ).rejects.toThrow(/isn't active any more/);
  });

  it("each call is capped on how long one spoken answer may run", async () => {
    const { session } = await voiceUser();
    const sent: { session: Record<string, unknown> }[] = [];
    const client = {
      realtime: {
        clientSecrets: { create: async (b: { session: Record<string, unknown> }) => (sent.push(b), { value: "ek", expires_at: 1_900_000_000, session: {} }) },
      },
    } as unknown as OpenAI;
    await startVoiceSession(session, "home", client);
    expect(sent[0].session.max_output_tokens).toBe(VOICE_REPLY_TOKEN_CAP);
    expect(VOICE_REPLY_TOKEN_CAP).toBeGreaterThanOrEqual(1500);
    expect(VOICE_REPLY_TOKEN_CAP).toBeLessThanOrEqual(2500);
  });

  it("a call whose voice service refuses to create it gives its minutes back", async () => {
    const { session } = await voiceUser();
    const bad = { realtime: { clientSecrets: { create: async () => Promise.reject(Object.assign(new Error("no"), { status: 500 })) } } } as unknown as OpenAI;
    await expect(startVoiceSession(session, "home", bad)).rejects.toThrow();
    const key = `u:${session.id}:${month()}:vsecs`;
    expect((await readBudgets([key])).get(key)).toEqual({ used: 0, held: 0 });
  });
});

describe("web search is limited, and a refused search never reaches the provider", () => {
  it("60 a month while prices aren't set", async () => {
    const u = await makeUser();
    await fillUp(u.user.id, month(), "searches", 60);
    const { client, calls } = fakeFetchClient();
    const err = await searchWeb("anything", { userId: u.user.id, door: "chat_tool" }, { search: { client, model: "m" } }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(WebSearchError);
    expect((err as Error).message).toBe("Live web search isn't available right now.");
    expect(calls.n).toBe(0);
  });

  it("a search under the limit goes through and counts one", async () => {
    const u = await makeUser();
    const { client, calls } = fakeFetchClient();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await searchWeb("anything", { userId: u.user.id, door: "chat_tool" }, { search: { client, model: "m" } }).catch(() => undefined);
    log.mockRestore();
    expect(calls.n).toBe(1); // reached the (fake) provider, which refused with 500: nothing billed, so nothing counted
    const { readBudgets } = await import("@/server/services/ai-budget");
    const key = `u:${u.user.id}:${month()}:searches`;
    expect((await readBudgets([key])).get(key)).toEqual({ used: 0, held: 0 });
  });
});

describe("documents are limited: saved, not read, and said plainly", () => {
  it("200 a month while prices aren't set", async () => {
    const u = await makeUser();
    await fillUp(u.user.id, month(), "docs", 200);
    const { client, calls } = fakeFetchClient();
    await expect(extractDocument({ text: "x", files: [], today: day() }, { userId: u.user.id, door: "upload" }, { client, model: "m" })).rejects.toThrow(
      /Saved, but not read yet: this month's skyling allowance is used up\. It opens up again on [A-Z][a-z]+ 1\./,
    );
    expect(calls.n).toBe(0);
  });

  it("the inbox row is kept, marked failed, with that reason", async () => {
    const u = await makeUser();
    await fillUp(u.user.id, month(), "docs", 200);
    const { client } = fakeFetchClient();
    const row = await u.run((s) =>
      processDocument(s, TZ, day(), { channel: "upload", subject: "Bill", text: "x", files: [] }, (i, ctx) => extractDocument(i, ctx!, { client, model: "m" })),
    );
    expect(row.status).toBe("failed");
    expect(row.reason).toMatch(/Saved, but not read yet/);
  });
});

describe("tidying is limited: the rules still run and the AI part waits", () => {
  it("10 runs a day: the AI is not called, the rows stay marked for a later run, and they are asked about later", async () => {
    const u = await makeUser();
    await fillUp(u.user.id, day(), "tidy", 10);
    const acct = await u.run((s) => createManualAccount(s, { name: "Checking", type: "depository", subtype: "checking", currentBalanceCents: 100000 }));
    await u.run((s) =>
      createTransaction(s, { accountId: acct.id, date: "2026-11-03", description: "ZXQ HOLDINGS 88213 LLC", amountCents: -1800 }, "import", "t:zxq"),
    );
    await u.run((s) => s.tx.update(transactions).set({ merchantName: null, categoryId: null }).where(eq(transactions.userId, s.userId)));
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", fetchSpy);
    process.env.OPENAI_API_KEY ||= "sk-test";
    try {
      const llm = openAiTidy({ userId: u.user.id, door: "plaid_sync" });
      expect(llm).not.toBeNull();
      await u.run((s) => tidyTransactions(s, { llm }));
    } finally {
      vi.unstubAllGlobals();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    const [row] = await u.run((s) => s.tx.select({ pending: transactions.tidyAiPending }).from(transactions).where(eq(transactions.userId, s.userId)));
    expect(row.pending).toBe(true);
  });
});

it("a different person's allowance is not affected", async () => {
  const a = await makeUser();
  const b = await makeUser();
  await fillUp(a.user.id, month(), "searches", 60);
  const { client, calls } = fakeFetchClient();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  await searchWeb("x", { userId: a.user.id, door: "chat_tool" }, { search: { client, model: "m" } }).catch(() => undefined);
  expect(calls.n).toBe(0); // a is at the limit
  await searchWeb("x", { userId: b.user.id, door: "chat_tool" }, { search: { client, model: "m" } }).catch(() => undefined);
  log.mockRestore();
  expect(calls.n).toBe(1); // b is not
});

describe("tidying degrades on any allowance-check failure, not only a refusal", () => {
  it("a check that can't run leaves the AI part out, the rows pending, and the provider untouched", async () => {
    const u = await makeUser();
    const acct = await u.run((s) => createManualAccount(s, { name: "Checking", type: "depository", subtype: "checking", currentBalanceCents: 100000 }));
    await u.run((s) =>
      createTransaction(s, { accountId: acct.id, date: "2026-11-03", description: "QWV HOLDINGS 5521 LLC", amountCents: -1200 }, "import", "t:qwv"),
    );
    await u.run((s) => s.tx.update(transactions).set({ merchantName: null, categoryId: null }).where(eq(transactions.userId, s.userId)));
    const fetchSpy = vi.fn(async () => new Response("{}", { status: 500 }));
    vi.stubGlobal("fetch", fetchSpy);
    process.env.OPENAI_API_KEY ||= "sk-test";
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      // a user id that doesn't exist: looking the person up fails, as a database problem would
      const llm = openAiTidy({ userId: "00000000-0000-4000-8000-000000000000", door: "plaid_sync" });
      await u.run((s) => tidyTransactions(s, { llm }));
    } finally {
      log.mockRestore();
      vi.unstubAllGlobals();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    const [row] = await u.run((s) => s.tx.select({ pending: transactions.tidyAiPending }).from(transactions).where(eq(transactions.userId, s.userId)));
    expect(row.pending).toBe(true);
  });
});
