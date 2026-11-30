import { z } from "zod";
import type { Database } from "../db/client";
import type { HqRole } from "../db/schema";
import type { Admin } from "../auth/admin";
import { cleanText, parse } from "../hq/validate";
import { TELL } from "../hq/wording";
import type { Mission } from "../hq/types";
import { createMission } from "./hq";
import { postSystemMessage, type RoomMessage } from "./hq-room";
import { storePreview } from "./hq-files";

/**
 * "Tell the team" from the real app (owner, 2026-11-29; IDEAS-APPROVED idea 5, HQ Track 1 step 7). Only the owner, from
 * an owner-only action: he long-presses empty space in LifeFlow (or taps the small button behind ?hq=1), says what to
 * change, and it lands in HQ as a mission for the head whose area the page is, with a note in the room. What goes along
 * is only what he sends: the page's path (never its query string), his screen size and theme, his words, and a picture
 * he picked himself (the same rules as /api/hq/files: png, jpeg or webp by its own bytes, max 2 MB). Nothing is captured
 * on its own and no other person's data is read. No AI is called.
 */

/** Whose area a page is: the head's key in the roster. Everything else goes to the COO, who routes it. */
export type TellHead = "cfo" | "cto" | "coo";
const HEAD_TITLE: Record<TellHead, string> = { cfo: "CFO", cto: "CTO", coo: "COO" };

/** The page's path as sent: query string and hash cut off, one leading slash, plain characters only. */
export function cleanPath(raw: string): string {
  const p = String(raw ?? "")
    .split(/[?#]/)[0]
    .trim();
  if (!p.startsWith("/") || p.startsWith("//") || p.length > 200 || !/^\/[\w\-./~%]*$/.test(p)) return "/";
  return p;
}

const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/** The simple map: /money to the CFO, /admin and /hq to the CTO, anything else to the COO to route. */
export function headForPath(path: string): TellHead {
  const p = cleanPath(path);
  if (under(p, "/money")) return "cfo";
  if (under(p, "/admin") || under(p, "/hq")) return "cto";
  return "coo";
}

/**
 * The department that gets the mission. The CFO's seat has no department yet (hiring one is the owner's card), so a
 * Money change waits with the COO, who passes it on; the mission still says it's for the CFO.
 */
export function roleForHead(head: TellHead): HqRole {
  return head === "cto" ? "developer" : "assistant";
}

/** A page's plain name for the room ("Today", "Money", "School"), never its path (the voice check refuses paths). */
export function pageName(path: string): string {
  const p = cleanPath(path);
  if (p === "/") return "Today";
  const first = p.split("/")[1] ?? "";
  const named: Record<string, string> = { jarvis: "the skyling's page", hq: "Headquarters", admin: "Headquarters", habits: "Health" };
  if (named[first]) return named[first];
  const word = first.replace(/[^a-z]+/gi, " ").trim();
  return word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : "Today";
}

export const TELL_WORDS_MAX = 1000;

const tellInput = z
  .object({
    path: z.string().max(2000),
    width: z.number().int().min(1).max(20000),
    height: z.number().int().min(1).max(20000),
    theme: z.enum(["light", "dark"]),
    words: z
      .string()
      .transform(cleanText)
      .pipe(z.string().min(1, "is required").max(TELL_WORDS_MAX, `is too long (max ${TELL_WORDS_MAX})`)),
  })
  .strict();

export type TellInput = z.input<typeof tellInput>;
export type TellResult = { mission: Mission; message: RoomMessage; head: TellHead; pictureId: string | null };

/** The mission's title: the start of his words, on one line. */
function titleFrom(words: string): string {
  const line = words.replace(/\s+/g, " ").trim();
  return line.length <= 140 ? line : `${line.slice(0, 139).trimEnd()}…`;
}

/**
 * Saves his words as a mission for the right head and puts a note in the room. `picture` is the file he picked, as raw
 * bytes with its declared type, or null. Throws HqError with a plain reason when something he sent can't be used.
 */
export async function tellTheTeam(
  db: Database,
  admin: Pick<Admin, "email">,
  input: TellInput,
  picture: { bytes: Uint8Array; type: string | null } | null = null,
): Promise<TellResult> {
  const d = parse(tellInput, input);
  const path = cleanPath(d.path);
  const head = headForPath(path);
  const role = roleForHead(head);
  const pic = picture && picture.bytes.length ? await storePreview(db, picture.bytes, picture.type) : null;
  const routed = head === "cfo" ? TELL.forCfo : head === "coo" ? TELL.forCoo : null;
  const detail = [
    TELL.detailIntro,
    `Page: ${path}`,
    `Screen: ${d.width} x ${d.height}`,
    `Theme: ${d.theme}`,
    `For: ${HEAD_TITLE[head]}${routed ? ` (${routed})` : ""}`,
    pic ? `Screenshot: /admin/hq/files/${pic.id}` : "Screenshot: none",
    "",
    "His words:",
    d.words,
  ].join("\n");
  const links = [{ label: "The page", url: path }, ...(pic ? [{ label: "His screenshot", url: `/admin/hq/files/${pic.id}` }] : [])];
  const mission = await createMission(db, { kind: "owner", email: admin.email }, { role, title: titleFrom(d.words), detail, links });
  const message = await postSystemMessage(db, { kind: "system", body: TELL.roomNote(HEAD_TITLE[head], head !== "cto", pageName(path)), missionId: mission.id });
  return { mission, message, head, pictureId: pic?.id ?? null };
}
