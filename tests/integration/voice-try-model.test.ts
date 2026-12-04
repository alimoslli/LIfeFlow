import { eq } from "drizzle-orm";
import type OpenAI from "openai";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { aiUsage, users, voiceModelStats } from "@/server/db/schema";
import { withUser } from "@/server/db/with-user";
import { startVoiceSession } from "@/server/jarvis/voice";
import { settleVoiceUsage } from "@/server/services/ai-usage";
import { voiceModels } from "@/server/services/admin";
import { setVoiceTry } from "@/server/services/voice-model";
import { makeUser, TZ } from "../helpers";

// Made-up prices (not a provider's), set through a mocked environment. Only an injected fake voice service is used: nothing real is called.
const prices = vi.hoisted(() => ({ values: {} as Record<string, unknown> }));
vi.mock("@/server/env", async (orig) => {
  const real = (await orig()) as { env: () => Record<string, unknown> };
  return { ...real, env: () => ({ ...real.env(), ...prices.values }) };
});

const BASE = {
  OPENAI_REALTIME_MODEL: "rt-main",
  JARVIS_PRICE_REALTIME_AUDIO_IN_PER_MTOK: 10,
  JARVIS_PRICE_REALTIME_AUDIO_OUT_PER_MTOK: 20,
  JARVIS_PRICE_REALTIME_TEXT_IN_PER_MTOK: 4,
  JARVIS_PRICE_REALTIME_TEXT_OUT_PER_MTOK: 16,
  JARVIS_PRICE_TRANSCRIBE_PER_MIN: 0.003,
};
const TRY = {
  ...BASE,
  OPENAI_REALTIME_MODEL_TRY: "rt-light",
  JARVIS_PRICE_REALTIME_TRY_AUDIO_IN_PER_MTOK: 1,
  JARVIS_PRICE_REALTIME_TRY_AUDIO_OUT_PER_MTOK: 2,
  JARVIS_PRICE_REALTIME_TRY_TEXT_IN_PER_MTOK: 0.4,
  JARVIS_PRICE_REALTIME_TRY_TEXT_OUT_PER_MTOK: 1.6,
};

afterAll(closeDb);
beforeEach(() => {
  prices.values = {};
});

const used: string[] = [];
const seen: { model?: unknown }[] = [];
const fakeOpenAI = () =>
  ({
    realtime: {
      clientSecrets: {
        create: async (p: { session: { model?: unknown } }) => {
          seen.push({ model: p.session.model });
          return { value: "ek_test", expires_at: 1_900_000_000, session: {} };
        },
      },
    },
  }) as unknown as OpenAI;
const ledger = (userId: string) => withUser(userId, (s) => s.tx.select().from(aiUsage).where(eq(aiUsage.userId, userId)));

async function person(admin: boolean, voiceTry: boolean) {
  const u = await makeUser("Caller");
  if (admin) {
    used.push(u.user.email);
    process.env.ADMIN_EMAILS = [...used].join(",");
  }
  const preferences = { aiConsentAt: "2026-01-01T00:00:00.000Z", ...(voiceTry && { jarvis: { voiceTry: true } }) };
  await getDb().update(users).set({ preferences }).where(eq(users.id, u.user.id));
  const session: SessionUser = { id: u.user.id, email: u.user.email, name: u.user.name, timezone: TZ, accountKind: "standard", preferences };
  process.env.OPENAI_API_KEY ||= "sk-test";
  return session;
}

