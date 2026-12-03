import { eq } from "drizzle-orm";
import type OpenAI from "openai";
import { afterAll, describe, expect, it } from "vitest";
import { SCREEN_COACH } from "@/lib/integrity";
import { LOOK_TOOL, POINT_TOOL } from "@/lib/screen-point";
import type { SessionUser } from "@/server/auth/sessions";
import { closeDb } from "@/server/db/client";
import { aiUsage, messages } from "@/server/db/schema";
import { withUser } from "@/server/db/with-user";
import {
  DESKTOP_LOOK_RULES,
  DESKTOP_POINT_RULES,
  VOICE_BUDGET,
  VOICE_DESKTOP_LOOK_BUDGET,
  VOICE_TOOLS,
  relayVoiceTool,
  startVoiceSession,
} from "@/server/jarvis/voice";
import { settleVoiceUsage } from "@/server/services/ai-usage";
import { takeLook } from "@/server/services/screen";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

async function person() {
  const u = await makeUser("Looker Now");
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
const fake = () => {
  const calls: { session: { instructions: string; tools: { name: string }[] } }[] = [];
  const client = {
    realtime: {
      clientSecrets: {
        create: async (p: unknown) => (calls.push(p as (typeof calls)[number]), { value: "ek_test", expires_at: 1_900_000_000, session: {} }),
      },
    },
  } as unknown as OpenAI;
  return { client, calls };
};
const ledger = (userId: string) => withUser(userId, (s) => s.tx.select().from(aiUsage).where(eq(aiUsage.userId, userId)));
const callOf = (c: Awaited<ReturnType<typeof startVoiceSession>>, name: string, id: string) => ({
  voiceSessionId: c.voiceSessionId,
  conversationId: c.conversationId,
  callId: id,
  name,
  arguments: "{}",
  userText: "Look at my screen",
});

describe("a call from the Mac app may look when asked", () => {
  it("is offered the look tool (and the rule for it) and nothing else new; a call from anywhere else carries not one more word", async () => {
    const { session } = await person();
    const plain = fake();
    const p = await startVoiceSession(session, "home", plain.client);
    await settleVoiceUsage(session.id, p.conversationId, { report: { userMs: 0, skylingMs: 0 } });
    const mac = fake();
    const m = await startVoiceSession(session, "home", mac.client, undefined, { desktop: true });
    const names = mac.calls[0].session.tools.map((t) => t.name);
    expect(plain.calls[0].session.tools.map((t) => t.name)).toEqual([...VOICE_TOOLS]);
    expect(names).toEqual([...VOICE_TOOLS, LOOK_TOOL]);
    expect(mac.calls[0].session.instructions).toContain(DESKTOP_LOOK_RULES);
    expect(plain.calls[0].session.instructions).not.toContain(DESKTOP_LOOK_RULES);
    // no picture yet: not coach mode, not the pointer; both come with the first picture, from the server
    expect(mac.calls[0].session.instructions).not.toContain(SCREEN_COACH);
    expect(names).not.toContain(POINT_TOOL);
    const kit = (m as unknown as { lookKit: { addendum: string; tools: { name: string }[] } }).lookKit;
    expect(kit.addendum).toContain(SCREEN_COACH);
    expect(kit.addendum).toContain(DESKTOP_POINT_RULES);
    expect(kit.tools.map((t) => t.name)).toEqual([...VOICE_TOOLS, LOOK_TOOL, POINT_TOOL]);
    expect((p as unknown as { lookKit?: unknown }).lookKit).toBeUndefined();
    // the desktop pieces are short
    expect(DESKTOP_LOOK_RULES.length + DESKTOP_POINT_RULES.length).toBeLessThan(1200);
    // a Mac call with no picture yet has its own small allowance; the plain call is untouched
    const tokensOf = (c: { session: { instructions: string; tools: unknown[] } }) =>
      (c.session.instructions.length + JSON.stringify(c.session.tools).length) / 4;
    expect(tokensOf(mac.calls[0]) - tokensOf(plain.calls[0])).toBeLessThan(400);
    expect(tokensOf(mac.calls[0])).toBeLessThan(VOICE_DESKTOP_LOOK_BUDGET.noPicture);
    expect(JSON.stringify(mac.calls[0].session.tools).length).toBeLessThan(VOICE_BUDGET.toolChars);
  });

  it("a call that starts with a look is coach mode and has the pointer from the first word, and still stays inside the call's budget", async () => {
    const { session } = await person();
    const { client, calls } = fake();
    const c = await startVoiceSession(session, "home", client, undefined, { look: true, desktop: true });
    const s = calls[0].session;
    expect(s.instructions).toContain(SCREEN_COACH);
    expect(s.instructions).toContain(DESKTOP_POINT_RULES);
    expect(s.tools.map((t) => t.name)).toEqual([...VOICE_TOOLS, LOOK_TOOL, POINT_TOOL]);
    expect((c as unknown as { lookKit?: unknown }).lookKit).toBeUndefined();
    // the whole call still leaves the model its room (a Mac call with a picture has its own, documented, budget)
    expect((s.instructions.length + JSON.stringify(s.tools).length) / 4).toBeLessThan(VOICE_DESKTOP_LOOK_BUDGET.inputTokens);
  });

  it("counts one look per ask, leaves one numbers-only row each, and keeps no message and no picture", async () => {
    const { session } = await person();
    const c = await startVoiceSession(session, "home", fake().client, undefined, { desktop: true });
    const r = await relayVoiceTool(session, callOf(c, LOOK_TOOL, "look-1"));
    expect(r.ok).toBe(true);
    // a repeat of the same call id is the first result, never a second look
    await relayVoiceTool(session, callOf(c, LOOK_TOOL, "look-1"));
    await relayVoiceTool(session, callOf(c, LOOK_TOOL, "look-2"));
    const looks = (await ledger(session.id)).filter((x) => x.feature === "screen");
    expect(looks).toHaveLength(2);
    expect(looks[0]).toMatchObject({ door: "screen", provider: "openai-realtime", costMicros: null, inputTokens: null, outputTokens: null });
    const saved = await withUser(session.id, (s) => s.tx.select().from(messages).where(eq(messages.conversationId, c.conversationId)));
    expect(saved).toHaveLength(0);
  });

  it("refuses the 21st look in plain words, says nothing about a model or a setting, and gives the model nothing to look at", async () => {
    const { session } = await person();
    const c = await startVoiceSession(session, "home", fake().client, undefined, { desktop: true });
    for (let i = 0; i < 20; i++) await takeLook(session);
    const e = await relayVoiceTool(session, callOf(c, LOOK_TOOL, "look-21")).catch((x) => x);
    expect(e).toBeInstanceOf(Error);
    expect((e as Error).message).toBe("You've used today's 20 looks at your screen. They open up again tomorrow. Everything else keeps working.");
    expect((e as Error).message).not.toMatch(/model|token|setting/i);
    // the refused ask can be tried again tomorrow: its claim was given back
    await expect(relayVoiceTool(session, callOf(c, LOOK_TOOL, "look-21"))).rejects.toThrow(/20 looks/);
  });

  it("the server refuses a look the person did not ask for, before anything is counted", async () => {
    const { session } = await person();
    const c = await startVoiceSession(session, "home", fake().client, undefined, { desktop: true });
    const e = await relayVoiceTool(session, { ...callOf(c, LOOK_TOOL, "unasked"), userText: "Add a to-do called Call the dentist." }).catch((x) => x);
    expect((e as Error).message).toMatch(/haven't asked you to look/);
    await expect(relayVoiceTool(session, { ...callOf(c, LOOK_TOOL, "none"), userText: undefined })).rejects.toThrow(/haven't asked/);
    expect((await ledger(session.id)).filter((x) => x.feature === "screen")).toHaveLength(0);
    // the same call id can still be used once they do ask
    expect((await relayVoiceTool(session, callOf(c, LOOK_TOOL, "unasked"))).ok).toBe(true);
  });

  it("is refused in a call that was never given the look (a plain call, or the pointer, which never reaches the server)", async () => {
    const { session } = await person();
    const c = await startVoiceSession(session, "home", fake().client);
    await expect(relayVoiceTool(session, callOf(c, LOOK_TOOL, "x"))).rejects.toThrow(/isn't something I can do/);
    const mac = await startVoiceSession((await person()).session, "home", fake().client, undefined, { desktop: true });
    await expect(relayVoiceTool(session, callOf(mac, POINT_TOOL, "y"))).rejects.toThrow();
  });
});
