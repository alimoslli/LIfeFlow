import { isFillerTranscript } from "@/lib/voice-responses";

/**
 * The one small line the skyling's bubble shows during a call on LifeFlow for Mac (owner's yes, 2026-12-03): what it heard from the person, or what
 * the skyling is saying as it says it. One line at a time (the newer replaces the older), never more than two short lines of plain text, gone a few
 * seconds after the turn. Pure, so the rules are tested without a call.
 */
export type CaptionLine = { who: "you" | "her"; text: string; final: boolean };

/** About two lines in the bubble at the normal text size; the end of a long sentence is what is being said now, so the start is cut. */
export const CAPTION_MAX_CHARS = 90;
/** How long a finished line stays, and how long a line that is still coming (or whose end never came) stays. */
export const CAPTION_STAY_MS = 4000;
export const CAPTION_LIVE_MS = 8000;

/** Plain text of one caption: no markdown marks, links or control characters, one space between words, the last words when it is long. */
export function captionText(raw: string, max = CAPTION_MAX_CHARS): string {
  const plain = raw
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_`#>~]+/g, " ")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= max) return plain;
  const tail = plain.slice(plain.length - (max - 1));
  // start on a whole word
  const space = tail.indexOf(" ");
  return `…${space > 0 && space < 20 ? tail.slice(space + 1) : tail}`;
}

/**
 * The line to show after something was heard or said. A heard line the call dropped as noise never reaches here (the call filters it), and an
 * empty or filler-only one (a stray "um") changes nothing, so a line already showing is never replaced by nothing.
 */
export function nextCaption(prev: CaptionLine | null, ev: { who: "you" | "her"; text: string; final: boolean }): CaptionLine | null {
  const text = captionText(ev.text);
  if (!text) return prev;
  if (ev.who === "you" && isFillerTranscript(ev.text)) return prev;
  return { who: ev.who, text, final: ev.final };
}

/** How long a line stays before it fades. */
export const stayFor = (c: CaptionLine) => (c.final ? CAPTION_STAY_MS : CAPTION_LIVE_MS);
