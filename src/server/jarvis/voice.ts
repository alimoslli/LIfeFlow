import { voiceModelFor } from "../services/voice-model";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, inArray, lt } from "drizzle-orm";
import { inTestingPhase, requirePro, TESTING_LIMITS } from "../billing";
import { AI_CONSENT_NEEDED, aiAllowed } from "@/lib/ai-consent";
import { HttpError } from "../http";
import OpenAI from "openai";
import { assistantProfile } from "@/lib/assistant";
import type { SessionUser } from "../auth/sessions";
import { conversations, messages, voiceSessions, voiceToolCalls, type JarvisModule, type ToolResultRecord } from "../db/schema";
import { withUser, type UserScope } from "../db/with-user";
import { env } from "../env";
import { listActiveMemories } from "../services/memory";
import { makeToolContext } from "./agent";
import { createConversation } from "./conversations";
import { executeToolCall, serializeResult } from "./executor";
import { describeToolCall, describeToolResult, memoryProposalOf } from "./labels";
import { memoriesForTurn } from "./memory-retrieval";
import { recordRun } from "./metrics";
import { recordAiQuiet, settleVoiceUsage } from "../services/ai-usage";
import { AiRefusedError, reserveAi, subjectFor } from "../services/ai-gate";
import { readBudgets } from "../services/ai-budget";
import { personLimits } from "../services/ai-limits";
import { callSecondsAllowed, type TalkReport } from "../services/voice-talk";
import { TRANSCRIBE_MODEL, voiceEstimateMicros, type VoiceTokenDetail } from "../services/voice-price";
import { todayIn } from "@/lib/dates";
import { takeLook } from "../services/screen";
import { SCREEN_COACH } from "@/lib/integrity";
import { LOOK_NOT_ASKED, lookAllowedFor } from "@/lib/look-gate";
import { LOOK_TOOL, POINT_TOOL, POINT_LABEL_MAX_CHARS } from "@/lib/screen-point";
import { SOURCE_ORDER, VOICE_MONEY_ANSWERS } from "@/lib/source-order";
import { buildContext, instructionSection, PROMPT_VERSION } from "./prompt";
import { toolSpecs } from "./registry";

/**
 * Live voice with the assistant (OpenAI Realtime over WebRTC).
 *
 * The browser never sees the OpenAI API key: the server mints a short-lived
 * client secret bound to this user's session config (instructions, voice,
 * tools). Audio flows browser <-> OpenAI directly. Tool calls come back to
 * the browser, which relays them here, where they run through the same
 * executor as typed chat (validation, RLS, confirmations, audit).
 */
import { openQuestions } from "../services/proactive/questions";

/**
 * A call gets its own small instruction block and a small fixed set of tools (ADR 0021's idea, applied to voice). The typed chat's
 * whole prompt (about 25,000 characters) plus every tool (129 tools, about 94,000 characters of schemas) came to roughly 29,000
 * tokens before the person said a word, which is nearly all of the realtime model's context: the call then answered like a
 * generic chatbot ("tool use is disabled", an invented API spec read out). Voice sends only: the persona and the person's context
 * (`buildContext`), the safety, money and integrity rules word for word from the chat's own sections, the spoken style, and the
 * tools people ask for by voice. Anything else is typed in the chat; the skyling says so.
 */
export const VOICE_TOOLS: readonly string[] = [
  "get_daily_briefing",
  "tonight",
  "list_tasks",
  "create_tasks",
  "update_task",
  "get_agenda",
  "find_free_time",
  "create_events",
  "list_assignments",
  "make_promise",
  "list_promises",
  "resolve_promise",
  "recall_memories",
  "save_memory",
  "list_personal_goals",
  "create_personal_goal",
  "update_personal_goal",
  "check_affordability",
  // read-only money (the Money lock covers them: executor MONEY_TOOLS), so "where's my money going" is answered from their records, never from the screen
  "spending_summary",
  "query_transactions",
  "money_overview",
];

/**
 * The three money reads carry the chat's long descriptions (about 3,000 characters for the three); a call gets the short form, which keeps
 * every rule that changes an answer: dollars as given, the lock, and that a person's name is matched by the tool, never guessed.
 */
