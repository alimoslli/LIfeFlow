import { eq } from "drizzle-orm";
import type OpenAI from "openai";
import { afterAll, describe, expect, it } from "vitest";
import { SCREEN_COACH } from "@/lib/integrity";
import { SEEN_LINE } from "@/lib/screen";
import type { SessionUser } from "@/server/auth/sessions";
import { closeDb } from "@/server/db/client";
import { aiUsage, attachments, messages } from "@/server/db/schema";
import { withUser } from "@/server/db/with-user";
import { runJarvisTurn } from "@/server/jarvis/agent";
import { ScriptedProvider } from "@/server/jarvis/providers/scripted";
import type { ModelProvider, ChatItem, TurnEffort } from "@/server/jarvis/providers/types";
import { startVoiceSession } from "@/server/jarvis/voice";
import { settleVoiceUsage } from "@/server/services/ai-usage";
import { AiRefusedError } from "@/server/services/ai-gate";
import { readSchedulePhoto } from "@/server/services/schedule-photo";
import { screenImage, takeLook } from "@/server/services/screen";
import { makeUser, TZ } from "../helpers";

afterAll(closeDb);

// A tiny real JPEG header is enough: the server checks the format's first bytes, never decodes it.
const JPEG_B64 = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("MADE-UP-SAMPLE-SCREEN-0123456789")]).toString("base64");
const SHOT = `data:image/jpeg;base64,${JPEG_B64}`;

