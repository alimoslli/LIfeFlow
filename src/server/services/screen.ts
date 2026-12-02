import { imageMagicOk, parseImageDataUrl, SCREEN_MAX_BYTES } from "@/lib/screen";
import type { SessionUser } from "../auth/sessions";
import { HttpError } from "../http";
import { AiRefusedError, reserveAi, subjectFor } from "./ai-gate";
import { recordAiQuiet } from "./ai-usage";

/**
 * The sees-your-screen moment's server side (owner's yes, 2026-12-02). A picture of the person's screen arrives as a data URL, is checked,
 * handed to ONE model call and dropped: nothing here writes it anywhere (no table, no file, no log), and nothing keeps it after the request.
 */

/** A picture the browser or the Mac app sent: JPEG or PNG, really that format, at most 2 MB. Anything else is refused in plain words. */
export function screenImage(raw: unknown): { mimeType: "image/jpeg" | "image/png"; base64: string } {
  const img = parseImageDataUrl(raw);
  if (!img || !imageMagicOk(img.mimeType, img.base64)) throw new HttpError(400, "I couldn't use that picture. Try looking again.");
  if (img.bytes > SCREEN_MAX_BYTES) throw new HttpError(413, "That picture is too big. Try circling a smaller part.");
  return { mimeType: img.mimeType, base64: img.base64 };
}

/**
 * Counts one look against the person's day (20 while testing, the gate's `screen` feature): refused work throws an AiRefusedError whose
 * message is the plain wording (never a setting, model or number of tokens). Counted at once: a look is one picture taken and sent.
 */
export async function takeLook(user: SessionUser, record?: { provider: string; model: string | null; conversationId?: string | null }): Promise<void> {
  const subject = await subjectFor(user.id, {
    id: user.id,
    timezone: user.timezone,
    plan: user.plan,
    accountKind: user.accountKind,
    preferences: user.preferences,
  });
  const hold = await reserveAi(subject, { feature: "screen" });
  await hold.settle();
  // a look whose model work is counted elsewhere (a chat turn, a reading) leaves no row of its own; a spoken look's only record is this one (numbers only)
  if (record)
    await recordAiQuiet({
      userId: user.id,
      feature: "screen",
      door: "screen",
      provider: record.provider,
      model: record.model,
      conversationId: record.conversationId,
    });
}

/** The status a refused look answers with (a person's own limit is 429, the company's pause is 503, as chat does). */
export const refusedStatus = (e: AiRefusedError) => (e.refusal.scope === "company" ? 503 : 429);
