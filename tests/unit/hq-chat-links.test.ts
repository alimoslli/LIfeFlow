import { describe, expect, it } from "vitest";
import { buildChatLinks, chatForMessage, knownChatUrl, pickChat, type ChatRow } from "@/server/hq/chat-links";
import { chatUrl } from "@/server/hq/team";

const now = new Date("2026-12-01T15:00:00Z");
const ago = (min: number) => new Date(now.getTime() - min * 60_000);
const row = (over: Partial<ChatRow> & { id: string }): ChatRow => ({
  role: "developer",
  isPrimary: false,
  status: "idle",
  liveState: null,
  liveLine: null,
  liveAt: null,
  lastCheckinAt: ago(60),
  ...over,
});

describe("which chat HQ opens for a head", () => {
  it("prefers the chat that is busy right now, with its live line", () => {
    const rows = [
      row({ id: "session_main_chat_1", isPrimary: true }),
      row({ id: "session_busy_chat_2", liveState: "busy", liveLine: "Fixing sync", liveAt: ago(1) }),
    ];
    expect(pickChat(rows, "developer", now)).toEqual({ id: "session_busy_chat_2", url: chatUrl("session_busy_chat_2"), live: "Fixing sync" });
  });
  it("else the main chat, then the newest check-in", () => {
    const rows = [row({ id: "session_newer_chat_1", lastCheckinAt: ago(5) }), row({ id: "session_main_chat_2", isPrimary: true, lastCheckinAt: ago(500) })];
    expect(pickChat(rows, "developer", now)?.id).toBe("session_main_chat_2");
    expect(pickChat(rows, "developer", now)?.live).toBeNull();
    expect(pickChat([rows[0]], "developer", now)?.id).toBe("session_newer_chat_1");
  });
  it("is null with no chat, an archived one, a stale live line only, or another head's", () => {
    expect(pickChat([], "developer", now)).toBeNull();
    expect(pickChat([row({ id: "session_archived_1", status: "archived", isPrimary: true })], "developer", now)).toBeNull();
    expect(pickChat([row({ id: "session_other_chat_1", role: "marketing" })], "developer", now)).toBeNull();
    const stale = row({ id: "session_stale_chat_1", liveState: "busy", liveAt: ago(300) });
    expect(pickChat([stale], "developer", now)?.live).toBeNull();
  });
  it("never offers an id that is not shaped like a chat", () => {
    expect(pickChat([row({ id: "x y/../z", isPrimary: true })], "developer", now)).toBeNull();
  });
  it("counts a desk task's own chat for the department of its mission", () => {
    const task = row({ id: "session_desk_task_1", role: null, liveState: "busy", liveLine: "Working", liveAt: ago(1) });
    const links = buildChatLinks([task], ["developer", "marketing"], now, new Map([["session_desk_task_1", "marketing"]]));
    expect(links.byRole.marketing?.id).toBe("session_desk_task_1");
    expect(links.byRole.developer).toBeUndefined();
  });
});

describe("the chat behind a message or a mission", () => {
  const links = buildChatLinks(
    [row({ id: "session_main_chat_1", isPrimary: true }), row({ id: "session_other_chat_9", role: "qa" })],
    ["developer", "qa"],
    now,
  );
  it("uses the message's own known session, else its head's chat", () => {
    expect(chatForMessage(links, "developer", "session_other_chat_9")).toBe(chatUrl("session_other_chat_9"));
    expect(chatForMessage(links, "developer", "session_unknown_77")).toBe(chatUrl("session_main_chat_1"));
    expect(chatForMessage(links, "developer", null)).toBe(chatUrl("session_main_chat_1"));
  });
  it("gives nothing for him, HQ's notes, Duet or a head with no chat", () => {
    expect(chatForMessage(links, "owner", null)).toBeNull();
    expect(chatForMessage(links, "system", null)).toBeNull();
    expect(chatForMessage(links, "staff", null)).toBeNull();
    expect(chatForMessage(links, "marketing", null)).toBeNull();
  });
  it("links a reported session only when HQ knows it", () => {
    expect(knownChatUrl(links, "session_main_chat_1")).toBe(chatUrl("session_main_chat_1"));
    expect(knownChatUrl(links, "session_made_up_1")).toBeNull();
    expect(knownChatUrl(links, null)).toBeNull();
  });
});
