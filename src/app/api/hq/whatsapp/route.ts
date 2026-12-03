import { getDb } from "@/server/db/client";
import { readLimitedBody } from "@/server/http";
import { HqError } from "@/server/hq/validate";
import { hqWhatsappConfig, takeWhatsappMessage } from "@/server/services/hq-whatsapp";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** An empty answer: Twilio sends nothing back, and a stranger learns nothing about what happened. */
const EMPTY = () => new Response('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', { headers: { "content-type": "text/xml" } });

/**
 * Twilio calls this for every WhatsApp message to HQ's business number (owner's yes, 2026-12-03). Off (404) until the
 * owner sets it up. Everything that isn't a signed message from his own number is dropped with the same empty answer.
 */
export async function POST(req: Request) {
  const cfg = hqWhatsappConfig();
  if (!cfg) return new Response("Not found", { status: 404 });
  // Counted as it streams in, before any check: a stranger can't make it read more than this.
  const raw = await readLimitedBody(req, 20_000).catch(() => null);
  if (raw === null) return EMPTY();
  const params = Object.fromEntries(new URLSearchParams(raw)) as Record<string, string>;
  try {
    await takeWhatsappMessage(getDb(), cfg, params, req.headers.get("x-twilio-signature"));
  } catch (e) {
    // A message HQ refuses (empty after cleaning, say) is dropped; anything else is a real error.
    if (!(e instanceof HqError)) console.error("[hq-whatsapp] in failed", e instanceof Error ? e.name : typeof e);
  }
  return EMPTY();
}