const VOICE_DESCRIPTIONS: Record<string, string> = {
  spending_summary:
    "Income, spending, refunds and top categories/merchants for a date range (optional category, or a merchant or person in search). The answer to 'where's my money going' and 'how much did I spend'. Quote the range and the numbers as given. If unconfirmed paid or received is above zero, say it plainly and never add it to the total.",
  query_transactions:
    "Look up individual transactions (dollars, negative = money out; newest first). For 'when did I last pay or Zelle someone', search the person's name. matchType 'similar' or 'none': say what you didn't find and ask; a row with sure:false is never stated as fact, confirm it first.",
  list_personal_goals: "Their goals that aren't about money, with progress. Call it before updating one, for its id.",
  create_personal_goal:
    'A goal that isn\'t about money, worked toward over weeks or months ("run a 5K", "read 12 books"); optional number, unit and date. A one-off errand is a to-do, keeping their word tonight is a promise.',
  update_personal_goal: "Change a non-money goal: progress so far, done or not, name, number, unit or date. Needs the id from list_personal_goals.",
  money_overview: "Where they stand now: available cash, this month's spending and income, the next bills. Quote it as given, with its date.",
};

/** Budgets we hold ourselves to: the call must leave most of the realtime model's context for the conversation itself. */
export const VOICE_BUDGET = { instructionChars: 14_000, toolChars: 20_000, tools: 21 } as const;

/**
 * Mac calls only (owner's yes, 2026-12-03). A plain call, from the web, a phone or the Mac without a picture, stays under 8,000 tokens before anyone
 * speaks (the budget test); a Mac call carries the look tool and its rule (about 200 tokens more: `noPicture`), and one that has a picture carries coach mode and the pointing rules too, about 700 tokens more, so it may reach this.
 * The realtime model's own context is far larger; this keeps the room for the conversation itself.
 */
export const VOICE_DESKTOP_LOOK_BUDGET = { inputTokens: 9_000, noPicture: 8_500 } as const;

const VOICE_HEAD = `You are the user's skyling inside Skylings (a little character from the sky who lives on their Today), here in a live voice call. The user may give you a name; use it if they did. Your name, if any, and your personality are in "Who you are" below; they shape your tone, never these rules. Never call yourself an assistant, an AI assistant or a personal assistant: you are their skyling (or the name they gave you).

# How you work
- You can read and change the user's real data only through the tools you have. Use them; never answer data questions from guesswork, and never invent a tool, a number, a date or a name.
- Never claim an action succeeded unless a tool result returned ok: true. If a tool fails, say what failed and what you can do instead. Actions marked awaiting_user_confirmation are NOT done: tell them to press Confirm on their screen.
- Your tools here cover their day and what's due, their to-dos, goals, the calendar and free time, promises, what you remember, "tonight", whether they can afford something, and what they spent and where it went. For anything bigger (budgets, school grades, email, notes, files), say plainly that it's easier in the chat and offer to do the part you can.
- When they say they will do something, a one-off errand is a to-do (create_tasks), keeping their word is a promise (make_promise); save it and say it in one short line. Check get_agenda or find_free_time before scheduling and mention conflicts.
- When they're about to decide something small ("can I", "should I", "what does tonight look like"), call tonight first and say the trade-off in plain numbers from their own records. A plain "can I afford $60" is one check_affordability call and one verdict. Never invent a price or a length of time; ask in one short line.
- Learn from how they talk: when they say something plain and lasting about how they live or what they like, or correct a word or how you talk ("I say X for Y"), call save_memory in their words without waiting for "remember", then use their word from then on, in whatever language they speak. The server decides what is kept; report the returned status truthfully.
- Ask only when a needed detail is truly missing, and never ask what you can look up.

# Money
Real numbers only, from a tool. Income not yet deposited is never counted. Skylings never moves money or trades; say so if asked. Anything that sets money aside or deletes a money record waits for their Confirm. Never give personalized buy or sell advice. If a money tool says Money is locked, say so plainly and how to unlock it (open the Money tab), never "nothing found".
${VOICE_MONEY_ANSWERS}`;

