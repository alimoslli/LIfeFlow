import { eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { hqRoomMessages, type HqRole, type HqRoomChat } from "../db/schema";
import { EMPLOYEES, employee, isHqRole } from "../hq/team";
import { hqHostFrom, hqOrigin } from "@/lib/hq-host";
import { normalizePhone, sendSms, toSmsText, validTwilioRequest } from "../integrations/twilio";
import { rateLimit } from "../rate-limit";
import { postOwnerMessage, type RoomMessage } from "./hq-room";
import { wakeFor, type WakeResult } from "./hq-wake";

/**
 * A WhatsApp line into Headquarters (owner's yes, 2026-12-03, through LF Managing Agents): one business contact, "LifeFlow
 * HQ". The owner's WhatsApp message becomes his message in the room (or one head's private line with "@name"), and the
 * existing wake pokes the chat it is for. A head's reply to one of those messages goes back to his WhatsApp, its name first.
 *
 * Kept safe:
 * - Twilio's signature is checked, and only the owner's own number, to this business number, is taken; anything else is
 *   dropped without a word.
 * - His text is only ever a message in the room, saved like the ones he types in HQ. Nothing in it changes what runs.
 * - Out goes only to his number, plain text, the scrubbed room text (HQ never holds app users' content), and only inside
 *   WhatsApp's 24-hour window after his last message.
 * - Off until the owner sets it up (docs/hq/whatsapp-setup.md): without every setting nothing is taken or sent.
 * No model is called here.
 */

export type HqWhatsappConfig = {
  accountSid: string;
  authToken: string;
  /** The business number, E.164. */
  from: string;
  /** The owner's own WhatsApp number, E.164: the only one taken in and the only one written to. */
  owner: string;
  appUrl: string;
  /** Where Twilio's webhook lives and what its signature covers: Headquarters' own address when HQ_HOST is set (the app address 404s /api/hq), else APP_URL. */
  webhookBase: string;
};

/** The webhook Twilio calls. The signature covers this exact address. */
export const WHATSAPP_PATH = "/api/hq/whatsapp";
/** WhatsApp lets a business write freely only this long after the person's last message. */
export const WHATSAPP_WINDOW_MS = 24 * 3_600_000;
/** His messages, at most, per hour (the wakes have their own cap). */
export const WHATSAPP_IN_PER_HOUR = 60;
/** Replies sent to him, at most, per hour: a chatty or looping head can't run up Twilio or get the sender flagged. */
export const WHATSAPP_OUT_PER_HOUR = 30;
/** Messages between heads never leave HQ, even when they answer his message. */
const BETWEEN = new Set(["hand_off", "blocked", "disagreement", "win"]);
/** A reply's words, at most (WhatsApp takes 1,600). */
const REPLY_MAX = 1200;
/** His WhatsApp messages are saved with this client id prefix, so a Twilio retry is one message and a reply knows its door. */
const CLIENT_PREFIX = "wa:";

const strip = (v: string | undefined) => (v ?? "").trim().replace(/^whatsapp:/, "");

export function hqWhatsappConfig(env: Record<string, string | undefined> = process.env): HqWhatsappConfig | null {
  const accountSid = env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = env.TWILIO_AUTH_TOKEN?.trim();
  const from = normalizePhone(strip(env.HQ_WHATSAPP_FROM));
  const owner = normalizePhone(strip(env.HQ_WHATSAPP_OWNER));
  const appUrl = env.APP_URL?.trim().replace(/\/$/, "");
  if (!accountSid || !authToken || !from || !owner || !appUrl || from === owner) return null;
  // HQ's number is its own: never the one app users text their skyling on (that door is /api/sms/inbound).
  const appNumbers = [env.TWILIO_PHONE_NUMBER, env.TWILIO_WHATSAPP_NUMBER].map((v) => normalizePhone(strip(v)));
  if (appNumbers.includes(from)) return null;
  const hq = hqHostFrom(env);
  return { accountSid, authToken, from, owner, appUrl, webhookBase: hq ? hqOrigin(hq) : appUrl };
}

/** What an "@name" may say for each head: its title, squashed, plus the short names he'd type. */
const ALIASES: Record<HqRole, string[]> = {
  assistant: ["coo"],
  developer: ["engineering", "engineer", "eng", "dev", "developer"],
  designer: ["design", "designer", "product", "productdesign"],
  researcher: ["research", "researcher", "insights", "researchinsights"],
  marketing: ["marketing", "marketinggrowth", "growth"],
  qa: ["qa", "quality", "security", "qualitysecurity"],
  support: ["support", "cs", "customersuccess", "success"],
  ailab: ["ailab", "lab", "ai"],
  finance: ["finance", "cfo", "money"],
};
const squash = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

/** The head an "@name" names, or null. */
export function headNamed(name: string): HqRole | null {
  const n = squash(name);
  if (!n) return null;
  for (const e of EMPLOYEES) if (squash(e.title) === n || ALIASES[e.role]?.includes(n)) return e.role;
  return null;
}

/**
 * Where one of his WhatsApp messages goes: "@CFO text" is the Finance head's private line; anything else (no @, or an
 * @name that isn't a head) is the room, for the COO. The words are kept as he wrote them, minus a recognised @name.
 */
export function routeOf(raw: string): { chat: HqRoomChat; role: HqRole; text: string } {
  const text = raw.trim();
  const m = /^@([A-Za-z][\w&-]{0,30})[\s,:]+([\s\S]*)$/.exec(text);
  const role = m ? headNamed(m[1]) : null;
  if (m && role && m[2].trim()) return role === "assistant" ? { chat: "room", role, text: m[2].trim() } : { chat: role, role, text: m[2].trim() };
  return { chat: "room", role: "assistant", text };
}

const same = (a: string, b: string) => a.length === b.length && a === b;

export type TakeResult = { status: "dropped" } | { status: "taken"; messageId: string; role: HqRole; replayed: boolean; wake: WakeResult | "replayed" };

/**
 * One request from Twilio. Returns "dropped" for anything that isn't a signed message from the owner to the business
 * number, with words; otherwise saves it as his message and wakes the chat it is for (never for a retry).
 */
export async function takeWhatsappMessage(
  db: Database,
  cfg: HqWhatsappConfig,
  params: Record<string, string>,
  signature: string | null,
  opts: { now?: Date; wake?: typeof wakeFor } = {},
): Promise<TakeResult> {
  if (!validTwilioRequest(cfg.authToken, `${cfg.webhookBase}${WHATSAPP_PATH}`, params, signature)) return { status: "dropped" };
  // Only WhatsApp, only from his number, only to this business number, only for this Twilio account.
  if (!same(params.From ?? "", `whatsapp:${cfg.owner}`) || !same(params.To ?? "", `whatsapp:${cfg.from}`)) return { status: "dropped" };
  if (params.AccountSid && !same(params.AccountSid, cfg.accountSid)) return { status: "dropped" };
  const sid = params.MessageSid || params.SmsMessageSid || "";
  const body = (params.Body ?? "").trim();
  if (!/^[A-Za-z0-9]{10,64}$/.test(sid) || !body) return { status: "dropped" };
  if (!(await rateLimit(db, "hq-whatsapp-in", WHATSAPP_IN_PER_HOUR, 3600)).allowed) return { status: "dropped" };

  const route = routeOf(body);
  const { message, replayed } = await postOwnerMessage(
    db,
    { email: "whatsapp" },
    { chat: route.chat, text: route.text.slice(0, 1000), clientId: `${CLIENT_PREFIX}${sid}` },
    opts.now,
  );
  if (replayed) return { status: "taken", messageId: message.id, role: route.role, replayed, wake: "replayed" };
  const wake = await (opts.wake ?? wakeFor)(db, message.id, route.role);
  return { status: "taken", messageId: message.id, role: route.role, replayed, wake };
}

export type RelayResult = "sent" | "off" | "not_for_whatsapp" | "window_closed" | "limited" | "failed";

/**
 * Sends a head's reply to his WhatsApp when it answers one of his WhatsApp messages and is out in the room. Only words for
 * him: never a message between heads, never one addressed to other heads, never an answer to a message older than
 * WhatsApp's 24-hour window. Never throws: a reply that can't go stays in HQ, where he reads it anyway.
 */
export async function relayToWhatsapp(
  db: Database,
  message: RoomMessage,
  opts: { config?: HqWhatsappConfig | null; send?: typeof sendSms; now?: Date } = {},
): Promise<RelayResult> {
  const cfg = opts.config === undefined ? hqWhatsappConfig() : opts.config;
  if (!cfg) return "off";
  if (message.held || !message.replyTo || !isHqRole(message.from)) return "not_for_whatsapp";
  if ((message.level && BETWEEN.has(message.level)) || message.recipients?.length) return "not_for_whatsapp";
  try {
    const [asked] = await db
      .select({ from: hqRoomMessages.fromRole, clientId: hqRoomMessages.clientId, at: hqRoomMessages.createdAt })
      .from(hqRoomMessages)
      .where(eq(hqRoomMessages.id, message.replyTo));
    if (!asked || asked.from !== "owner" || !asked.clientId?.startsWith(CLIENT_PREFIX)) return "not_for_whatsapp";
    const now = opts.now ?? new Date();
    // The message it answers must itself be inside the window, so a late answer never lands out of the blue days later.
    if (now.getTime() - asked.at.getTime() > WHATSAPP_WINDOW_MS) return "window_closed";
    if (!(await rateLimit(db, "hq-whatsapp-out", WHATSAPP_OUT_PER_HOUR, 3600)).allowed) return "limited";
    const text = `${employee(message.from).title}: ${toSmsText(message.body, REPLY_MAX)}`;
    await (opts.send ?? sendSms)(
      { accountSid: cfg.accountSid, authToken: cfg.authToken, from: cfg.from, appUrl: cfg.appUrl, whatsappFrom: cfg.from },
      `whatsapp:${cfg.owner}`,
      text,
    );
    return "sent";
  } catch (e) {
    console.error("[hq-whatsapp] reply not sent", e instanceof Error ? e.name : typeof e);
    return "failed";
  }
}
