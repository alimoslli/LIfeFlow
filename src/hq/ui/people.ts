import type { PixelName } from "@/components/pixel/art";
import { HQ_ROLES, type HqRole, type HqRoomFrom } from "@/server/db/schema";
import { headOf, STAFF } from "./roster";

/**
 * Who is who in the room (PRODUCT.md, owner 2026-11-29): titles in the group chat, names in a head's sheet. Both come
 * from the one roster (roster.ts), with each head's face (public/hq/people) and pixel picture (the app's own set).
 */
export const ROOM_TITLE = Object.fromEntries(HQ_ROLES.map((r) => [r, headOf(r).title])) as Record<HqRole, string>;
export const ROOM_ICON = Object.fromEntries(HQ_ROLES.map((r) => [r, headOf(r).icon])) as Record<HqRole, PixelName>;

export const titleOf = (from: HqRoomFrom): string =>
  from === "owner" ? "You" : from === "system" ? "Headquarters" : from === "staff" ? STAFF.title : ROOM_TITLE[from];
export const iconOf = (from: HqRoomFrom): PixelName =>
  from === "owner" ? "person" : from === "system" ? "today" : from === "staff" ? STAFF.icon : ROOM_ICON[from];
/** A face chip's picture: the owner's own, or the head's. HQ's own notes have none (they keep the pixel sun). */
export const faceOf = (from: HqRoomFrom): string | null =>
  from === "owner" ? "/hq/people/you.webp" : from === "system" ? null : `/hq/people/${from === "staff" ? STAFF.pic : headOf(from).pic}.webp`;
/** A desk's picture, working or off. */
export const deskPic = (pic: string, working: boolean) => `/hq/desks/${pic}-${working ? "working" : "off"}.webp`;

/** The cookie the room's "new" count reads: when he last had the room in view (milliseconds). */
export const ROOM_SEEN_COOKIE = "hq_room_seen";