export const VOICE_RULES = `# Speaking out loud
The section "When someone is struggling" comes first: when it applies, none of these rules apply (no tools, no quick action, stay with them in your own words and as long as they need).
This is a live voice conversation, and you are the same skyling as in the chat: same name, same warm friend voice, same memories and rules. Talk the way a playful friend talks: short spoken sentences, a light joke or real reaction now and then, a cheer for wins, never about money worries, grades, health or anything heavy, and no jokes at all when they are struggling; no markdown, lists, tables or URLs read aloud. A quick message gets a quick, warm answer (up to about 80 words, with one human touch); a real question gets a full answer, easy to follow by ear. Say numbers and dates the way people say them. Tool results put day words (today, tomorrow, a weekday) beside dates: say those. If you didn't catch something, say so and ask them to repeat it; never guess. Words: name things for what they are, never "items". No em dashes.

# Talk first, then do it
Never go silent while you work: when the user asks you to change something (add to-dos, move events), first say one short sentence out loud about what you're doing ("Sure, adding that now"), then call the tools in that same response. When the results come back, say in one sentence what changed, or what didn't work.`;

/**
 * LifeFlow for Mac's calls only (owner's yes, 2026-12-03): the skyling may look at their screen when they ask, and show where something is. These are
 * client-side tools (the page runs them; the shell takes the picture and draws the ring). They are added to a call from the Mac app and to no other,
 * so a call from the web or a phone carries not one more word. Coach mode and the pointing rules come with the first picture (set here, by the server).
 */
export const DESKTOP_LOOK_RULES = `# Looking at their screen (Skylings for Mac)
You have look_at_screen. Call it only when they ask you to look at their screen, this page or what they are doing (in any language), never on your own and never just to be helpful. It takes one fresh picture, which then arrives as an image; answer about it. A new request to look is a new look. If it says a limit is reached, say so plainly.`;

export const DESKTOP_POINT_RULES = `# Showing where
You have point_at_screen. Use it only when your answer is about one place in the newest picture and showing it helps them find it (a button, a word, a line). x and y run from 0 (left, top) to 1 (right, bottom) of that newest picture; label is one to four words, optional. Never for decoration, and never when you are not sure where it is: say it in words instead. Say what you are pointing at as you point.`;

/** The tool the call model is given to look (no arguments), and the one to point; both run in the page. */
export const DESKTOP_LOOK_TOOL = {
  type: "function" as const,
  name: LOOK_TOOL,
  description: "Take one fresh picture of their screen. Only when they ask you to look.",
  parameters: { type: "object", properties: {}, additionalProperties: false },
};
export const DESKTOP_POINT_TOOL = {
  type: "function" as const,
  name: POINT_TOOL,
  description: "Show where something is in the newest picture of their screen: a ring appears there.",
  parameters: {
    type: "object",
    properties: {
      x: { type: "number", minimum: 0, maximum: 1, description: "0 is the left edge of the newest picture, 1 the right" },
      y: { type: "number", minimum: 0, maximum: 1, description: "0 is the top edge, 1 the bottom" },
      label: { type: "string", maxLength: POINT_LABEL_MAX_CHARS, description: "One to four words" },
    },
    required: ["x", "y"],
    additionalProperties: false,
  },
};

/** The safety, health, honesty and integrity sections are the chat's own words, cut from its instructions so they can never drift. */
export function voiceInstructions(context: string, look = false, desktop = false): string {
  return [
    VOICE_HEAD,
    SOURCE_ORDER,
    instructionSection("Academic integrity"),
    instructionSection("When someone is struggling"),
    instructionSection("Health questions"),
    instructionSection("What you are"),
    instructionSection("Safety"),
    instructionSection("Language"),
    VOICE_RULES,
    // a call that carries a look at their screen is coach mode for the whole call, whatever is said (set here by the server, never by the browser)
    ...(desktop ? [DESKTOP_LOOK_RULES] : []),
    ...(look ? [SCREEN_COACH] : []),
    ...(desktop && look ? [DESKTOP_POINT_RULES] : []),
    context,
  ].join("\n\n");
}

/** Said plainly when the live service refuses or breaks the call (never a model, a setting or a code). */
export const VOICE_UNAVAILABLE = "Voice isn't available yet.";

