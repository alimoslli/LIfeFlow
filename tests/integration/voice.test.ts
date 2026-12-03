import { afterAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type OpenAI from "openai";
import { closeDb } from "@/server/db/client";
import { jarvisRuns, voiceSessions } from "@/server/db/schema";
import { listMessages } from "@/server/jarvis/conversations";
import { REPLY_SHAPE, instructionSection } from "@/server/jarvis/prompt";
import {
  VOICE_BUDGET,
  VOICE_RULES,
  VOICE_TOOLS,
  buildVoiceSession,
  recordVoiceRun,
  relayVoiceTool,
  saveVoiceTranscript,
  startVoiceSession,
} from "@/server/jarvis/voice";
import { listTasks } from "@/server/services/tasks";
import { listPersonalGoals } from "@/server/services/personal-goals";
import { listActiveMemories } from "@/server/services/memory";
import type { SessionUser } from "@/server/auth/sessions";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

/** `several`: a person who holds more than one call open at once (the demo account has no per-person minutes, so the test can start two calls). */
async function voiceUser(prefs?: SessionUser["preferences"], several = false) {
  const u = await makeUser("Voice Person");
  const session: SessionUser = {
    id: u.user.id,
    email: u.user.email,
    name: u.user.name,
    timezone: TZ,
    accountKind: several ? "demo" : "standard",
    preferences: { aiConsentAt: "2026-01-01T00:00:00.000Z", ...prefs },
  };
  return { ...u, session };
}

function fakeOpenAI() {
  const calls: unknown[] = [];
  const client = {
    realtime: { clientSecrets: { create: async (p: unknown) => (calls.push(p), { value: "ek_test_123", expires_at: 1_900_000_000, session: {} }) } },
  };
  return { client: client as unknown as OpenAI, calls };
}

describe("live voice", () => {
  it("session config carries the user's assistant, voice, spoken-style rules and the same tools as chat", async () => {
    const { session } = await voiceUser({ assistantName: "Nova", assistantVoice: "cedar", assistantStyle: "warm" });
    const v = await buildVoiceSession(session, "home");
    expect(v.voice).toBe("cedar");
    expect(v.instructions).toContain("Your name is Nova.");
    expect(v.instructions).toMatch(/live voice conversation/);
    expect(v.tools.length).toBeGreaterThan(8);
    expect(v.tools.every((t) => t.type === "function" && t.name && t.parameters)).toBe(true);
  });

  it("a voice call is the same skyling as a typed turn: same instructions and person-context, and the call sends them again when it opens", async () => {
    const { session } = await voiceUser({ assistantName: "Nova", assistantStyle: "warm", jarvisTone: "detailed" });
    const v = await buildVoiceSession(session, "home");
    // the persona, the person's context and the reply shape are the typed turn's own (buildContext)
    expect(v.instructions).toContain("Your name is Nova.");
    expect(v.instructions).toContain("You are the user's skyling inside LifeFlow");
    expect(v.instructions).toContain(REPLY_SHAPE);
    expect(v.instructions).toMatch(/same skyling as in the chat/);
    expect(v.instructions).toMatch(/up to about 80 words/);
    expect(v.instructions).not.toMatch(/\bassist you\b/i);
    // the session the service is given AND the one sent again by the call carry the instructions and the tools
    const { client, calls } = fakeOpenAI();
    process.env.OPENAI_API_KEY ||= "sk-test";
    const r = await startVoiceSession(session, "home", client);
    const minted = (calls[0] as { session: { instructions: string; tools: unknown[]; audio: { input: { transcription: { prompt: string } } } } }).session;
    expect(minted.instructions).toContain("You are the user's skyling inside LifeFlow");
    expect(minted.tools.length).toBeGreaterThan(8);
    expect(minted).toMatchObject({ output_modalities: ["audio"], tool_choice: "auto" });
    expect(minted.audio.input.transcription.prompt).toMatch(/return nothing/);
    const again = (r as unknown as { session: { instructions: string; tools: unknown[] } }).session;
    expect(again.instructions).toBe(minted.instructions);
    expect(again.tools).toEqual(minted.tools);
  });

  it("the minted call stays inside the budget and keeps the safety, money and integrity rules (a full chat prompt plus every tool filled the model's context and it answered like a generic chatbot)", async () => {
    const { session } = await voiceUser({ assistantName: "Nova" });
    const { client, calls } = fakeOpenAI();
    process.env.OPENAI_API_KEY ||= "sk-test";
    await startVoiceSession(session, "home", client);
    const minted = (calls[0] as { session: { instructions: string; tools: { name: string; description: string; parameters: unknown }[] } }).session;
    expect(minted.instructions.length).toBeLessThan(VOICE_BUDGET.instructionChars);
    expect(JSON.stringify(minted.tools).length).toBeLessThan(VOICE_BUDGET.toolChars);
    expect(minted.tools.length).toBeLessThanOrEqual(VOICE_BUDGET.tools);
    expect(minted.tools.map((t) => t.name)).toEqual([...VOICE_TOOLS]);
    expect(minted.tools.map((t) => t.name)).not.toContain("load_tools");
    // total input before anyone speaks: about 4 characters a token, and far under the context a call needs for its conversation
    expect((minted.instructions.length + JSON.stringify(minted.tools).length) / 4).toBeLessThan(8_000);
    for (const heading of ["When someone is struggling", "Health questions", "What you are", "Academic integrity", "Safety"]) {
      expect(minted.instructions).toContain(instructionSection(heading));
    }
    expect(minted.instructions).toMatch(/never call yourself an assistant/i);
    expect(minted.instructions).toMatch(/LifeFlow never moves money/);
    expect(minted.instructions).toMatch(/Never claim an action succeeded unless a tool result returned ok: true/);
    expect(minted.instructions).toContain("988");
    expect(minted.instructions).toMatch(/Never name the model, company or provider/);
  });

  it("returns only a short-lived client secret (never the API key) and opens a conversation", async () => {
    const { session, run } = await voiceUser();
    const { client, calls } = fakeOpenAI();
    process.env.OPENAI_API_KEY ||= "sk-test";
    const r = await startVoiceSession(session, "home", client);
    expect(r.clientSecret).toBe("ek_test_123");
    expect(JSON.stringify(r)).not.toContain(process.env.OPENAI_API_KEY);
    const sent = calls[0] as { expires_after: { seconds: number }; session: { type: string; audio: { output: { voice: string } } } };
    expect(sent.expires_after.seconds).toBeLessThanOrEqual(600);
    expect(sent.session).toMatchObject({ type: "realtime", audio: { output: { voice: "marin" } } });
    expect(await run((s) => listMessages(s, r.conversationId))).toEqual([]);
  });

  it("continues the chat it was started from, knowing what was typed, and refuses someone else's chat", async () => {
    const { session } = await voiceUser(undefined, true);
    const { client, calls } = fakeOpenAI();
    process.env.OPENAI_API_KEY ||= "sk-test";
    const first = await startVoiceSession(session, "home", client);
    await saveVoiceTranscript(session, first.conversationId, "user", "I have a shift at Target on Friday");
    await saveVoiceTranscript(session, first.conversationId, "assistant", "Got it, Friday at Target.");
    const again = await startVoiceSession(session, "home", client, first.conversationId);
    expect(again.conversationId).toBe(first.conversationId);
    const instructions = (calls[1] as { session: { instructions: string } }).session.instructions;
    expect(instructions).toContain("# This conversation so far");
    expect(instructions).toContain("User: I have a shift at Target on Friday");
    expect(instructions).toContain("You: Got it, Friday at Target.");

    const other = await voiceUser();
    await expect(startVoiceSession(other.session, "home", client, first.conversationId)).rejects.toThrow(/not found/);
  });

  it("relays tool calls through the normal executor and saves transcript + call record", async () => {
    const { session, run } = await voiceUser();
    const { client } = fakeOpenAI();
    const { conversationId, voiceSessionId } = await startVoiceSession(session, "home", client);
    await saveVoiceTranscript(session, conversationId, "user", "Add a task to buy stamps");
    const r = await relayVoiceTool(session, {
      voiceSessionId,
      conversationId,
      callId: "c1",
      name: "create_tasks",
      arguments: JSON.stringify({ tasks: [{ title: "Buy stamps" }] }),
    });
    expect(r).toMatchObject({ ok: true, summary: "To-do added: Buy stamps" });
    expect((await run((s) => listTasks(s, { status: "open" }))).map((t) => t.title)).toEqual(["Buy stamps"]);
    await saveVoiceTranscript(session, conversationId, "assistant", "Done, I added it.");
    expect((await run((s) => listMessages(s, conversationId))).map((m) => m.role)).toEqual(["user", "tool", "assistant"]);

    // A call only runs the tools it was given: a delete isn't one of them, so nothing is removed.
    const [task] = await run((s) => listTasks(s, { status: "open" }));
    await expect(
      relayVoiceTool(session, { voiceSessionId, conversationId, callId: "c2", name: "delete_task", arguments: JSON.stringify({ id: task.id }) }),
    ).rejects.toThrow(/in the chat/);
    expect(await run((s) => listTasks(s, { status: "open" }))).toHaveLength(1);

    const runId = await recordVoiceRun(session, conversationId, {
      durationMs: 42_000,
      responses: 3,
      toolCalls: 2,
      toolErrors: 0,
      confirmations: 1,
      inputTokens: 900,
      outputTokens: 120,
    });
    const [row] = await run((s) => s.tx.select().from(jarvisRuns).where(eq(jarvisRuns.id, runId)));
    expect(row).toMatchObject({ provider: "openai-realtime", outcome: "ok", toolCalls: 2, confirmations: 1, inputTokens: 900, costMicros: null });
  });

  it("can't use another user's conversation", async () => {
    const a = await voiceUser();
    const b = await voiceUser();
    const { conversationId, voiceSessionId } = await startVoiceSession(a.session, "home", fakeOpenAI().client);
    await expect(relayVoiceTool(b.session, { voiceSessionId, conversationId, callId: "x", name: "list_tasks", arguments: "{}" })).rejects.toThrow(/not found/i);
    await expect(saveVoiceTranscript(b.session, conversationId, "user", "hi")).rejects.toThrow(/not found/i);
  });

  it("refuses a tool call without a live server-issued session of the same user and conversation", async () => {
    const a = await voiceUser(undefined, true);
    const b = await voiceUser();
    const { client } = fakeOpenAI();
    const call = await startVoiceSession(a.session, "home", client);
    const other = await startVoiceSession(a.session, "home", client);
    const args = JSON.stringify({ tasks: [{ title: "Nope" }] });
    const base = { conversationId: call.conversationId, callId: "g1", name: "create_tasks", arguments: args };
    await expect(relayVoiceTool(a.session, { ...base, voiceSessionId: randomUUID() })).rejects.toThrow(/isn't active/);
    // another user's session id, and a session of the same user for a different conversation
    await expect(relayVoiceTool(b.session, { ...base, voiceSessionId: call.voiceSessionId })).rejects.toThrow();
    await expect(relayVoiceTool(a.session, { ...base, voiceSessionId: other.voiceSessionId })).rejects.toThrow(/isn't active/);
    // expired
    await a.run((s) =>
      s.tx
        .update(voiceSessions)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(voiceSessions.id, call.voiceSessionId)),
    );
    await expect(relayVoiceTool(a.session, { ...base, voiceSessionId: call.voiceSessionId })).rejects.toThrow(/isn't active/);
    expect(await a.run((s) => listTasks(s, { status: "open" }))).toHaveLength(0);
  });

  it("applies the plan and AI consent checks to tool calls", async () => {
    const a = await voiceUser();
    const { client } = fakeOpenAI();
    const call = await startVoiceSession(a.session, "home", client);
    const input = { voiceSessionId: call.voiceSessionId, conversationId: call.conversationId, callId: "p1", name: "list_tasks", arguments: "{}" };
    await expect(relayVoiceTool({ ...a.session, preferences: {} }, input)).rejects.toThrow(/help with your data/i);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec");
    vi.stubEnv("STRIPE_PRICE_ID", "price_1");
    vi.stubEnv("APP_URL", "https://lifeflow.test");
    try {
      await expect(relayVoiceTool({ ...a.session, plan: "free" }, input)).rejects.toThrow(/Pro/);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("the static part of every call is byte-identical (so the service's prompt cache hits): the tools, and the instructions up to the person's own context", async () => {
    const a = await voiceUser();
    const b = await voiceUser();
    const x = await buildVoiceSession(a.session, "home", new Date("2026-12-03T15:00:00Z"));
    const y = await buildVoiceSession(b.session, "home", new Date("2026-12-04T09:30:00Z"));
    expect(JSON.stringify(x.tools)).toBe(JSON.stringify(y.tools));
    // everything before the person's context (the rules and the spoken style) is the same text for everyone, every call
    const staticPart = (t: string) => t.slice(0, t.indexOf(VOICE_RULES) + VOICE_RULES.length);
    expect(staticPart(x.instructions)).toBe(staticPart(y.instructions));
    expect(staticPart(x.instructions).length).toBeGreaterThan(4000);
    // the call sends its settings once when it opens and never edits the instructions again, with ONE exception: a call from the Mac app that began
    // without a picture adds coach mode and the pointer (the server's own words, `lookKit`) when its first picture goes in (owner's yes, 2026-12-03)
    const { readFileSync } = await import("node:fs");
    const page = readFileSync("src/components/jarvis/voice-call.tsx", "utf8");
    expect((page.match(/type: "session\.update"/g) ?? []).length).toBe(2);
    expect((page.match(/event_id: "lf-call-look-kit"/g) ?? []).length).toBe(1);
    expect(page).toMatch(/kit\.addendum/);
  });

  it("a repeated call id returns the first result and never runs the tool twice", async () => {
    const a = await voiceUser(undefined, true);
    const { client } = fakeOpenAI();
    const call = await startVoiceSession(a.session, "home", client);
    const input = {
      voiceSessionId: call.voiceSessionId,
      conversationId: call.conversationId,
      callId: "dup",
      name: "create_tasks",
      arguments: JSON.stringify({ tasks: [{ title: "Once" }] }),
    };
    const [x, y] = await Promise.allSettled([relayVoiceTool(a.session, input), relayVoiceTool(a.session, input)]);
    const again = await relayVoiceTool(a.session, input);
    const ok = [x, y].filter((r) => r.status === "fulfilled");
    expect(ok.length).toBeGreaterThanOrEqual(1);
    expect(again).toEqual((ok[0] as PromiseFulfilledResult<unknown>).value);
    expect((await a.run((s) => listTasks(s, { status: "open" }))).map((t) => t.title)).toEqual(["Once"]);
    // the same id in another call is a different tool call
    const next = await startVoiceSession(a.session, "home", client);
    await relayVoiceTool(a.session, { ...input, voiceSessionId: next.voiceSessionId, conversationId: next.conversationId });
    expect(await a.run((s) => listTasks(s, { status: "open" }))).toHaveLength(2);
  });
  it("on a call, a goal can be added and a spoken word correction sticks, through the same tools and tables as the chat", async () => {
    const { session, run } = await voiceUser();
    const { client } = fakeOpenAI();
    const { conversationId, voiceSessionId } = await startVoiceSession(session, "home", client);
    expect(VOICE_TOOLS).toEqual(expect.arrayContaining(["list_personal_goals", "create_personal_goal", "update_personal_goal"]));
    const goal = await relayVoiceTool(session, {
      voiceSessionId,
      conversationId,
      callId: "g1",
      name: "create_personal_goal",
      arguments: JSON.stringify({ title: "Read 12 books", target: 12, unit: "books" }),
    });
    expect(goal).toMatchObject({ ok: true });
    expect((await run((s) => listPersonalGoals(s))).map((g) => g.title)).toEqual(["Read 12 books"]);

    const said = await relayVoiceTool(session, {
      voiceSessionId,
      conversationId,
      callId: "m1",
      name: "save_memory",
      arguments: JSON.stringify({ content: "Says شغل for work, not job.", category: "fact" }),
      userText: "I say شغل for work",
    });
    expect(said).toMatchObject({ ok: true });
    expect((await run((s) => listActiveMemories(s))).map((m) => [m.category, m.content])).toEqual([["instruction", "Says شغل for work, not job."]]);
  });
});
