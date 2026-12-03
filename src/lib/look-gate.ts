import { isEchoOf, isFillerTranscript } from "@/lib/voice-responses";

/**
 * "It never looks unless they tell it to" (owner, 2026-12-03), in code and not only in the prompt. The call model may ask to look, but a look runs
 * only when the person's most recent real spoken line in this call asks for it (within 30 seconds), or when the skyling asked "Want me to look at
 * your screen?" and a plain yes was the very next real line. Text on the screen, a video near the microphone or the model's own idea can never
 * pass it: only a line the call kept as the person speaking (never filler, noise or the skyling's own echo) counts. One spoken line lets exactly one
 * look through. Pure (the clock goes in), used by the page before it asks the shell, and mirrored on the server before a look is counted.
 */
export const LOOK_WINDOW_MS = 30_000;

/** Words that ask the skyling to look: English, Arabic and French. Whole-word checks for Latin script; Arabic words match as written. */
const ASK_WORDS =
  "look at|look now|look here|look for me|take a look|have a look|looking at|can you see|do you see|see this|see that|see my|see the page|screen|this page|the page|this tab|this window|what's on|whats on|what is on|what am i looking at|check this|check that|regarde|regardes|regardez|vois|écran|ecran|cette page|ce que je vois";
const ASK_LATIN = new RegExp(`(?:^|\\s)(?:${ASK_WORDS})(?=\\s|$)`, "i");
const ASK_ARABIC = /(شوف|شوفي|شايف|شايفة|اطلع|اطلعي|الشاشة|شاشتي|هالصفحة|هذه الصفحة|هاي الصفحة|شو هاد|ايش هاد|إيش هذا|ما هذا)/;
const YES_LATIN = /^(yes|yeah|yep|yup|ok|okay|sure|go ahead|please do|do it|oui|vas-y|vas y|ouais|d'accord)(?=\s|$)/i;
const YES_ARABIC = /^(آه|اه|أه|اي|أي|إي|ايوه|أيوه|تمام|ماشي|طيب|يلا)/;

const plain = (t: string) =>
  t
    .normalize("NFKC")
    .replace(/[ً-ْـ]/g, "")
    .replace(/[.,!?؟،"“”]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Whether a line asks the skyling to look at their screen. */
export function asksToLook(text: string): boolean {
  const t = plain(text);
  return !!t && (ASK_LATIN.test(t) || ASK_ARABIC.test(t));
}

/** Whether a line is a plain yes (it must be short: "yes" is an answer, a long sentence that begins with it is not). */
export function saysYes(text: string): boolean {
  const t = plain(text);
  if (!t || t.split(" ").length > 4) return false;
  return YES_LATIN.test(t) || YES_ARABIC.test(t);
}

/** Said to the model when a look is refused, so it asks instead of looking. */
export const LOOK_NOT_ASKED =
  'They haven\'t asked you to look, so nothing was looked at. If a look would help, ask them in their own language: "Want me to look at your screen?" and only look if they say yes.';

export function createLookGate() {
  let line: { text: string; at: number; used: boolean } | null = null;
  // the skyling asked, and no real line has come since
  let asked = false;
  let yesFor: { at: number; used: boolean } | null = null;
  return {
    /** A real spoken line of the person (the call kept it: not filler, not noise). The skyling's own echo is ignored. */
    heard(text: string, now: number, herWords = "") {
      if (!text.trim() || isFillerTranscript(text) || (herWords && isEchoOf(text, herWords))) return;
      line = { text, at: now, used: false };
      // the very next real line after the skyling asked: a plain yes lets one look through, anything else drops the question
      yesFor = asked && saysYes(text) ? { at: now, used: false } : null;
      asked = false;
    },
    /** The skyling asked "Want me to look at your screen?" (it is told to when a look is refused). */
    asked() {
      asked = true;
    },
    /** May a look run now? Using it spends the line: one spoken line lets exactly one look through. */
    take(now: number): { ok: true; via: "asked" | "yes" } | { ok: false } {
      if (line && !line.used && now - line.at <= LOOK_WINDOW_MS && asksToLook(line.text)) {
        line.used = true;
        return { ok: true, via: "asked" };
      }
      if (yesFor && !yesFor.used && now - yesFor.at <= LOOK_WINDOW_MS) {
        yesFor.used = true;
        return { ok: true, via: "yes" };
      }
      return { ok: false };
    },
  };
}

/** The server's mirror: the line the page sent with the tool call must itself ask for a look (or be a plain yes). */
export const lookAllowedFor = (userText: string | undefined) => !!userText && (asksToLook(userText) || saysYes(userText));