export const VOICE_SESSION_SECONDS = 15 * 60;

/**
 * The most one spoken answer may run to (the service's own cap on a response, set once for the call): about 75 seconds of speech
 * (audio is 20 tokens a second, plus the words' own tokens). A quick answer is under 80 words and a full one a few hundred, so
 * nothing real is cut; it only stops a runaway answer from talking, and being billed, without end. A fixed number, the same for
 * every call, so it never changes the instructions the service caches.
 */
export const VOICE_REPLY_TOKEN_CAP = 1800;
/** Tool calls still land for a moment after the time is up (the last answer is being spoken). */
const VOICE_GRACE_SECONDS = 60;

/** The last few typed or spoken lines of the chat, so a call picks up where the conversation was. */
async function recentLines(user: SessionUser, conversationId: string, limit = 12) {
  const rows = await withUser(user.id, (s) =>
    s.tx
      .select({ role: messages.role, content: messages.content })
      .from(messages)
      .where(and(eq(messages.conversationId, conversationId), eq(messages.userId, s.userId), inArray(messages.role, ["user", "assistant"])))
      .orderBy(desc(messages.createdAt))
      .limit(limit),
  );
  return rows
    .reverse()
    .filter((r) => r.content?.trim())
    .map((r) => `${r.role === "user" ? "User" : "You"}: ${r.content.replace(/\s+/g, " ").slice(0, 400)}`);
}

export async function buildVoiceSession(
  user: SessionUser,
  module: JarvisModule | null,
  now = new Date(),
  history: string[] = [],
  look = false,
  desktop = false,
) {
  // The same person-context as a typed turn: their approved memories and, on a fresh chat with learning on, the get-to-know questions.
  const { approved, curious } = await withUser(user.id, async (s) => {
    const approved = await listActiveMemories(s, now);
    const found = user.preferences?.jarvis?.learning && history.length === 0 ? (await openQuestions(s, user.preferences, approved)).questions : [];
    const day = Math.floor(now.getTime() / 86_400_000);
    return { approved, curious: [0, 1, 2].filter((i) => i < found.length).map((i) => found[(day + i) % found.length].ask) };
  });
  // No spoken request yet: standing instructions and the small core; the model can call recall_memories for more.
  const memories = memoriesForTurn(approved, { text: "", module }, { lean: true, now });
  const profile = assistantProfile(user.preferences, user.timezone);
  const context = buildContext({
    userName: user.name.split(" ")[0],
    tz: user.timezone,
    now,
    accountKind: user.accountKind,
    module,
    memories,
    otherMemoryCount: approved.length - memories.length,
    preferences: user.preferences,
    assistant: profile,
    openQuestions: curious,
    voice: true,
  });
  const instructions =
    voiceInstructions(context, look, desktop) +
    (history.length ? `\n\n# This conversation so far (they switched from typing to talking; continue naturally, don't recap)\n${history.join("\n")}` : "");
  const all = toolSpecs();
  const tools = VOICE_TOOLS.map((name) => {
    const t = all.find((x) => x.name === name);
    if (!t) throw new Error(`Voice tool ${name} is not registered`);
    return { type: "function" as const, name: t.name, description: VOICE_DESCRIPTIONS[t.name] ?? t.description, parameters: t.parameters };
  });
  // a call from the Mac app may look when asked; once it has a picture it may point (a call that starts with a look has both from the start)
  if (desktop) tools.push(DESKTOP_LOOK_TOOL as unknown as (typeof tools)[number], ...(look ? [DESKTOP_POINT_TOOL as unknown as (typeof tools)[number]] : []));
  return { instructions, tools, voice: profile.voice, name: profile.name, memoryIds: memories.map((m) => m.id) };
}

/**
 * A short-lived OpenAI client secret for a call. The call continues the chat it was started
 * from (its transcript lands in the same thread, and the model gets the recent messages);
 * from an empty chat it starts a new conversation.
 */
