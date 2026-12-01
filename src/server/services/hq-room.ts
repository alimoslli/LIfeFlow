import { isNotNull, and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../db/client";
import {
  HQ_ROLES,
  HQ_ROOM_LEVELS,
  hqApprovals,
  hqChats,
  hqFiles,
  hqHeadSettings,
  hqMissions,
  hqRoomMessages,
  type HqRole,
  type HqRoomChat,
  type HqRoomFrom,
  type HqRoomKind,
  type HqRoomLevel,
} from "../db/schema";
import { BRIEF_MAX, isBetweenLevel } from "../hq/layer";
import { employee, isHqRole } from "../hq/team";
import { checkVoice, VOICE_FIX, VOICE_REASON_CODES, type VoiceReason, type VoiceReasonCode } from "../hq/voice-check";
import { cleanLine, cleanText, HqError, logActivity, parse, timed, type Tx } from "../hq/validate";
import { LAYER, ROOM, RULES } from "../hq/wording";
import { scrubHqText } from "./hq";
import { scrubBrief } from "./hq-layer";
import { recordBreach } from "./hq-rules";

/**
 * The Headquarters room (owner, 2026-11-29; Track 1 step 1): the group chat ("room") and each head's private line (the
 * chat is that head's role). Agents post through /api/hq/report (`say`) with their HQ key; who sent it comes from the key,
 * never from the message. Every agent message goes through the voice check (hq/voice-check.ts, VOICE.md): one that
 * passes is shown at once; one that fails is saved `held`, never shown, and waits for the COO to say it simpler (or to
 * let it out as it is). The owner's words come only from an owner-only action. No AI is called here. Owner operations
 * data, never an app user's content.
 */

/** A refusal about who may do something (the route answers 403). */
export class RoomForbidden extends HqError {}

export type RoomMessage = {
  id: string;
  chat: HqRoomChat;
  from: HqRoomFrom;
  kind: HqRoomKind;
  body: string;
  replyTo: string | null;
  approvalId: string | null;
  missionId: string | null;
  held: boolean;
  /** Why it is held: the voice check's reasons, or the COO's or owner's note. */
  heldReasons: VoiceReason[];
  heldNote: string | null;
  releasedAt: Date | null;
  releasedBy: "owner" | "assistant" | null;
  /** The COO said it simpler. The first words stay on the row for the scorecard, never in the feed. */
  rewritten: boolean;
  /** When an agent's inbox first carried it (only ever set on the owner's words). */
  pickedUpAt: Date | null;
  /** His room message's To: row: the heads it is for, or null for everyone (the COO always gets a copy). */
  recipients: HqRole[] | null;
  /** The layer: what an agent's message is for (null on old messages and his own). */
  level: HqRoomLevel | null;
  /** The brief behind an `understood`, shown behind "Sent as". */
  brief: string | null;
  /** A question's answer time: his reply, or its head's later reply. Null while it is open. */
  answeredAt: Date | null;
  /** A `done`'s picture (an hq_files id). */
  pictureId: string | null;
  /** The Claude Code chat that sent it, when the sender's key said so (agents only). */
  sessionId: string | null;
  createdAt: Date;
  /** When it reached the room: released or first sent. */
  shownAt: Date;
};

/** A held message as the COO reads it: the words as sent (scrubbed) and why. */
export type HeldMessage = RoomMessage;

/** An agent in the room: its role comes from its key or the owner's mapping of its chat. */
export type RoomSender = { role: HqRole; keyName: string; sessionId?: string | null };
/** Who may hold or let out a message: the owner, or the COO with its own key. */
export type RoomModerator = { kind: "owner"; email: string } | ({ kind: "agent" } & RoomSender);

/** Bubbles in a row are counted over this window, so a quiet day doesn't silence a head for good. */
export const IN_A_ROW_WINDOW_MS = 12 * 3_600_000;
/** The owner's own message, at most. */
export const OWNER_MESSAGE_MAX = 1000;
/** A held message's words are kept up to this length for the COO. */
const HELD_KEEP = 1000;
const VOICE_PREFIX = "voice:";

const chatField = z.string().refine((v) => v === "room" || isHqRole(v), "must be room or a head's role");
const idField = z.uuid("must be an id");
const clientIdField = z
  .string()
  .regex(/^[\w.:-]{1,80}$/, "must be 1 to 80 letters, digits, - _ . or :")
  .nullish();

const agentSay = z
  .object({
    chat: chatField.optional(),
    text: z.string().max(4000, "is too long (max 4000)"),
    replyTo: idField.nullish(),
    approvalId: idField.nullish(),
    missionId: idField.nullish(),
    clientId: clientIdField,
    /** The layer (LAYER.md): what this message is for. */
    level: z.enum(HQ_ROOM_LEVELS, LAYER.badLevel).nullish(),
    /** The brief the agent wrote for itself: a document, only with `understood`, exempt from the voice check. */
    brief: z.string().max(BRIEF_MAX, `is too long (max ${BRIEF_MAX})`).nullish(),
    pictureId: idField.nullish(),
    /** The head a hand-off, blocker, disagreement or win is for (owner, 2026-12-01). */
    to: z.string().refine(isHqRole, LAYER.toBadHead).nullish(),
  })
  .strict()
  .superRefine((d, ctx) => {
    const between = isBetweenLevel(d.level);
    if (d.to && !between) ctx.addIssue({ code: "custom", path: ["to"], message: LAYER.toOnlyBetween });
    if (between && !d.to && d.level !== "win") ctx.addIssue({ code: "custom", path: ["to"], message: LAYER.toNeeded });
    const hasBrief = typeof d.brief === "string" && cleanText(d.brief).length > 0;
    if (d.level === "understood" && !hasBrief) ctx.addIssue({ code: "custom", path: ["brief"], message: LAYER.briefNeeded });
    if (d.level !== "understood" && d.brief != null && d.brief !== "") ctx.addIssue({ code: "custom", path: ["brief"], message: LAYER.briefOnlyUnderstood });
    if (d.level !== "done" && d.pictureId) ctx.addIssue({ code: "custom", path: ["pictureId"], message: LAYER.pictureOnlyDone });
  });

const ownerSay = z
  .object({
    chat: chatField.optional(),
    text: z
      .string()
      .transform(cleanText)
      .pipe(z.string().min(1, "is required").max(OWNER_MESSAGE_MAX, `is too long (max ${OWNER_MESSAGE_MAX})`)),
    replyTo: idField.nullish(),
    /** The To: row (the room only): the heads he picked. Empty or missing is everyone. */
    to: z.array(z.string().refine(isHqRole, "must be a head's role")).max(HQ_ROLES.length).nullish(),
    clientId: clientIdField,
  })
  .strict();

/**
 * Who one of his room messages is for, as stored: null for everyone (nobody picked, or every head picked), otherwise the
 * picked heads once each in the roster's order. The COO's copy is implied, never stored as a pick he didn't make.
 */
export function recipientsOf(to: readonly string[] | null | undefined): HqRole[] | null {
  const picked = new Set((to ?? []).filter(isHqRole));
  if (picked.size === 0 || picked.size === HQ_ROLES.length) return null;
  return HQ_ROLES.filter((r) => picked.has(r));
}

type Row = typeof hqRoomMessages.$inferSelect;

function reasonsOf(heldReason: string | null): { reasons: VoiceReason[]; note: string | null } {
  if (!heldReason) return { reasons: [], note: null };
  if (!heldReason.startsWith(VOICE_PREFIX)) return { reasons: [], note: heldReason };
  const codes = heldReason
    .slice(VOICE_PREFIX.length)
    .split(",")
    .filter((c): c is VoiceReasonCode => (VOICE_REASON_CODES as readonly string[]).includes(c));
  return { reasons: codes.map((code) => ({ code, fix: VOICE_FIX[code] })), note: null };
}

const toMessage = (r: Row): RoomMessage => {
  const why = reasonsOf(r.heldReason);
  return {
    id: r.id,
    chat: r.chat,
    from: r.fromRole,
    kind: r.kind,
    body: r.body,
    replyTo: r.replyTo,
    approvalId: r.approvalId,
    missionId: r.missionId,
    held: r.held,
    heldReasons: r.held ? why.reasons : [],
    heldNote: r.held ? why.note : null,
    releasedAt: r.releasedAt,
    releasedBy: r.releasedBy,
    rewritten: r.rewrittenFrom !== null,
    pickedUpAt: r.pickedUpAt,
    recipients: r.recipients ?? null,
    level: r.level ?? null,
    brief: r.brief ?? null,
    answeredAt: r.answeredAt ?? null,
    pictureId: r.pictureId ?? null,
    sessionId: r.sessionId ?? null,
    createdAt: r.createdAt,
    shownAt: r.releasedAt ?? r.createdAt,
  };
};

/** Room text as stored: one plain line, without links, emails, keys or long numbers (scrubbed after the check). */
const stored = (text: string, max: number) => scrubHqText(cleanText(text)).slice(0, max);

/**
 * Who an agent is in the room. A key tied to a head is that head. A shared key is nobody (rulebook step 5: a chat id is
 * something the caller says about itself), unless the owner let it speak for its chat (`speaksForChat`, migration 0085;
 * owner's yes, 2026-11-30: the cloud environment gives every chat the same key, so otherwise nobody could answer him):
 * then it is the head the owner mapped the calling chat to, and nobody when that chat has no head.
 */
export async function roomSender(
  db: Database,
  key: { name: string; role: HqRole | null; speaksForChat?: boolean },
  sessionId: string | null,
): Promise<HqRole | null> {
  if (key.role) return key.role;
  if (!key.speaksForChat || !sessionId) return null;
  const [c] = await db.select({ role: hqChats.role }).from(hqChats).where(eq(hqChats.id, sessionId));
  return c?.role && isHqRole(c.role) ? c.role : null;
}

/** One post at a time per chat, so the count of bubbles in a row and the replay check are exact. */
const lockChat = (tx: Tx, chat: HqRoomChat) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`hq_room:${chat}`}))`);

async function replayOf(tx: Tx, chat: HqRoomChat, clientId: string | null | undefined, from: HqRoomFrom): Promise<RoomMessage | null> {
  if (!clientId) return null;
  const [row] = await tx
    .select()
    .from(hqRoomMessages)
    .where(and(eq(hqRoomMessages.chat, chat), eq(hqRoomMessages.clientId, clientId)));
  if (!row) return null;
  if (row.fromRole !== from) throw new HqError(ROOM.clientIdTaken);
  return toMessage(row);
}

async function checkLinks(
  tx: Tx,
  chat: HqRoomChat,
  d: { replyTo?: string | null; approvalId?: string | null; missionId?: string | null; pictureId?: string | null },
) {
  if (d.replyTo) {
    const [r] = await tx.select({ chat: hqRoomMessages.chat, held: hqRoomMessages.held }).from(hqRoomMessages).where(eq(hqRoomMessages.id, d.replyTo));
    if (!r || r.chat !== chat || r.held) throw new HqError("replyTo isn't a message in this chat.");
  }
  if (d.approvalId) {
    const [a] = await tx.select({ id: hqApprovals.id }).from(hqApprovals).where(eq(hqApprovals.id, d.approvalId));
    if (!a) throw new HqError("approvalId isn't a card in HQ.");
  }
  if (d.pictureId) {
    const [f] = await tx.select({ id: hqFiles.id }).from(hqFiles).where(eq(hqFiles.id, d.pictureId));
    if (!f) throw new HqError(LAYER.pictureMissing);
  }
  if (d.missionId) {
    const [m] = await tx.select({ id: hqMissions.id }).from(hqMissions).where(eq(hqMissions.id, d.missionId));
    if (!m) throw new HqError("missionId isn't a mission in HQ.");
  }
}

/** How many bubbles this sender already sent in the chat since the owner last spoke (within the window). */
async function inARow(tx: Tx, chat: HqRoomChat, from: HqRoomFrom, now: Date): Promise<number> {
  const recent = await tx
    .select({ from: hqRoomMessages.fromRole })
    .from(hqRoomMessages)
    .where(and(eq(hqRoomMessages.chat, chat), eq(hqRoomMessages.held, false), gte(hqRoomMessages.createdAt, new Date(now.getTime() - IN_A_ROW_WINDOW_MS))))
    .orderBy(desc(sql`coalesce(${hqRoomMessages.releasedAt}, ${hqRoomMessages.createdAt})`))
    .limit(50);
  let n = 0;
  for (const r of recent) {
    if (r.from === "owner") break;
    if (r.from === from) n++;
  }
  return n;
}

/**
 * Closes an open question. `by` is who answered: the owner (his reply), or the head that asked (a later reply of its own).
 * Anyone else's reply never clears it.
 */
async function clearQuestion(tx: Tx, questionId: string, by: HqRoomFrom, now: Date) {
  await tx
    .update(hqRoomMessages)
    .set({ answeredAt: now })
    .where(
      and(
        eq(hqRoomMessages.id, questionId),
        eq(hqRoomMessages.level, "question"),
        isNull(hqRoomMessages.answeredAt),
        by === "owner" ? sql`true` : eq(hqRoomMessages.fromRole, by),
      ),
    );
}

/** In the room, a quiet head's heads-ups are saved but not shown (they stay in that head's own sheet). */
const notQuietHeadsUp = sql`(${hqRoomMessages.level} is distinct from 'heads_up' or ${hqRoomMessages.fromRole} not in (select ${hqHeadSettings.role} from ${hqHeadSettings} where ${hqHeadSettings.trust} = 'quiet'))`;
export const shownInRoom = (chat: HqRoomChat) => (chat === "room" ? notQuietHeadsUp : sql`true`);

/**
 * What HE sees in the meeting room (owner, 2026-12-01: "what would I want to see them communicate?"): his own words, HQ's
 * notes and cards, anything with a level (to him or between heads), and a team reply to one of his messages. Everything else
 * agents say to each other stays out of his view (it stays saved, and the agents' own reads are unchanged).
 */
const hisView = sql`(${hqRoomMessages.fromRole} in ('owner', 'system', 'staff') or ${hqRoomMessages.kind} = 'card' or ${hqRoomMessages.level} is not null or ${hqRoomMessages.replyTo} in (select o.id from hq_room_messages o where o.from_role = 'owner'))`;
export const shownToOwner = (chat: HqRoomChat) => (chat === "room" ? and(notQuietHeadsUp, hisView)! : sql`true`);

/**
 * An agent's message. `input` is the report body without its type and chat id. Shown at once when it passes the voice
 * check; otherwise saved held for the COO, with the reasons returned so the agent can say it again simpler.
 */
export async function postAgentMessage(
  db: Database,
  sender: RoomSender,
  input: unknown,
  now: Date = new Date(),
): Promise<{ message: RoomMessage; held: boolean; reasons: VoiceReason[]; replayed: boolean }> {
  const d = parse(agentSay, input);
  const chat: HqRoomChat = (d.chat as HqRoomChat | undefined) ?? "room";
  if (chat !== "room" && chat !== sender.role) throw new RoomForbidden(ROOM.notYourLine);
  if (d.to === sender.role) throw new HqError(LAYER.toYourself);
  if (isBetweenLevel(d.level) && chat !== "room") throw new HqError("A message between heads goes in the room.");
  return db.transaction(async (tx) => {
    await lockChat(tx, chat);
    const replay = await replayOf(tx, chat, d.clientId, sender.role);
    if (replay) return { message: replay, held: replay.held, reasons: replay.heldReasons, replayed: true };
    await checkLinks(tx, chat, d);
    const v = checkVoice(d.text, { inARow: await inARow(tx, chat, sender.role, now) });
    const held = !v.ok;
    const [row] = await tx
      .insert(hqRoomMessages)
      .values({
        chat,
        fromRole: sender.role,
        kind: d.replyTo ? "reply" : "text",
        body: stored(d.text, HELD_KEEP),
        replyTo: d.replyTo ?? null,
        approvalId: d.approvalId ?? null,
        missionId: d.missionId ?? null,
        sessionId: sender.sessionId ?? null,
        clientId: d.clientId ?? null,
        level: d.level ?? null,
        // A hand-off, blocker, disagreement or win says which head it is for (never a To: row of his).
        recipients: d.to && isBetweenLevel(d.level) ? [d.to as HqRole] : null,
        // The brief is a document: scrubbed like every HQ text and capped, but it skips the voice check (only the short body is checked).
        brief: d.level === "understood" && d.brief ? scrubBrief(d.brief) : null,
        pictureId: d.pictureId ?? null,
        held,
        heldReason: held ? VOICE_PREFIX + v.reasons.map((r) => r.code).join(",") : null,
        createdAt: now,
      })
      .returning();
    // A later message from the same head that replies to its own open question clears it (never one held for the COO).
    if (!held && d.replyTo) await clearQuestion(tx, d.replyTo, sender.role, now);
    if (held)
      await logActivity(tx, {
        actor: "agent",
        role: sender.role,
        kind: "room_held",
        text: `Held a message from ${employee(sender.role).title} for the COO to say simpler`,
        sessionId: sender.sessionId ?? null,
      });
    // The consequence log's record (always a warning: the COO saying it simpler is the fix, not a punishment).
    if (held) await recordBreach(tx, { role: sender.role, rule: "voice", severity: "minor", detail: RULES.detail.voice, warnOnly: true }, now);
    return { message: toMessage(row), held, reasons: v.reasons, replayed: false };
  });
}

/** The owner's own words, as typed or dictated. Only from an owner-only action (requireAdmin today); never from the agent API. */
export async function postOwnerMessage(
  db: Database,
  _owner: { email: string },
  input: unknown,
  now: Date = new Date(),
): Promise<{ message: RoomMessage; replayed: boolean }> {
  const d = parse(ownerSay, input);
  const chat: HqRoomChat = (d.chat as HqRoomChat | undefined) ?? "room";
  // A private line already reaches only its head: a To: row there would be a second, conflicting answer.
  if (chat !== "room" && d.to?.length) throw new HqError(ROOM.toInRoomOnly);
  const recipients = chat === "room" ? recipientsOf(d.to) : null;
  return db.transaction(async (tx) => {
    await lockChat(tx, chat);
    const replay = await replayOf(tx, chat, d.clientId, "owner");
    if (replay) return { message: replay, replayed: true };
    await checkLinks(tx, chat, d);
    const [row] = await tx
      .insert(hqRoomMessages)
      .values({
        chat,
        fromRole: "owner",
        kind: d.replyTo ? "reply" : "text",
        body: d.text,
        replyTo: d.replyTo ?? null,
        clientId: d.clientId ?? null,
        recipients,
        createdAt: now,
      })
      .returning();
    // His reply answers the question, in the same transaction, so a question is never open and answered at once.
    if (d.replyTo) await clearQuestion(tx, d.replyTo, "owner", now);
    return { message: toMessage(row), replayed: false };
  });
}

/**
 * HQ's own bubble (a card or a note made from a record, from fixed wording). It must pass the voice check like the
 * team's: a template that doesn't is a bug, so it throws.
 */
export async function postSystemMessage(
  db: Database,
  input: { chat?: HqRoomChat; kind: "system" | "card"; body: string; approvalId?: string | null; missionId?: string | null },
  now: Date = new Date(),
): Promise<RoomMessage> {
  const chat = input.chat ?? "room";
  if (chat !== "room" && !isHqRole(chat)) throw new HqError("chat must be room or a head's role");
  const v = checkVoice(input.body);
  if (!v.ok) throw new Error(`A Headquarters template fails the voice check: ${v.reasons.map((r) => r.code).join(", ")}`);
  return db.transaction(async (tx) => {
    await checkLinks(tx, chat, input);
    const [row] = await tx
      .insert(hqRoomMessages)
      .values({
        chat,
        fromRole: "system",
        kind: input.kind,
        body: stored(input.body, 280),
        approvalId: input.approvalId ?? null,
        missionId: input.missionId ?? null,
        createdAt: now,
      })
      .returning();
    return toMessage(row);
  });
}

/** What a chat shows, oldest first: only messages that are out in the room. A held one never appears. */
export async function listRoomMessages(db: Database, chat: HqRoomChat, opts: { limit?: number; ownerView?: boolean } = {}): Promise<RoomMessage[]> {
  if (chat !== "room" && !isHqRole(chat)) throw new HqError("chat must be room or a head's role");
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const rows = await timed(db, (tx) =>
    tx
      .select()
      .from(hqRoomMessages)
      .where(and(eq(hqRoomMessages.chat, chat), eq(hqRoomMessages.held, false), opts.ownerView ? shownToOwner(chat) : shownInRoom(chat)))
      .orderBy(desc(sql`coalesce(${hqRoomMessages.releasedAt}, ${hqRoomMessages.createdAt})`), desc(hqRoomMessages.id))
      .limit(limit),
  );
  return rows.reverse().map(toMessage);
}

/** Held messages for the COO, oldest first, with the words as sent (scrubbed) and why. */
export async function listHeldMessages(db: Database, opts: { limit?: number } = {}): Promise<HeldMessage[]> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const rows = await timed(db, (tx) => tx.select().from(hqRoomMessages).where(eq(hqRoomMessages.held, true)).orderBy(hqRoomMessages.createdAt).limit(limit));
  return rows.map((r) => toMessage(r));
}

function moderatorOf(by: RoomModerator): "owner" | "assistant" {
  if (by.kind === "owner") return "owner";
  if (by.role !== "assistant") throw new RoomForbidden(ROOM.onlyCoo);
  return "assistant";
}

const holdNote = z.string().transform(cleanLine).pipe(z.string().min(1, "is required").max(200, "is too long (max 200)"));

/** Takes a message out of the room (the owner's or the COO's call), with a short note. It stays on record. */
export async function holdRoomMessage(db: Database, by: RoomModerator, id: string, note: string): Promise<RoomMessage> {
  const who = moderatorOf(by);
  const n = parse(holdNote, note);
  if (!z.uuid().safeParse(id).success) throw new HqError(ROOM.notFound);
  return db.transaction(async (tx) => {
    const [cur] = await tx.select().from(hqRoomMessages).where(eq(hqRoomMessages.id, id)).for("update");
    if (!cur) throw new HqError(ROOM.notFound);
    if (cur.held) throw new HqError(ROOM.alreadyHeld);
    const [row] = await tx
      .update(hqRoomMessages)
      .set({ held: true, heldReason: n, releasedAt: null, releasedBy: null })
      .where(eq(hqRoomMessages.id, id))
      .returning();
    await logActivity(tx, {
      actor: who === "owner" ? "owner" : "agent",
      role: who === "owner" ? "founder" : "assistant",
      kind: "room_hold",
      text: `Took a room message out of the room: ${n}`,
    });
    return toMessage(row);
  });
}

/**
 * Lets a held message out. With `text` it is the COO saying it simpler: the new words must pass the voice check, and the
 * first words stay on the row. Without `text` it goes out as it was (the owner's or the COO's call).
 */
export async function releaseRoomMessage(
  db: Database,
  by: RoomModerator,
  id: string,
  opts: { text?: string | null } = {},
  now: Date = new Date(),
): Promise<RoomMessage> {
  const who = moderatorOf(by);
  if (!z.uuid().safeParse(id).success) throw new HqError(ROOM.notFound);
  const text = typeof opts.text === "string" ? opts.text : null;
  if (text !== null) {
    const v = checkVoice(text);
    if (!v.ok) throw new HqError(`Still reads like a report: ${v.reasons.map((r) => r.fix).join(" ")}`.slice(0, 600));
  }
  return db.transaction(async (tx) => {
    const [cur] = await tx.select().from(hqRoomMessages).where(eq(hqRoomMessages.id, id)).for("update");
    if (!cur) throw new HqError(ROOM.notFound);
    if (!cur.held) throw new HqError(ROOM.notHeld);
    const [row] = await tx
      .update(hqRoomMessages)
      .set({
        held: false,
        releasedAt: now,
        releasedBy: who,
        ...(text !== null ? { body: stored(text, 280), rewrittenFrom: cur.rewrittenFrom ?? cur.body } : {}),
      })
      .where(eq(hqRoomMessages.id, id))
      .returning();
    if (isHqRole(cur.fromRole) && cur.replyTo) await clearQuestion(tx, cur.replyTo, cur.fromRole, now);
    const from = isHqRole(cur.fromRole) ? employee(cur.fromRole).title : "the team";
    await logActivity(tx, {
      actor: who === "owner" ? "owner" : "agent",
      role: who === "owner" ? "founder" : "assistant",
      kind: text !== null ? "room_rewritten" : "room_released",
      text: text !== null ? `Said a message from ${from} simpler and let it into the room` : `Let a held message from ${from} into the room`,
    });
    return toMessage(row);
  });
}

/** How long one of the owner's messages waits in the team's inbox for an answer. */
export const INBOX_WINDOW_MS = 7 * 24 * 3_600_000;
/**
 * How long a held answer (the voice check stopped it, the COO says it simpler) keeps the owner's message out of the
 * inboxes. After that, if the COO never released it, the message comes back so someone answers it.
 */
export const HELD_ANSWER_MS = 24 * 3_600_000;
const INBOX_MAX = 50;

/** One of the owner's messages as an agent's inbox carries it (Track 1 step 3). */
export type InboxMessage = {
  id: string;
  /** "room": the group chat, for whoever answers first (usually the COO); "private": the head's own line with him. */
  type: "room" | "private";
  chat: HqRoomChat;
  body: string;
  at: string;
  /** The team's message he was answering, when he tapped Reply on one. */
  replyTo: { id: string; from: HqRoomFrom; body: string } | null;
  /** The exact command to answer it with. */
  answerWith: string;
  /** The brief the Chief of Staff wrote when it handed this to the head. Null when it didn't. */
  brief: string | null;
};

/**
 * The owner's messages an agent should answer: in the room, plus its own private line (never another head's), from the
 * last week, that nobody on the team has answered yet (a reply held for the COO counts for `HELD_ANSWER_MS`: it reaches
 * him once said simpler; a held reply older than that no longer counts, so a message is never left unanswered).
 * `role` is the agent's head from its own key, never from the request; null (a shared key) sees the room only. The first time any inbox carries one, it is stamped `picked_up_at`, which his bubble shows
 * as "Seen".
 */
export async function ownerMessagesFor(db: Database, role: HqRole | null, now: Date = new Date()): Promise<InboxMessage[]> {
  const chats: HqRoomChat[] = role ? ["room", role] : ["room"];
  // The To: row (Track 1 step 4): a room message for picked heads reaches only them, plus the COO for the record. A
  // shared key (no head) gets only what is for everyone.
  const forMe =
    role === "assistant"
      ? sql`true`
      : role
        ? sql`(${hqRoomMessages.chat} <> 'room' or ${hqRoomMessages.recipients} is null or ${role} = any(${hqRoomMessages.recipients}))`
        : sql`${hqRoomMessages.recipients} is null`;
  const since = new Date(now.getTime() - INBOX_WINDOW_MS);
  return timed(db, async (tx) => {
    const rows = await tx
      .select()
      .from(hqRoomMessages)
      .where(
        and(
          inArray(hqRoomMessages.chat, chats),
          eq(hqRoomMessages.fromRole, "owner"),
          gte(hqRoomMessages.createdAt, since),
          forMe,
          // Answered already: someone on the team replied. The Chief of Staff's own answer counts too, except when it
          // handed the work over with a brief: then the head it is for still has it to do.
          // The inner table is aliased, so the bare table name is the outer row.
          sql`not exists (select 1 from hq_room_messages r where r.reply_to = ${hqRoomMessages.id} and r.from_role <> 'owner' and not (r.from_role = 'staff' and r.brief is not null) and (r.held = false or r.created_at > ${new Date(now.getTime() - HELD_ANSWER_MS)}))`,
        ),
      )
      .orderBy(hqRoomMessages.createdAt, hqRoomMessages.id)
      .limit(INBOX_MAX);
    if (rows.length === 0) return [];
    const parentIds = [...new Set(rows.map((r) => r.replyTo).filter((id): id is string => !!id))];
    const parents = parentIds.length
      ? await tx
          .select({ id: hqRoomMessages.id, from: hqRoomMessages.fromRole, body: hqRoomMessages.body, held: hqRoomMessages.held })
          .from(hqRoomMessages)
          .where(inArray(hqRoomMessages.id, parentIds))
      : [];
    // The Chief of Staff's brief for it, when it handed this one over (services/hq-staff.ts).
    const briefs = await tx
      .select({ replyTo: hqRoomMessages.replyTo, brief: hqRoomMessages.brief })
      .from(hqRoomMessages)
      .where(
        and(
          inArray(
            hqRoomMessages.replyTo,
            rows.map((r) => r.id),
          ),
          eq(hqRoomMessages.fromRole, "staff"),
          isNotNull(hqRoomMessages.brief),
        ),
      );
    const briefOf = new Map(briefs.map((b) => [b.replyTo!, b.brief!]));
    // A held message is never quoted back, even to the team: it isn't out in the room.
    const parentOf = new Map(parents.filter((p) => !p.held).map((p) => [p.id, p]));
    await tx
      .update(hqRoomMessages)
      .set({ pickedUpAt: now })
      .where(
        and(
          inArray(
            hqRoomMessages.id,
            rows.map((r) => r.id),
          ),
          isNull(hqRoomMessages.pickedUpAt),
        ),
      );
    return rows.map((r) => {
      const p = r.replyTo ? parentOf.get(r.replyTo) : undefined;
      const chatFlag = r.chat === "room" ? "" : ` --chat ${r.chat}`;
      return {
        id: r.id,
        type: r.chat === "room" ? "room" : "private",
        chat: r.chat,
        body: r.body,
        at: r.createdAt.toISOString(),
        replyTo: p ? { id: p.id, from: p.from, body: p.body } : null,
        answerWith: `say${chatFlag} --reply ${r.id} "..."`,
        brief: briefOf.get(r.id) ?? null,
      } satisfies InboxMessage;
    });
  });
}

/** A hand-off or blocker another head addressed to this one (owner, 2026-12-01), as its inbox carries it. */
export type HeadMessage = { id: string; from: HqRole; level: "hand_off" | "blocked"; body: string; at: string };

/**
 * Hand-offs and blockers addressed to `role` from the last week, shown once: the first inbox that carries one stamps it
 * `picked_up_at`, so it isn't repeated. Never held ones. A shared key (no head) gets none.
 */
export async function headMessagesFor(db: Database, role: HqRole | null, now: Date = new Date()): Promise<HeadMessage[]> {
  if (!role) return [];
  const since = new Date(now.getTime() - INBOX_WINDOW_MS);
  return timed(db, async (tx) => {
    const rows = await tx
      .select()
      .from(hqRoomMessages)
      .where(
        and(
          eq(hqRoomMessages.chat, "room"),
          eq(hqRoomMessages.held, false),
          inArray(hqRoomMessages.level, ["hand_off", "blocked"]),
          sql`${role} = any(${hqRoomMessages.recipients})`,
          isNull(hqRoomMessages.pickedUpAt),
          gte(hqRoomMessages.createdAt, since),
        ),
      )
      .orderBy(hqRoomMessages.createdAt, hqRoomMessages.id)
      .limit(INBOX_MAX);
    if (rows.length === 0) return [];
    await tx
      .update(hqRoomMessages)
      .set({ pickedUpAt: now })
      .where(
        inArray(
          hqRoomMessages.id,
          rows.map((r) => r.id),
        ),
      );
    return rows
      .filter((r) => isHqRole(r.fromRole))
      .map((r) => ({ id: r.id, from: r.fromRole as HqRole, level: r.level as "hand_off" | "blocked", body: r.body, at: r.createdAt.toISOString() }));
  });
}
