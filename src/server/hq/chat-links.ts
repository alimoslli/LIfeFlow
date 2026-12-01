import { chatUrl } from "./team";
import { liveNow } from "./state";
import type { HqRole } from "../db/schema";

/**
 * Which Claude Code chat to open for a head (owner, 2026-12-01: "I can take the info from headquarters and reply in Claude
 * Code for an instant reply"). Only a real chat HQ already knows (a row in `hq_chats`), never a guess: a chat that is busy
 * right now first (its live line comes along), else the head's main chat, else the one that checked in last. Archived
 * chats are never offered. A head with none gets no link. Plain data and pure, so the tests can seed any mix.
 */
export type ChatRow = {
  id: string;
  role: HqRole | null;
  isPrimary: boolean;
  status: string;
  liveState: string | null;
  liveLine: string | null;
  liveAt: Date | null;
  lastCheckinAt: Date | null;
};
export type ChatLink = { id: string; url: string; /** What the chat is doing right now, when it is busy. */ live: string | null };
export type ChatLinks = { byRole: Partial<Record<HqRole, ChatLink>>; known: Record<string, string> };

const REAL_ID = /^[A-Za-z0-9_-]{8,128}$/;
const at = (d: Date | null) => d?.getTime() ?? 0;

/** The chat to open for one head, or null. `roleOf` maps a chat with no department to the one its mission is for. */
export function pickChat(rows: ChatRow[], role: HqRole, now: Date, roleOf: (c: ChatRow) => HqRole | null = (c) => c.role): ChatLink | null {
  const mine = rows.filter((c) => c.status !== "archived" && REAL_ID.test(c.id) && roleOf(c) === role);
  const busy = mine.filter((c) => liveNow(c, now)).sort((a, b) => at(b.liveAt) - at(a.liveAt));
  const pick = (c: ChatRow, live: string | null): ChatLink => ({ id: c.id, url: chatUrl(c.id), live });
  if (busy[0]) return pick(busy[0], liveNow(busy[0], now));
  const main = mine.filter((c) => c.role === role).sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || at(b.lastCheckinAt) - at(a.lastCheckinAt));
  return main[0] ? pick(main[0], null) : null;
}

/** Every head's chat, and every chat HQ knows by id (so a link built from a message or a mission is checked against a real one). */
export function buildChatLinks(rows: ChatRow[], roles: readonly HqRole[], now: Date, missionRole: Map<string, HqRole> = new Map()): ChatLinks {
  const byRole: ChatLinks["byRole"] = {};
  const roleOf = (c: ChatRow) => c.role ?? missionRole.get(c.id) ?? null;
  for (const r of roles) {
    const l = pickChat(rows, r, now, roleOf);
    if (l) byRole[r] = l;
  }
  const known: Record<string, string> = {};
  for (const c of rows) if (c.status !== "archived" && REAL_ID.test(c.id)) known[c.id] = chatUrl(c.id);
  return { byRole, known };
}

/** A chat id someone reported (a message's, a mission's) as a link, only when HQ knows that chat. */
export const knownChatUrl = (links: ChatLinks, id: string | null | undefined): string | null => (id ? (links.known[id] ?? null) : null);

/** The chat behind an agent's message: its own session when HQ knows it, else its head's chat. Never for him, HQ's notes or Duet. */
export function chatForMessage(links: ChatLinks, from: string, sessionId: string | null | undefined): string | null {
  if (from === "owner" || from === "system" || from === "staff") return null;
  return knownChatUrl(links, sessionId) ?? links.byRole[from as HqRole]?.url ?? null;
}