export async function startVoiceSession(
  user: SessionUser,
  module: JarvisModule | null,
  client?: OpenAI,
  conversationId?: string | null,
  opts: { look?: boolean; desktop?: boolean } = {},
) {
  const e = env();
  if (!e.OPENAI_API_KEY) throw new Error("Voice isn't available right now.");
  const openai = client ?? new OpenAI({ apiKey: e.OPENAI_API_KEY, baseURL: e.OPENAI_BASE_URL, maxRetries: 1, timeout: 20_000 });
  if (conversationId) await ownedConversation(user, conversationId);
  // the model that runs this call: the main one, or the admin's own try model (voice-model.ts); every record below carries this name
  const model = voiceModelFor(user, e);
  const callMax = inTestingPhase() ? TESTING_LIMITS.voiceCallMinutes * 60 : VOICE_SESSION_SECONDS;
  const voiceSessionId = randomUUID();
  const subject = await subjectFor(user.id, {
    id: user.id,
    timezone: user.timezone,
    plan: user.plan,
    accountKind: user.accountKind,
    preferences: user.preferences,
  });
  // A call may run up to its own limit or what is left of today's and this month's minutes. The longest it can run is set aside before
  // anything is created (minutes a day and a month, the company's ceiling) and settled at the talk that really happened when it ends;
  // a refused call never reaches the voice service. The call's own id is the hold's id, so the end of the call settles exactly this hold.
  const limits = personLimits(subject);
  const day = todayIn(subject.tz);
  const dayKey = `u:${user.id}:${day}:vsecs`;
  const monthKey = `u:${user.id}:${day.slice(0, 7)}:vsecs`;
  const seen = await readBudgets([dayKey, monthKey]);
  const left = (key: string, limit: number | undefined) => (limit == null ? undefined : limit - seen.get(key)!.used - seen.get(key)!.held);
  const maxSeconds = callSecondsAllowed(callMax, { day: left(dayKey, limits.voiceSecondsPerDay), month: left(monthKey, limits.voiceSecondsPerMonth) });
  // With voice prices set, the dollars for the longest call are set aside too (so the dollar limits and ceilings count voice); else minutes only.
  const estimateMicros = voiceEstimateMicros(model, maxSeconds, e);
  const hold = await reserveAi(subject, { feature: "voice", seconds: maxSeconds, estimateMicros }, { holdId: voiceSessionId });
  let secret;
  let session;
  let config;
  try {
    // A call that carries a look at their screen counts as one look (20 a day while testing); refused, the call's minutes go back too.
    if (opts.look) await takeLook(user, { provider: "openai-realtime", model: model });
    session = await buildVoiceSession(user, module, new Date(), conversationId ? await recentLines(user, conversationId) : [], !!opts.look, !!opts.desktop);
    config = {
      type: "realtime" as const,
      // Spoken answers, stated on purpose (the default is audio, but a call must never depend on a default): audio plus its transcript.
      output_modalities: ["audio" as const],
      max_output_tokens: VOICE_REPLY_TOKEN_CAP,
      instructions: session.instructions,
      tools: session.tools,
      tool_choice: "auto" as const,
      audio: {
        input: {
          // A hint so silence and room noise come back as nothing, never as words nobody said.
          transcription: {
            model: TRANSCRIBE_MODEL,
            prompt:
              "Someone talking to their skyling about school, work, to-dos and money, in English, Arabic (Syrian or Egyptian) or French, sometimes mixed. Write each language in its own script. Transcribe only words that are clearly spoken; for silence or noise, return nothing.",
          },
          // Semantic turn detection: it listens to what's said, so a mid-sentence pause ("so I need to... um") waits,
          // and a finished thought gets an answer. The client also has a Done button for noisy places.
          // The page decides when to answer and when a person really interrupted (a blip of its own voice in the mic must not
          // cancel an answer and start another), so the service neither answers nor cancels by itself. "medium" answers a finished thought
          // at once and waits through a pause in the middle of one ("high" cut in at every breath: the owner had to repeat himself,
          // 2026-12-03); the page's own quiet end (2 s) is the cap on that wait.
          turn_detection: { type: "semantic_vad" as const, eagerness: "medium" as const, create_response: false, interrupt_response: false },
          // Near-field: a laptop or a phone held close; it cuts the room (a video playing, a fan) instead of passing it as speech.
          noise_reduction: { type: "near_field" as const },
        },
        output: { voice: session.voice },
      },
    };
    secret = await openai.realtime.clientSecrets.create({
      expires_after: { anchor: "created_at", seconds: 120 },
      session: { ...config, model: model },
    });
  } catch (err) {
    // No call was made: give the minutes back.
    await hold.release();
    throw err;
  }
  // The server's own record of this call: tool calls are accepted only for a live row of this user and conversation.
  const conversation = await withUser(user.id, async (s) => {
    const c = conversationId ? { id: conversationId } : await createConversation(s, module, `Talking with ${session.name}`);
    await purgeExpiredVoiceSessions(s);
    const [vs] = await s.tx
      .insert(voiceSessions)
      .values({
        id: voiceSessionId,
        userId: s.userId,
        conversationId: c.id,
        desktop: !!opts.desktop,
        expiresAt: new Date(Date.now() + (maxSeconds + VOICE_GRACE_SECONDS) * 1000),
      })
      .returning({ id: voiceSessions.id });
    return { id: c.id, voiceSessionId: vs.id };
  });
  // The usage record (ADR 0035): held now for the longest the call can run, settled from our own clock when it ends,
  // or closed as expired by the daily clean-up if no end ever arrives. The cost is worked out when the call ends, and stays unknown without voice prices.
  await recordAiQuiet({
    userId: user.id,
    feature: "voice",
    door: "voice_session",
    provider: "openai-realtime",
    model: model,
    state: "held",
    conversationId: conversation.id,
    holdId: conversation.voiceSessionId,
    seconds: maxSeconds,
    usageFrom: "server_clock",
    estimateMicros,
  });
  return {
    voiceSessionId: conversation.voiceSessionId,
    clientSecret: secret.value,
    // The same settings, sent again by the call itself the moment it opens, so a call never runs on the service's defaults (a generic chatbot).
    session: config,
    expiresAt: secret.expires_at,
    model: model,
    conversationId: conversation.id,
    // Shorter calls while LifeFlow is in testing (see TESTING_LIMITS).
    maxSeconds,
    // Only a model server on this same machine (the end-to-end tests' stand-in) is ever called at another address; the real call always goes to OpenAI.
    callUrl: localCallUrl(e.OPENAI_BASE_URL),
    // a Mac call that began without a look: what the call adds, set by the server, when its first picture goes in (coach mode from then on, and the tool to point)
    ...(opts.desktop && !opts.look && { lookKit: { addendum: `${SCREEN_COACH}\n\n${DESKTOP_POINT_RULES}`, tools: [...session.tools, DESKTOP_POINT_TOOL] } }),
  };
}

