import { norm } from "../services/memory";

/** The words that count as asking about health data. Feeling words ("tired", "overwhelmed") are deliberately not here. */
export const HEALTH_WORDS = /\bsleep|\bslept\b|\bsteps\b|workout|exercise|health|heart rate|\bweight\b|calories|\bgym\b/;

/** True when the person's own words ask about their health data. Reads the text through `norm()` like the other checks. */
export function asksAboutHealth(text: string): boolean {
  return HEALTH_WORDS.test(norm(text).toLowerCase());
}
