import { and, count, desc, eq, gte, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { hqApprovals, hqBriefs, hqChats, hqRoomMessages, type HqRole, type HqRoomChat, type HqRoomFrom, type HqRoomLevel } from "../db/schema";
import { isHqRole } from "../hq/team";
import type { ApprovalStatus } from "../hq/types";
import { timed, type Tx } from "../hq/validate";
import { checkVoice } from "../hq/voice-check";
import { scrubHqText } from "./hq";
import { listRoomMessages, shownInRoom, type RoomMessage } from "./hq-room";
import { openQuestionsIn, type OpenQuestion } from "./hq-layer";

/**
 * What Headquarters' phone screens read (owner, 2026-11-29; Track 1 step 2): Home (the one thing that needs him, the
 * COO's catch-up) and the meeting room's feed, built from room messages, the heads' check-ins and decision cards. Only
 * real records, plain data the browser can hold (dates as ISO strings), owner operations data only. No AI is called.
 */

export type FeedMessage = {
  type: "message";
  id: string;
  from: HqRoomFrom;
  body: string;
  at: string;
  /** The message it answers, as a short quote. */
  quote: { from: HqRoomFrom; body: string } | null;
  /**
   * His own messages only, from records: "sent" (saved), "seen" (an agent's inbox carried it), "answered" (a reply from
   * the team is out in the chat). Null on the team's words. Never a made-up "Got it".
   */
  receipt: Receipt | null;
  /** His room message's To: row: the heads it went to (the COO also has a copy), or null for everyone. */
  to: HqRole[] | null;
  /** The layer (LAYER.md): what the team's message is for. Null on old messages and his own. */
  level: HqRoomLevel | null;
  /** An `understood`'s brief, behind "Sent as". */
  brief: string | null;
  /** A question: whether he or its head has answered it. */
  answered: boolean;
  /** The chat that sent it, from the sender's key (agents only); the page turns it into a link only when it is a real chat. */
  sessionId?: string | null;
  /** A `done`'s picture (an hq_files id), served only to the owner. */
  pictureId: string | null;
};
export type Receipt = "sent" | "seen" | "answered";
export type FeedCard = {
  type: "card";
  id: string;
  from: HqRole;
  /** The ask in the head's words (the card's title). */
  ask: string;
  status: ApprovalStatus;
  at: string;
};
export type FeedCheckin = {
  type: "checkin";
  id: string;
  from: HqRole;
  /** The head's own line when it reads like a person said it; null when it reads like a report (then only "checked in"). */
  body: string | null;
  at: string;
};
export type FeedItem = FeedMessage | FeedCard | FeedCheckin;

/** How far back the room reaches for cards and check-ins (messages are counted, not dated). */
export const ROOM_WINDOW_MS = 3 * 24 * 3_600_000;
/** A quoted message, at most. */
const QUOTE_MAX = 120;

const short = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** A head's check-in line, shown only if it passes the same voice check as a room message. Scrubbed either way. */
export function checkinLine(summary: string | null | undefined): string | null {
  const s = summary ? scrubHqText(summary).trim() : "";
  if (!s) return null;
  return checkVoice(s).ok ? s : null;
}

/** The meeting room, oldest first: messages out in the room, the heads' latest check-ins and the cards they asked. */
export async function roomFeed(db: Database, now: Date = new Date(), opts: { limit?: number } = {}): Promise<FeedItem[]> {
  const limit = Math.min(Math.max(opts.limit ?? 60, 1), 200);
  const since = new Date(now.getTime() - ROOM_WINDOW_MS);
  const messages = await listRoomMessages(db, "room", { limit });
  const { cards, checkins } = await timed(db, async (tx) => {
    const cardRows = await tx
      .select({ id: hqApprovals.id, role: hqApprovals.role, title: hqApprovals.title, status: hqApprovals.status, createdAt: hqApprovals.createdAt })
      .from(hqApprovals)
      // An old request with no card is being rewritten and never shown as an ask (NEEDS_YES).
      .where(and(isNotNull(hqApprovals.why), isNull(hqApprovals.supersededAt), gte(hqApprovals.createdAt, since)))
      .orderBy(desc(hqApprovals.createdAt))
      .limit(20);
    const chatRows = await tx
      .select({ role: hqChats.role, summary: hqChats.summary, at: hqChats.lastCheckinAt })
      .from(hqChats)
      .where(and(isNotNull(hqChats.role), isNotNull(hqChats.lastCheckinAt), gte(hqChats.lastCheckinAt, since), ne(hqChats.status, "archived")))
      .orderBy(desc(hqChats.lastCheckinAt))
      .limit(20);
    return { cards: cardRows, checkins: chatRows };
  });
  const items: FeedItem[] = await messageItems(db, "room", messages);
  // A card already posted in the room as its own bubble isn't shown twice.
  const posted = new Set(messages.map((m) => m.approvalId).filter(Boolean));
  for (const c of cards) {
    if (posted.has(c.id)) continue;
    items.push({ type: "card", id: `card:${c.id}`, from: c.role, ask: scrubHqText(c.title), status: c.status, at: c.createdAt.toISOString() });
  }
  // One check-in per head: the newest.
  const seen = new Set<HqRole>();
  for (const c of checkins) {
    if (!c.role || !isHqRole(c.role) || seen.has(c.role) || !c.at) continue;
    seen.add(c.role);
    // Only a line a person would say reaches the room. A bare "checked in" says nothing (owner, 2026-11-30: remove them);
    // who is working is on the Team page.
    const body = checkinLine(c.summary);
    if (body) items.push({ type: "checkin", id: `checkin:${c.role}:${c.at.getTime()}`, from: c.role, body, at: c.at.toISOString() });
  }
  items.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  return items.slice(-limit);
}

/** A chat's messages as feed bubbles: reply quotes (a held message is never quoted) and his receipts, from records. */
async function messageItems(db: Database, chat: HqRoomChat, messages: RoomMessage[]): Promise<FeedMessage[]> {
  const byId = new Map(messages.map((m) => [m.id, m]));
  const mineIds = messages.filter((m) => m.from === "owner").map((m) => m.id);
  const { quotes, answered } = await timed(db, async (tx) => {
    // Replies to a message older than the feed still quote it.
    const missing = [...new Set(messages.map((m) => m.replyTo).filter((id): id is string => !!id && !byId.has(id)))];
    const quoteRows = missing.length ? await quotesFor(tx, chat, missing) : [];
    const answeredRows = mineIds.length
      ? await tx
          .select({ replyTo: hqRoomMessages.replyTo })
          .from(hqRoomMessages)
          .where(and(inArray(hqRoomMessages.replyTo, mineIds), ne(hqRoomMessages.fromRole, "owner"), eq(hqRoomMessages.held, false)))
      : [];
    return { quotes: quoteRows, answered: new Set(answeredRows.map((r) => r.replyTo)) };
  });
  const quoteOf = new Map<string, { from: HqRoomFrom; body: string }>([
    ...messages.map((m) => [m.id, { from: m.from, body: m.body }] as const),
    ...quotes.map((q) => [q.id, { from: q.from, body: q.body }] as const),
  ]);
  return messages.map((m) => {
    const q = m.replyTo ? quoteOf.get(m.replyTo) : undefined;
    return {
      type: "message",
      id: m.id,
      from: m.from,
      body: m.body,
      at: m.shownAt.toISOString(),
      quote: q ? { from: q.from, body: short(q.body, QUOTE_MAX) } : null,
      receipt: m.from !== "owner" ? null : answered.has(m.id) ? "answered" : m.pickedUpAt ? "seen" : "sent",
      to: m.from === "owner" ? m.recipients : null,
      level: m.level,
      brief: m.level === "understood" ? m.brief : null,
      answered: m.level === "question" && m.answeredAt !== null,
      sessionId: m.from === "owner" ? null : m.sessionId,
      pictureId: m.level === "done" ? m.pictureId : null,
    };
  });
}

async function quotesFor(tx: Tx, chat: HqRoomChat, ids: string[]) {
  const rows = await tx
    .select({ id: hqRoomMessages.id, from: hqRoomMessages.fromRole, body: hqRoomMessages.body, held: hqRoomMessages.held })
    .from(hqRoomMessages)
    .where(and(inArray(hqRoomMessages.id, ids), eq(hqRoomMessages.chat, chat)));
  // A held message is never quoted: it isn't out in the chat.
  return rows.filter((r) => !r.held);
}

/** One head's private line with him ("Just you two"), oldest first: their messages only. */
export async function privateFeed(db: Database, role: HqRole, opts: { limit?: number } = {}): Promise<FeedItem[]> {
  const limit = Math.min(Math.max(opts.limit ?? 60, 1), 200);
  return messageItems(db, role, await listRoomMessages(db, role, { limit }));
}

export type NeedsYou = { id: string; from: HqRole; ask: string; why: string; recommendation: string; createdAt: string };
export type HqHome = {
  /** The oldest card waiting for his answer, inline on Home. */
  needsYou: NeedsYou | null;
  /** The questions his team asked that he hasn't answered (held ones never count), oldest first. */
  questions: OpenQuestion[];
  /** How many things wait for him in all: the cards plus the open questions. */
  needsCount: number;
  /** The COO's latest catch-up, read aloud only on a tap. */
  catchUp: { body: string; at: string } | null;
};

/** Home: the one thing that needs him (the oldest card), how many wait, and the COO's latest catch-up. */
export async function hqHome(db: Database): Promise<HqHome> {
  return timed(db, async (tx) => {
    const NEEDS_YES = and(eq(hqApprovals.status, "pending"), isNotNull(hqApprovals.why));
    const [n] = await tx.select({ n: count() }).from(hqApprovals).where(NEEDS_YES);
    const [oldest] = await tx.select().from(hqApprovals).where(NEEDS_YES).orderBy(hqApprovals.createdAt).limit(1);
    const questions = await openQuestionsIn(tx);
    const [brief] = await tx.select({ body: hqBriefs.body, at: hqBriefs.createdAt }).from(hqBriefs).orderBy(desc(hqBriefs.createdAt)).limit(1);
    return {
      needsYou: oldest
        ? {
            id: oldest.id,
            from: oldest.role,
            ask: scrubHqText(oldest.title),
            why: scrubHqText(oldest.why ?? ""),
            recommendation: scrubHqText(oldest.recommendation ?? ""),
            createdAt: oldest.createdAt.toISOString(),
          }
        : null,
      questions,
      needsCount: (n?.n ?? 0) + questions.length,
      catchUp: brief ? { body: scrubHqText(brief.body), at: brief.at.toISOString() } : null,
    };
  });
}

/** When he last had the room open, from its cookie; before he ever has (or a bad value), only the last day counts as new. */
export function roomSeenSince(cookie: string | undefined, now: Date): Date {
  const seen = Number(cookie);
  const dayAgo = now.getTime() - 24 * 3_600_000;
  return new Date(Number.isFinite(seen) && seen > dayAgo - 30 * 24 * 3_600_000 && seen <= now.getTime() ? seen : dayAgo);
}

/** Team messages that reached the room after `since` (the Room tab's dot). His own words never count. */
export async function roomUnread(db: Database, since: Date): Promise<number> {
  return timed(db, async (tx) => {
    const [r] = await tx
      .select({ n: count() })
      .from(hqRoomMessages)
      .where(
        and(
          eq(hqRoomMessages.chat, "room"),
          eq(hqRoomMessages.held, false),
          shownInRoom("room"),
          ne(hqRoomMessages.fromRole, "owner"),
          gte(sql`coalesce(${hqRoomMessages.releasedAt}, ${hqRoomMessages.createdAt})`, since),
        ),
      );
    return Math.min(r?.n ?? 0, 99);
  });
}