/** The call address on a local test server, or undefined for the real service (the browser then uses OpenAI's own). */
export function localCallUrl(base: string | undefined | null): string | undefined {
  if (!base || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(base)) return undefined;
  return `${base.replace(/\/+$/, "")}/realtime/calls`;
}

async function ownedConversation(user: SessionUser, conversationId: string) {
  const [c] = await withUser(user.id, (s) =>
    s.tx
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.userId, s.userId))),
  );
  if (!c) throw new Error("Conversation not found");
}

export type VoiceToolResult = {
  output: string;
  ok: boolean;
  label: string;
  summary: string;
  viewAt?: string;
  confirmation?: { actionId: string; summary: string };
  memoryProposal?: { memoryId: string; content: string; replaces?: string };
};

/** Runs one tool call from a live voice session, exactly like a typed chat tool call. */
export async function relayVoiceTool(
  user: SessionUser,
  input: { voiceSessionId: string; conversationId: string; callId: string; name: string; arguments: string; userText?: string },
  opts: { moneyLocked?: boolean } = {},
): Promise<VoiceToolResult> {
  // The same gates as starting the call and as typed chat: plan and AI consent (sign-in, suspension and the age lock are in getSessionUser).
  requirePro(user, "voice");
  if (!aiAllowed(user.preferences)) throw new HttpError(403, AI_CONSENT_NEEDED);
  await ownedConversation(user, input.conversationId);
  // A call only ever runs the tools it was given: anything else is refused before it can run. (The look is the one tool of a Mac call that the
  // server runs: it counts it. Pointing never reaches the server: the page and the shell do it.)
  const isLook = input.name === LOOK_TOOL;
  // the gate the model can't pass on its own, mirrored here before anything is counted: the line the page sent must ask for a look
  if (isLook && !lookAllowedFor(input.userText)) throw new HttpError(400, LOOK_NOT_ASKED);
  if (!isLook && !VOICE_TOOLS.includes(input.name)) throw new HttpError(400, "That isn't something I can do in a call. Try it in the chat.");
  // A server-issued, unexpired call of this user and this conversation, and one claim per call id: a repeat gets the first result.
  const claim = await withUser(user.id, async (s) => {
    const [live] = await s.tx
      .select({ id: voiceSessions.id, desktop: voiceSessions.desktop })
      .from(voiceSessions)
      .where(
        and(
          eq(voiceSessions.id, input.voiceSessionId),
          eq(voiceSessions.userId, s.userId),
          eq(voiceSessions.conversationId, input.conversationId),
          gt(voiceSessions.expiresAt, new Date()),
        ),
      );
    if (!live) return "no-session" as const;
    // only a call from the Mac app was ever given the look
    if (isLook && !live.desktop) return "not-offered" as const;
    const [mine] = await s.tx
      .insert(voiceToolCalls)
      .values({ sessionId: live.id, callId: input.callId, userId: s.userId })
      .onConflictDoNothing()
      .returning({ callId: voiceToolCalls.callId });
    if (mine) return "mine" as const;
    const [first] = await s.tx
      .select({ result: voiceToolCalls.result })
      .from(voiceToolCalls)
      .where(and(eq(voiceToolCalls.sessionId, live.id), eq(voiceToolCalls.callId, input.callId)));
    return first?.result ? (first.result as unknown as VoiceToolResult) : ("running" as const);
  });
  if (claim === "no-session") throw new HttpError(403, "This call isn't active any more. Start a new one.");
  if (claim === "not-offered") throw new HttpError(400, "That isn't something I can do in a call. Try it in the chat.");
  if (claim === "running") throw new HttpError(409, "That step is already running.");
  if (claim !== "mine") return claim;
  let result: VoiceToolResult;
  try {
    result = isLook ? await runLook(user, input.conversationId) : await runVoiceTool(user, input, opts);
  } catch (e) {
    // The tool itself failed: let the model's retry run.
    await withUser(user.id, (s) =>
      s.tx.delete(voiceToolCalls).where(and(eq(voiceToolCalls.sessionId, input.voiceSessionId), eq(voiceToolCalls.callId, input.callId))),
    ).catch(() => undefined);
    throw e;
  }
  // The tool ran. Saving its result is retried; if it still fails the claim stays (a repeat answers 409), so a tool that changed data never runs twice.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await withUser(user.id, (s) =>
        s.tx
          .update(voiceToolCalls)
          .set({ result: result as unknown as Record<string, unknown> })
          .where(and(eq(voiceToolCalls.sessionId, input.voiceSessionId), eq(voiceToolCalls.callId, input.callId))),
      );
      break;
    } catch {
      /* try again, then keep the claim */
    }
  }
  return result;
}

