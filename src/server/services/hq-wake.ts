import type { Database } from "../db/client";
import type { HqRole } from "../db/schema";
import { isHqRole } from "../hq/team";
import { rateLimit } from "../rate-limit";
import { FIRE_BETA, FIRE_URL_RE, type FireConfig } from "./hq-desk-start";

/**
 * Waking a chat when the owner's words need someone (owner, 2026-11-30: "the replies can't be automatic, I need an
 * actual reply"). His message is saved either way; this only pokes the owner's own "HQ wake" scheduled task through its
 * API trigger so the COO's chat reads its inbox now instead of at its next pass. The fire text is only the message's id and the head it is for:
 * the chat reads his words (and the Chief of Staff's brief) from HQ itself, so nothing in the poke can change what runs.
 * It uses the owner's Claude subscription like any chat, never a paid API key.
 *
 * Set up by the owner only (docs/hq/wake-setup.md): HQ_WAKE_FIRE_URL and HQ_WAKE_FIRE_TOKEN on the server. Without them
 * nothing is sent and nothing breaks. The token is never logged or sent to a browser.
 */

/** At most this many wakes an hour (Claude allows 30 fires an hour per task): a burst of messages is one conversation. */
export const WAKES_PER_HOUR = 12;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function wakeConfig(env: Record<string, string | undefined> = process.env): FireConfig | null {
  const url = env.HQ_WAKE_FIRE_URL?.trim() ?? "";
  const token = env.HQ_WAKE_FIRE_TOKEN?.trim() ?? "";
  if (!FIRE_URL_RE.test(url) || !/^[A-Za-z0-9_-]{20,400}$/.test(token)) return null;
  return { url, token };
}

export type WakeResult = "sent" | "off" | "limited" | "refused" | "unreachable";

/** Pokes the wake task for one of his messages. Never throws: a wake that fails only means the chat reads it later. */
/** Who a message is for: the head on a private line, the COO for the room. */
export const wakeRoleFor = (chat: string): HqRole => (chat !== "room" && isHqRole(chat) ? chat : "assistant");

export async function wakeFor(
  db: Database,
  messageId: string,
  role: HqRole,
  opts: { config?: FireConfig | null; fetch?: typeof fetch } = {},
): Promise<WakeResult> {
  const config = opts.config === undefined ? wakeConfig() : opts.config;
  if (!config || !UUID.test(messageId) || !isHqRole(role)) return "off";
  try {
    const limit = await rateLimit(db, "hq-wake", WAKES_PER_HOUR, 3600);
    if (!limit.allowed) return "limited";
    const res = await (opts.fetch ?? fetch)(config.url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.token}`,
        "anthropic-beta": FIRE_BETA,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      // The id and who it is for: the woken chat reads HQ as that head (HQ_AS_ROLE) and answers there.
      body: JSON.stringify({ text: `${messageId} ${role}` }),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return "sent";
    // Never the response's own text: only that it was refused.
    console.error("[hq-wake] refused", res.status);
    return "refused";
  } catch (e) {
    console.error("[hq-wake] unreachable", e instanceof Error ? e.name : typeof e);
    return "unreachable";
  }
}
