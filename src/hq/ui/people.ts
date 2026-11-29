import type { PixelName } from "@/components/pixel/art";
import type { HqRole, HqRoomFrom } from "@/server/db/schema";

/**
 * Who is who in the room (PRODUCT.md, owner 2026-11-29): titles in the group chat, names only on the Team page. Each
 * head has a pixel picture from the app's own set (no stock icons).
 */
export const ROOM_TITLE: Record<HqRole, string> = {
  assistant: "COO",
  developer: "CTO",
  designer: "Chief Design Officer",
  researcher: "Head of Research",
  marketing: "CMO",
  qa: "Quality & Security",
  support: "Customer Feedback",
  ailab: "Chief AI Officer",
};

export const ROOM_ICON: Record<HqRole, PixelName> = {
  assistant: "flag",
  developer: "cog",
  designer: "pencil",
  researcher: "find",
  marketing: "video",
  qa: "shield",
  support: "chat",
  ailab: "wand",
};

export const titleOf = (from: HqRoomFrom): string => (from === "owner" ? "You" : from === "system" ? "Headquarters" : ROOM_TITLE[from]);
export const iconOf = (from: HqRoomFrom): PixelName => (from === "owner" ? "person" : from === "system" ? "today" : ROOM_ICON[from]);

/** The cookie the Room tab's dot reads: when he last had the room open (milliseconds). */
export const ROOM_SEEN_COOKIE = "hq_room_seen";