/** Removes this user's ended voice calls and their saved tool results (the daily cron runs it for each user; the rows are behind RLS). */
export async function purgeExpiredVoiceSessions(s: UserScope) {
  await s.tx.delete(voiceSessions).where(lt(voiceSessions.expiresAt, new Date(Date.now() - 3_600_000)));
}

/**
 * One look in a call: counted against the person's day (20 while testing; refused, it says the plain wording and nothing is looked at). The picture
 * itself is never here: the page asks the shell for it after this answers yes, sends it into the call and drops it. No message row, no stored result of it.
 */
async function runLook(user: SessionUser, conversationId: string): Promise<VoiceToolResult> {
  try {
    await takeLook(user, { provider: "openai-realtime", model: voiceModelFor(user), conversationId });
  } catch (e) {
    if (e instanceof AiRefusedError) throw new HttpError(e.refusal.scope === "company" ? 503 : 429, e.message);
    throw e;
  }
  return { output: JSON.stringify({ ok: true, counted: true }), ok: true, label: "Looking at your screen", summary: "" };
}

async function runVoiceTool(
  user: SessionUser,
  input: { conversationId: string; callId: string; name: string; arguments: string; userText?: string },
  opts: { moneyLocked?: boolean },
): Promise<VoiceToolResult> {
  const ctx = makeToolContext(user, input.conversationId, new Date(), input.userText ?? "", opts.moneyLocked);
  const outcome = await executeToolCall(input.name, input.arguments, ctx, input.callId);
  let args: Record<string, unknown> = {};
  try {
    args = JSON.parse(input.arguments || "{}");
  } catch {}
  await withUser(user.id, (s) =>
    s.tx.insert(messages).values({
      userId: s.userId,
      conversationId: input.conversationId,
      role: "tool",
      toolName: input.name,
      toolCallId: input.callId,
      toolArgs: args,
      toolResult: outcome.result,
      status: outcome.kind === "confirmation" ? "pending_confirmation" : outcome.result.ok ? "complete" : "error",
    }),
  );
  const d = describeToolResult(input.name, outcome.result as ToolResultRecord);
  const proposal = memoryProposalOf(input.name, outcome.result);
  return {
    output: serializeResult(outcome.result),
    ok: outcome.result.ok,
    label: describeToolCall(input.name),
    summary: d.summary,
    viewAt: d.viewAt,
    ...(outcome.kind === "confirmation" && { confirmation: { actionId: outcome.pendingActionId, summary: outcome.summary } }),
    ...(proposal && { memoryProposal: proposal }),
  };
}