async function lookUser() {
  const u = await makeUser("Looker");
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
const ledger = (userId: string) => withUser(userId, (s) => s.tx.select().from(aiUsage).where(eq(aiUsage.userId, userId)).orderBy(aiUsage.createdAt));

describe("the screen picture that arrives", () => {
  it("is JPEG or PNG, really that format, and not over 3.2 MB (a circled part at its own pixels)", () => {
    expect(screenImage(SHOT)).toMatchObject({ mimeType: "image/jpeg" });
    expect(() => screenImage("data:image/gif;base64,AAAA")).toThrow(/couldn't use/);
    expect(() => screenImage(`data:image/png;base64,${JPEG_B64}`)).toThrow(/couldn't use/); // labelled PNG, bytes are a JPEG
    expect(() => screenImage("https://example.com/a.jpg")).toThrow(/couldn't use/);
    expect(() => screenImage(`data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(3_300_000)]).toString("base64")}`)).toThrow(
      /too big/,
    );
  });
});

describe("a chat turn that looks at the screen", () => {
  it("is coach mode whatever is said, never a low turn, carries the picture only to the model, and keeps just a line", async () => {
    const { session } = await lookUser();
    const seen: { system: string; effort?: TurnEffort; last?: ChatItem }[] = [];
    const spy: ModelProvider = {
      name: "spy",
      model: "spy",
      startTurn(input) {
        seen.push({ system: input.system, effort: input.effort, last: input.history[input.history.length - 1] });
        return new ScriptedProvider(() => ({ text: "That looks like a quiz. Let's work out the idea behind it." })).startTurn(input);
      },
    };
    const picture = screenImage(SHOT);
    // a plain lookup question would be a "low" turn on the small model without a picture
    const asked = await runJarvisTurn({
      user: session,
      text: "what's due today?",
      screen: picture,
      door: "screen",
      provider: spy,
      emit: () => {},
      now: new Date(),
    });
    expect(seen[0].system).toContain(SCREEN_COACH.slice(0, 60));
    expect(seen[0].effort).not.toBe("low");
    expect(seen[0].last).toMatchObject({ type: "user", images: [{ mimeType: "image/jpeg", base64: JPEG_B64 }] });

    // what is kept: the words and one plain line, never the picture, anywhere
    const saved = await withUser(session.id, (s) => s.tx.select().from(messages).where(eq(messages.conversationId, asked.conversationId)));
    const user = saved.find((m) => m.role === "user")!;
    expect(user.content).toBe(`what's due today?\n${SEEN_LINE}`);
    expect(JSON.stringify(saved)).not.toContain(JPEG_B64);
    expect(await withUser(session.id, (s) => s.tx.select().from(attachments).where(eq(attachments.userId, session.id)))).toHaveLength(0);
    const rows = await ledger(session.id);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.door === "screen")).toBe(true);
    expect(JSON.stringify(rows)).not.toContain(JPEG_B64);

    // the next turn of the same chat does not send the picture again
    const next = await runJarvisTurn({
      user: session,
      text: "and tomorrow?",
      conversationId: asked.conversationId,
      provider: spy,
      emit: () => {},
      now: new Date(),
    });
    expect(next.conversationId).toBe(asked.conversationId);
    const history = seen[1].last as { images?: unknown[] };
    expect(history.images ?? []).toHaveLength(0);
    expect(seen[1].system).not.toContain("You are looking at their screen");
  });

  it("holds an exam on the screen to coach mode even when the words ask for a plain answer", async () => {
    const { session } = await lookUser();
    let system = "";
    const spy: ModelProvider = {
      name: "spy",
      model: "spy",
      startTurn(input) {
        system = input.system;
        return new ScriptedProvider(() => ({ text: "I can't give the answer, but I can help you work it out." })).startTurn(input);
      },
    };
    await runJarvisTurn({
      user: session,
      text: "just tell me the answer to number 3",
      screen: screenImage(SHOT),
      door: "screen",
      provider: spy,
      emit: () => {},
      now: new Date(),
    });
    expect(system).toContain("never give, fill in or check the answer");
    expect(system).toContain("answer in words only");
  });
});

describe("20 looks a day while testing", () => {
  it("counts each look at the gate and refuses the 21st in plain words", async () => {
    const { session } = await lookUser();
    for (let i = 0; i < 20; i++) await takeLook(session);
    const refused = await takeLook(session).catch((e) => e);
    expect(refused).toBeInstanceOf(AiRefusedError);
    expect((refused as AiRefusedError).message).toBe(
      "You've used today's 20 looks at your screen. They open up again tomorrow. Everything else keeps working.",
    );
    expect((refused as AiRefusedError).message).not.toMatch(/model|token|setting/i);
  });
});

describe("a call that carries a look", () => {
  const fake = () =>
    ({ realtime: { clientSecrets: { create: async () => ({ value: "ek_test", expires_at: 1_900_000_000, session: {} }) } } }) as unknown as OpenAI;
  it("is coach mode for the whole call (set by the server), leaves one numbers-only row, and a plain call is unchanged", async () => {
    const { session } = await lookUser();
    const plain = await startVoiceSession(session, "home", fake());
    expect(plain.session.instructions).not.toContain("You are looking at their screen");
    // the plain call ends before the next one starts (one call at a time holds the day's minutes)
    await settleVoiceUsage(session.id, plain.conversationId, { report: { userMs: 0, skylingMs: 0 } });
    const call = await startVoiceSession(session, "home", fake(), undefined, { look: true });
    expect(call.session.instructions).toContain("You are looking at their screen");
    const rows = await ledger(session.id);
    const look = rows.find((r) => r.feature === "screen")!;
    expect(look).toMatchObject({ door: "screen", provider: "openai-realtime", costMicros: null, inputTokens: null, outputTokens: null });
    expect(rows.filter((r) => r.feature === "voice")).toHaveLength(2);
  });

  it("refuses the 21st look and gives the call's minutes back", async () => {
    const { session } = await lookUser();
    for (let i = 0; i < 20; i++) await takeLook(session);
    await expect(startVoiceSession(session, "home", fake(), undefined, { look: true })).rejects.toBeInstanceOf(AiRefusedError);
  });
});

describe("reading a circled part", () => {
  const llm = (payload: unknown, calls: Record<string, unknown>[]) =>
    ({
      model: "gpt-test",
      client: {
        responses: {
          create: async (req: Record<string, unknown>) => {
            calls.push(req);
            return { output_text: JSON.stringify(payload), usage: { input_tokens: 900, output_tokens: 80 } };
          },
        },
      },
    }) as unknown as NonNullable<Parameters<typeof readSchedulePhoto>[2]>;

  it("reads shifts and due dates, drops an unreadable time, never reads pay, stores nothing, and records one numbers-only row", async () => {
    const { session } = await lookUser();
    const calls: Record<string, unknown>[] = [];
    const proposal = await readSchedulePhoto(
      { filename: "screen.jpg", mimeType: "image/jpeg", base64: JPEG_B64, today: "2026-12-02" },
      { userId: session.id, door: "screen" },
      llm(
        {
          classes: [],
          jobs: [
            {
              name: "Campus Coffee",
              weekly: [],
              shifts: [
                { date: "2026-12-03", start_time: "16:00", end_time: "21:00" },
                { date: "2026-12-05", start_time: "late", end_time: "21:00" },
              ],
            },
          ],
          deadlines: [
            { title: "Lab report", course: "BIO 110", kind: "lab", due_date: "2026-12-04", due_time: "23:59" },
            { title: "Essay", course: null, kind: "assignment", due_date: "2026-12-06", due_time: "evening" },
            { title: "Not a day", course: null, kind: "assignment", due_date: "soon", due_time: null },
          ],
        },
        calls,
      ),
      { deadlines: true },
    );
    expect(proposal.jobs[0].shifts).toEqual([{ date: "2026-12-03", startTime: "16:00", endTime: "21:00" }]);
    expect(proposal.deadlines).toEqual([
      { title: "Lab report", courseName: "BIO 110", kind: "lab", dueDate: "2026-12-04", dueTime: "23:59" },
      { title: "Essay", courseName: null, kind: "assignment", dueDate: "2026-12-06", dueTime: null },
    ]);
    expect(JSON.stringify(proposal)).not.toMatch(/rate|pay/i);
    // the request: storage off, a cap on what it can write, the instructions say pay is never read
    expect(calls[0]).toMatchObject({ store: false });
    expect(typeof calls[0].max_output_tokens).toBe("number");
    expect(String(calls[0].instructions)).toContain("Never read pay");
    const rows = await ledger(session.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ feature: "document", door: "screen", inputTokens: 900, outputTokens: 80 });
    expect(JSON.stringify(rows)).not.toContain(JPEG_B64);
  });
});
