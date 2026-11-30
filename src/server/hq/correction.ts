/**
 * "Say it once, it's a rule" (owner, 2026-11-29; IDEAS-APPROVED.md idea 7; Track 1 step 8). Whether one of the owner's own
 * messages reads like a correction, so his bubble can offer "Make this a rule for everyone?". Plain word checks only, never
 * AI: the offer is a guess, and nothing is saved until he taps it.
 */

/** The words and phrases that make a message read like a correction (case and curly apostrophes don't matter). */
export const CORRECTION_WORDS = ["never", "always", "don't", "dont", "do not", "stop", "no more", "from now on", "i don't like", "i dont like"] as const;

const PATTERN = new RegExp(`(^|[^a-z'])(${CORRECTION_WORDS.map((w) => w.replace(/ /g, "\\s+")).join("|")})(?=$|[^a-z'])`, "i");

/** True when the words read like a correction: one of `CORRECTION_WORDS` stands on its own (never inside another word). */
export function looksLikeCorrection(text: string | null | undefined): boolean {
  if (!text) return false;
  const s = text.replace(/[‘’ʼ]/g, "'").toLowerCase();
  return PATTERN.test(s);
}