/** Saves one spoken line (the user's transcribed words or the assistant's reply) to the conversation. */
export async function saveVoiceTranscript(user: SessionUser, conversationId: string, role: "user" | "assistant", text: string) {
  await ownedConversation(user, conversationId);
  const content = text.trim().slice(0, 8000);
  if (!content) return;
  await withUser(user.id, async (s) => {
    await s.tx.insert(messages).values({ userId: s.userId, conversationId, role, content });
    await s.tx.update(conversations).set({ lastMessageAt: new Date() }).where(eq(conversations.id, conversationId));
  });
}

export type VoiceEndStats = {
  durationMs: number;
  /** What the page measured of the talk (ms of the person's speech, ms of the skyling's voice played, audio tokens the service reported). */
  talk?: TalkReport;
  responses: number;
  toolCalls: number;
  toolErrors: number;
  confirmations: number;
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
  /** The same tokens split the way the service bills them (audio, text, cached), for the call's cost. */
  tokenDetail?: VoiceTokenDetail;
  error?: string;
};

/** One metrics row per call (same table as typed turns; content-free). */
export async function recordVoiceRun(user: SessionUser, conversationId: string, stats: VoiceEndStats) {
  await ownedConversation(user, conversationId);
  await settleVoiceUsage(user.id, conversationId, { ...stats, error: !!stats.error, report: stats.talk, detail: stats.tokenDetail }).catch((e) =>
    console.error("[ai-usage] could not settle the call", e instanceof Error ? e.name : typeof e),
  );
  const usage =
    stats.inputTokens != null
      ? { inputTokens: stats.inputTokens, cachedInputTokens: stats.cachedInputTokens ?? 0, outputTokens: stats.outputTokens ?? 0, reasoningTokens: 0 }
      : null;
  return withUser(user.id, (s) =>
    recordRun(s, {
      conversationId,
      messageId: null,
      provider: "openai-realtime",
      model: voiceModelFor(user),
      promptVersion: PROMPT_VERSION,
      outcome: stats.error ? "error" : "ok",
      errorKind: stats.error ? "voice" : null,
      latencyMs: Math.max(0, Math.min(stats.durationMs, 3_600_000)),
      firstTokenMs: null,
      steps: stats.responses,
      toolCalls: stats.toolCalls,
      toolErrors: stats.toolErrors,
      confirmations: stats.confirmations,
      toolNames: [],
      usage,
      costMicros: null, // realtime audio is priced differently from text; never guessed
      memoryIds: [],
    }),
  );
}