describe("the lighter voice model under test", () => {
  it("a non-admin with the preference forged still gets the main model", async () => {
    prices.values = TRY;
    const s = await person(false, true);
    const call = await startVoiceSession(s, "home", fakeOpenAI());
    expect(call.model).toBe("rt-main");
    expect(seen.at(-1)?.model).toBe("rt-main");
    expect((await ledger(s.id))[0].model).toBe("rt-main");
  });

  it("a non-admin can't turn it on", async () => {
    prices.values = TRY;
    const s = await person(false, false);
    await expect(setVoiceTry(getDb(), s, true, { ...TRY } as never)).rejects.toThrow();
    const [row] = await getDb().select().from(users).where(eq(users.id, s.id));
    expect(row.preferences.jarvis?.voiceTry).toBeUndefined();
  });

  it("an admin with it on gets the try model everywhere, and its own price set", async () => {
    prices.values = TRY;
    const s = await person(true, false);
    await setVoiceTry(getDb(), s, true, { ...TRY } as never);
    const [row] = await getDb().select().from(users).where(eq(users.id, s.id));
    expect(row.preferences.jarvis?.voiceTry).toBe(true);
    const call = await startVoiceSession({ ...s, preferences: row.preferences }, "home", fakeOpenAI());
    expect(call.model).toBe("rt-light");
    expect(seen.at(-1)?.model).toBe("rt-light");
    const [held] = await ledger(s.id);
    expect(held.model).toBe("rt-light");
    expect(held.door).toBe("voice_session");
    // the hold's estimate is the try model's (about a tenth of the main one's audio rates)
    const main = await person(true, false);
    await startVoiceSession(main, "home", fakeOpenAI());
    const [mainHeld] = await ledger(main.id);
    expect(held.countedMicros!).toBeLessThan(mainHeld.countedMicros!);
    // ends: priced by the try set
    await settleVoiceUsage(
      s.id,
      call.conversationId,
      {
        inputTokens: 1500,
        outputTokens: 600,
        report: { userMs: 600_000, skylingMs: 0, outputAudioTokens: 0 },
        detail: { audioIn: 1000, textIn: 500, audioOut: 500, textOut: 100 },
      } as never,
      new Date(Date.now() + 60_000),
    );
    const [r] = await ledger(s.id);
    const speech = (r.seconds ?? 0) / 60;
    expect(r.costMicros).toBe(Math.round(1000 + 200 + 1000 + 160 + speech * 3000));
    expect(r.priceKey).toBe("rt-light");
  });

  it("an admin who never turned it on, or the env unset, is unchanged", async () => {
    prices.values = TRY;
    const off = await person(true, false);
    expect((await startVoiceSession(off, "home", fakeOpenAI())).model).toBe("rt-main");
    prices.values = BASE; // env unset: the preference does nothing and the switch can't be saved
    const on = await person(true, true);
    expect((await startVoiceSession(on, "home", fakeOpenAI())).model).toBe("rt-main");
    await expect(setVoiceTry(getDb(), on, true, { ...BASE } as never)).rejects.toThrow();
  });

  it("the Admin numbers count calls, minutes, cost and errors per model", async () => {
    await getDb().delete(voiceModelStats);
    prices.values = TRY;
    const s = await person(true, false);
    await setVoiceTry(getDb(), s, true, { ...TRY } as never);
    const [row] = await getDb().select().from(users).where(eq(users.id, s.id));
    const live = { ...s, preferences: row.preferences };
    const end = async (error: boolean) => {
      const call = await startVoiceSession(live, "home", fakeOpenAI());
      await settleVoiceUsage(
        s.id,
        call.conversationId,
        {
          error,
          inputTokens: 1500,
          outputTokens: 600,
          report: { userMs: 600_000, skylingMs: 0, outputAudioTokens: 0 },
          detail: { audioIn: 1000, textIn: 500, audioOut: 500, textOut: 100 },
        } as never,
        new Date(Date.now() + 60_000),
      );
    };
    await end(false);
    await end(true);
    const m = (await voiceModels(getDb())).find((x) => x.model === "rt-light")!;
    expect(m.calls).toBe(2);
    expect(m.failed).toBe(1);
    expect(m.talkMinutes).toBeGreaterThan(0);
    expect(m.costDollars).toBeGreaterThan(0);
    expect(m.allPriced).toBe(true); // the one call that ended well was priced
    expect(m.perMinute).toBeGreaterThan(0);
    // a model with no measured cost reads as not measured
    await getDb()
      .insert(voiceModelStats)
      .values({ day: new Date().toISOString().slice(0, 10), model: "rt-unpriced", calls: 1, seconds: 30 });
    const u = (await voiceModels(getDb())).find((x) => x.model === "rt-unpriced")!;
    expect(u.costDollars).toBeNull();
    expect(u.perMinute).toBeNull();
  });
});
