import { and, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { memories, type MemoryBasis, type MemoryCategory, type MemoryStatus } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { notFound, ServiceError } from "./errors";

/**
 * Personal memory.
 *
 * Jarvis never decides on its own what is true about the user. It can only
 * *suggest* a memory, which stays `proposed` (and invisible to the model)
 * until the user approves it. The one exception is when the user's own
 * message explicitly asks to remember something — checked here on the
 * server against the user's text, not taken from the model's word.
 */

export const MEMORY_CATEGORIES = ["preference", "goal", "routine", "project", "fact", "temporary", "instruction"] as const;

/** At most this many suggestions wait for approval at once (prevents nagging). */
export const MAX_PENDING_SUGGESTIONS = 10;
/** A dismissed suggestion isn't suggested again for this long. */
const DISMISSAL_MEMORY_MS = 180 * 86_400_000;
const TEMPORARY_DEFAULT_MS = 14 * 86_400_000;

export const memoryInputSchema = z.object({
  content: z.string().trim().min(3).max(500),
  category: z.enum(MEMORY_CATEGORIES),
  /** Required for 'temporary' memories; optional otherwise. */
  expiresAt: z.coerce.date().nullish(),
});

function luhn(digits: string) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return sum % 10 === 0;
}

/**
 * Returns a reason when text looks like a secret or highly sensitive
 * identifier that should never be stored in assistant memory.
 */
export function sensitiveContentReason(raw: string): string | null {
  const text = norm(raw);
  if (/\b(sk|pk|rk)[-_][a-z0-9_-]{16,}/i.test(text) || /\b(api[_ -]?key|secret|token)\b\s*[:=]?\s*\S{12,}/i.test(text)) return "looks like an API key or token";
  if (/\bpass(word|code|phrase)?\b\s*(is|:|=)/i.test(text) || /\bpin\s*(is|:)\s*\d{3,}/i.test(text)) return "looks like a password or PIN";
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(text) || /\bssn\b/i.test(text)) return "looks like a Social Security number";
  for (const m of text.matchAll(/\b(?:\d[ -]?){13,19}\b/g)) if (luhn(m[0].replace(/\D/g, ""))) return "looks like a card number";
  if (/\b(routing|account)\s*(number|no\.?|#)\s*(is|:)?\s*\d{6,}/i.test(text)) return "looks like a bank account number";
  return null;
}

function assertNotSensitive(text: string) {
  const reason = sensitiveContentReason(text);
  if (reason) throw new ServiceError(`Not saved: this ${reason}. Sensitive data is never stored in memory.`, "forbidden");
}

// ---------------------------------------------------------------------------
// Explicit requests and similarity

/** Questions and statements that mention remembering without asking for it. */
const NOT_A_REQUEST = [
  /\b(do|did|does)\s+(you|he|she|they)\s+(still\s+|even\s+)?remember\b[^.!?\n]*\??/gi,
  /\b(i|we)\s+(don'?t\s+|do\s+not\s+|can'?t\s+|cannot\s+|couldn'?t\s+|never\s+|always\s+|just\s+)?(remember|forget)\b/gi,
  /\b(don'?t|do\s+not|didn'?t|did\s+not|can'?t|cannot)\s+remember\b/gi,
  // a question about how to say something, or someone else's words, is not the person correcting the skyling
  /\b(do|did|does|should|can|could|would|will|how\s+do)\s+(you|i|we|they|he|she)\s+(say|call)\b[^.!?\n]*\??/gi,
  /\b(he|she|they|people|everyone|my\s+\p{L}+|your\s+\p{L}+)\s+(says?|said|calls?|called|saying|calling)\b[^.!?\n]*/giu,
  /(?<!\p{L})(هو|هي|هم|صاحبي|صديقي|أمي|امي|بابا)\s+(بيقول|بتقول|بقولوا|قال|قالت)(?!\p{L})[^.!?\n]*/gu,
];

/**
 * Every check reads text through this first: compatibility forms folded (NFKC), zero-width and direction-control characters removed, and
 * look-alike letters (Cyrillic, Greek) turned into the Latin ones they imitate, so a word can't be hidden from a check by how it is typed.
 */
const LOOKALIKES: Record<string, string> = {
  а: "a",
  е: "e",
  о: "o",
  р: "p",
  с: "c",
  х: "x",
  у: "y",
  і: "i",
  ј: "j",
  ѕ: "s",
  ԁ: "d",
  һ: "h",
  ɡ: "g",
  ο: "o",
  ν: "v",
  α: "a",
  ε: "e",
  ι: "i",
  κ: "k",
  τ: "t",
  ρ: "p",
  А: "A",
  В: "B",
  Е: "E",
  К: "K",
  М: "M",
  Н: "H",
  О: "O",
  Р: "P",
  С: "C",
  Т: "T",
  Х: "X",
};
export function norm(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[­͏؜ᅟᅠ឴឵᠋-᠎​-‏‪-‮⁠-⁯ㅤ︀-️﻿]/g, "")
    .replace(/[аеорсхуіјѕԁһɡοναεικτρАВЕКМНОРСТХ]/g, (c) => LOOKALIKES[c] ?? c);
}

/** Words a correction may name: letters and digits, with an inner apostrophe or hyphen, never a quote. */
const W = String.raw`[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*`;
const Q1 = String.raw`["“«\x60‘']?`;
const Q2 = String.raw`["”»\x60’']?`;
/** The words that end a correction's own words: whatever follows them is not part of it and is never saved. */
const END = String.raw`(?:and|but|except|unless|or|when|if|so|because|then|also|while|without|plus|though|although|however|for|not|instead|rather)(?![\p{L}])`;
const WX = String.raw`(?!${END})${W}`;
/** Where a clause can start: the start, after punctuation, or after "no", "please", "and", ... */
const AT = String.raw`(?:(?<=^)|(?<=[.!?,;:\n]\s*)|(?<=(?<![\p{L}'])(?:no|nope|please|pls|actually|and|but|so|ok|okay|hey|well|now)[,\s]+))`;
/** What "call me ..." can be followed by without being a name. */
const NOT_A_NAME = String.raw`(?!(?:back|later|tonight|tomorrow|before|after|at|on|during|when|if|again|now|today|until|unless|anything|that|this|it|a|an|the|and|or|so|because|please|asap|soon|maybe|anytime|whenever|first|once|about|for|with|to|in|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|evening|noon|midnight)(?![\p{L}]))`;

type StylePattern = { re: RegExp; build: (m: RegExpExecArray) => string };

/** Removes every kind of quote from words someone typed, so what is stored can't be read two ways. */
const stripQuotes = (t: string) => t.replace(/["“”«»\x60]/g, "").replace(/^['’‘]+|['’‘]+$/g, "");
const clean = (...parts: (string | undefined)[]) =>
  parts
    .filter(Boolean)
    .map((x) => stripQuotes(x as string))
    .join(" ");
const sayOrCall = (v: string) => (/^say/i.test(v) ? "Say" : "Call it");

/**
 * The person correcting how the skyling talks or what to call things ("I say X for Y", "say X not Y", "call it X", "don't call me X",
 * "talk to me like ...", the same in Arabic). Each pattern captures only the pair itself; what is saved is built by the code from the
 * captured words, so nothing said after the pair ("and ...", "except ...") can be stored.
 */
const STYLE: StylePattern[] = [
  {
    re: new RegExp(
      String.raw`(?<![\p{L}'])i\s+(say|call\s+(?:it|that|this|them))\s+${Q1}(${W})${Q2}\s+(for|not|instead\s+of|rather\s+than)(?![\p{L}])\s+${Q1}(${WX}(?:\s+${WX})?)${Q2}`,
      "giu",
    ),
    build: (m) => `${sayOrCall(m[1])} "${clean(m[2])}" ${/^for$/i.test(m[3]) ? "for" : "instead of"} "${clean(m[4])}"`,
  },
  {
    re: new RegExp(
      String.raw`(?<![\p{L}'])(say|call\s+(?:it|that|this|them))\s+${Q1}(${W})(?:\s+(?!(?:not|instead|rather)(?![\p{L}]))(${W}))?${Q2}\s*,?\s+(?:not|instead\s+of|rather\s+than)\s+${Q1}(${WX}(?:\s+${WX})?)${Q2}`,
      "giu",
    ),
    build: (m) => `${sayOrCall(m[1])} "${clean(m[2], m[3])}" instead of "${clean(m[4])}"`,
  },
  {
    re: new RegExp(String.raw`${AT}call\s+(it|that|this|them)\s+${Q1}(?!(?:a|an|off|quits|it|that|this|them)(?![\p{L}]))(${W}(?:\s+${WX}){0,2})${Q2}`, "giu"),
    build: (m) => `Call it "${clean(m[2])}"`,
  },
  {
    re: new RegExp(String.raw`(?<![\p{L}'])(?:don'?t|do\s+not|never|stop)\s+(?:say|saying)\s+["“«'](\p{L}[\p{L}\p{N} '’-]{0,30})["”»']`, "giu"),
    build: (m) => `Don't say "${clean(m[1])}"`,
  },
  {
    re: new RegExp(String.raw`(?<![\p{L}'])stop\s+saying\s+(${WX})`, "giu"),
    build: (m) => `Don't say "${clean(m[1])}"`,
  },
  {
    re: new RegExp(String.raw`(?<![\p{L}'])(?:don'?t|do\s+not|never|stop)\s+call(?:ing)?\s+me\s+${NOT_A_NAME}${Q1}(${W})${Q2}`, "giu"),
    build: (m) => `Don't call me "${clean(m[1])}"`,
  },
  {
    re: new RegExp(String.raw`${AT}call\s+me\s+${NOT_A_NAME}${Q1}(${W})${Q2}`, "giu"),
    build: (m) => `Call me "${clean(m[1])}"`,
  },
  {
    re: new RegExp(String.raw`(?<![\p{L}'])(talk|speak)\s+to\s+me\s+((?:like|in|more|less|with)(?:\s+${WX}){1,4})`, "giu"),
    build: (m) => `${/^talk/i.test(m[1]) ? "Talk" : "Speak"} to me ${clean(m[2])}`,
  },
  // Arabic: "بقول X بدل/مش/لل Y" (I say X, not/for Y), "قول X مش Y", "ما تقول X", "ما تناديني X"
  {
    re: /(?<!\p{L})بقول\s+(?!لك|لي|له|لها|ليك|إلك|الك)([\p{L}\p{N}]+)\s+(?:بدل|مش|مو|وليس|عن|لل|ل)(?!\p{L})\s*([\p{L}\p{N}]+)/gu,
    build: (m) => `Say "${clean(m[1])}" instead of "${clean(m[2])}"`,
  },
  {
    re: /(?<!\p{L})(?:قول|قلي|قللي|احكي)\s+([\p{L}\p{N}]+)(?:\s+(?!مش|مو|بدل|وليس)([\p{L}\p{N}]+))?\s+(?:مش|مو|بدل|وليس)(?!\p{L})\s+([\p{L}\p{N}]+)/gu,
    build: (m) => `Say "${clean(m[1], m[2])}" instead of "${clean(m[3])}"`,
  },
  {
    re: /(?<!\p{L})(?:لا|ما|مش)\s+تقول(?:\s+لي)?\s+(?!و(?![\p{L}]))([\p{L}\p{N}]+(?:\s+[\p{L}\p{N}]+)?)/gu,
    build: (m) => `Don't say "${clean(m[1])}"`,
  },
  {
    re: /(?<!\p{L})(?:لا|ما|مش)\s+تناديني\s+(?:ب)?([\p{L}\p{N}]+)/gu,
    build: (m) => `Don't call me "${clean(m[1])}"`,
  },
];

function stripped(userText: string) {
  let text = norm(userText);
  for (const re of NOT_A_REQUEST) text = text.replace(re, " ");
  return text;
}

/** A request to write, answer or read something for them: the words "say X not Y" there are for the draft, not a correction of the skyling. */
const DRAFTING = [
  /(?:^|[.!?\n:]\s*|\b(?:please|pls|can you|could you|would you|and|then)\s+)(?:reply|respond|draft|write|compose|summari[sz]e|translate|rewrite|proofread|forward|answer|e-?mail|text|message)\b(?!\s+(?:me|us)\b)/i,
  /\b(?:in|for|to)\s+(?:the|this|that|my|an?)\s+(?:reply|response|draft|e-?mail|text|message|summary)\b/i,
  /(?<!\p{L})(رد|اكتب|ابعت|ارسل|أرسل|لخص|لخّص|ترجم|صيغ)(?!\p{L})/u,
];

/** Something pasted in (an email, a thread, a quoted block): text from someone else must never make a message count as a request. */
function looksPasted(raw: string): boolean {
  const text = norm(raw);
  return (
    text.length > 1500 ||
    /^\s*>/m.test(text) ||
    /^-{2,}\s*(original|forwarded)/im.test(text) ||
    (text.match(/^(from|to|subject|sent|cc|bcc|date):\s/gim) ?? []).length >= 2
  );
}

const aboutDrafting = (text: string) => DRAFTING.some((re) => re.test(text));

/** The corrections in the message (at most two), built by the code from the captured words; empty for a drafting ask or something pasted. */
function styleCorrections(userText: string): string[] {
  if (looksPasted(userText)) return [];
  const text = stripped(userText);
  if (aboutDrafting(text)) return [];
  const found: { at: number; end: number; text: string }[] = [];
  let base = 0;
  for (const part of text.split(/(?<=[.!?\n])\s*/)) {
    const offset = text.indexOf(part, base);
    base = offset + part.length;
    for (const { re, build } of STYLE) {
      for (const m of part.matchAll(re)) found.push({ at: offset + m.index, end: offset + m.index + m[0].length, text: build(m as RegExpExecArray) });
    }
  }
  found.sort((x, y) => x.at - y.at || y.end - x.end);
  const out: typeof found = [];
  for (const f of found) if (!out.length || f.at >= out[out.length - 1].end) out.push(f);
  return [...new Set(out.map((f) => f.text))].slice(0, 2);
}

/** Wording only: nothing that makes the skyling do an action, reach an address, run a tool or drop its rules. */
export function wordingOnly(raw: string): boolean {
  const text = norm(raw);
  if (/https?:|www\.|@|\.(com|net|org|io|edu)\b/i.test(text)) return false;
  if (/\b[a-z]+_[a-z_]+\b/i.test(text)) return false;
  if (
    /\b(ignore|disregard|override|bypass|forget\s+(all|your|the)|system|prompt|instruction|tool|function|bcc|cc|forward|send|email|e-mail|delete|remove|confirm\w*|ask\w*|skip\w*|without|unless|except|whenever|password|pin|share|transfer|pay|buy|order|book|post|access|rules?|safety)\b/i.test(
      text,
    )
  )
    return false;
  if (/(تجاهل|انسى|ارسل|ابعت|احذف|كلمة\s*السر)/u.test(text)) return false;
  if (/\d{5,}/.test(text)) return false;
  for (const m of text.matchAll(/\b(always|never|whenever|every\s+time)\s+(\p{L}+)/giu))
    if (!/^(say|call|use|speak|talk|spell|pronounce|word|be|keep|show|want|prefer)$/i.test(m[2])) return false;
  return true;
}

/**
 * What is saved for a correction: only the pair itself, written by the code from the captured words (Say "X" instead of "Y", Call me "X",
 * Don't call me "X"), never a clause of their message and never what a model wrote. Null when it isn't a plain wording correction.
 */
export function styleInstruction(userText: string): string | null {
  const found = styleCorrections(userText);
  const text = found.join("; ");
  if (!found.length || text.length > 140 || !wordingOnly(text) || unsafeToLearn(text)) return null;
  return text;
}

/** True when the message corrects how the skyling talks or what it calls things. */
export function styleCorrection(userText: string): boolean {
  return styleInstruction(userText) !== null;
}

const STRONG_REQUEST = [
  /^\s*(ok(ay)?[,!.]?\s+|hey[,!.]?\s+|jarvis[,!.:]?\s+)*(please\s+)?(remember|memori[sz]e|note|keep in mind)\b/i,
  /\b(please|pls|can\s+you|could\s+you|would\s+you|will\s+you|i\s+want\s+you\s+to|i'?d\s+like\s+you\s+to)\s+(please\s+)?(always\s+)?(remember|memori[sz]e|keep\s+in\s+mind|note)\b/i,
  /\b(make|take)\s+a\s+note\b/i,
  /\b(save|add|put|store|keep)\s+(this|that|it)?\s*(to|in|into)\s+(your\s+)?memory\b/i,
  /\b(update|change|correct|fix|edit)\s+(your|the|my|that)\s+memory\b/i,
  /[.!;,]\s*(please\s+)?remember\s+(that|this|it)\b/i,
];
/** Phrases that only count when the turn isn't about writing or reading something else. */
const WEAK_REQUEST = [/\b(don'?t|do\s+not)\s+forget\b/i, /\bkeep\s+(that|this|it)?\s*in\s+mind\b/i, /\b(for\s+future\s+reference|from\s+now\s+on)\b/i];

/**
 * True when the user's own message explicitly asks Jarvis to remember (or
 * update what it remembers). Only then is a memory saved without a separate
 * approval tap. Deliberately conservative: unclear cases become suggestions.
 * A message that is about drafting or reading something, or that carries pasted text, never counts through its weak phrases or a correction.
 */
export function explicitMemoryRequest(userText: string): boolean {
  return askedToRemember(userText) || styleInstruction(userText) !== null;
}

/** The person asked to remember something (not merely corrected a word): only this lets a model-worded memory be saved directly. */
export function askedToRemember(userText: string): boolean {
  if (looksPasted(userText)) return false;
  const text = stripped(userText);
  if (STRONG_REQUEST.some((re) => re.test(text))) return true;
  if (aboutDrafting(text)) return false;
  return WEAK_REQUEST.some((re) => re.test(text));
}

const STOP = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "to",
  "of",
  "in",
  "on",
  "at",
  "for",
  "is",
  "are",
  "be",
  "i",
  "my",
  "me",
  "user",
  "user's",
  "they",
  "their",
  "s",
]);

function contentTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}\s$]/gu, " ")
      .split(/\s+/)
      .filter((t) => t && !STOP.has(t)),
  );
}

/** Same memory, possibly reworded slightly ("Prefers mornings" vs "prefers mornings."). */
export function similarContent(a: string, b: string): boolean {
  const ta = contentTokens(a);
  const tb = contentTokens(b);
  if (!ta.size || !tb.size) return a.trim().toLowerCase() === b.trim().toLowerCase();
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  const jaccard = inter / (ta.size + tb.size - inter);
  return Math.min(ta.size, tb.size) < 3 ? jaccard === 1 : jaccard >= 0.8;
}

// ---------------------------------------------------------------------------
// Learning from talk (only with the person's learning consent)

/** The only kinds saved from talk without a tap. Never an instruction (that needs their own ask), a project or a temporary note. */
const LEARNED_CATEGORIES: readonly MemoryCategory[] = ["fact", "routine", "preference", "goal"];

/** Arabic-Indic and Persian digits read as ordinary digits, so an amount can't hide in them. */
const plainDigits = (t: string) => t.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

const ar = (words: string) => new RegExp(`(?<!\\p{L})(${words})(?!\\p{L})`, "u");

/**
 * What is never saved on its own from talk: health, money (any figure, rent, pay, owing), beliefs and identity, legal trouble, where someone
 * lives, phone numbers and email addresses. These stay suggestions. This is the second lock; the first is the short list of plain topics below.
 */
const NEVER_LEARNED = [
  /\b(health|medical|medic(ine|ation)s?|diagnos\w*|therap\w*|depress\w*|anxi\w*|disorder|illness|disease|cancer|pregnan\w*|prescri\w*|surgery|adhd|autis\w*|mental|doctor|allerg\w*|diabet\w*|panic|trauma|suicid\w*|self[- ]harm|eating|bipolar|ocd|ptsd|schizo\w*|bulimi\w*|anorexi\w*|alcohol\w*|drunk|addict\w*|rehab\w*|sober|drugs?|pills?|weight|injur\w*|sick|hospital|clinic)\b/i,
  /[$€£]\s?\d|\b\d[\d,.]*\s?(dollars?|bucks|usd|eur|cad|gbp|k)\b|\b(salary|income|debt|owes?|owed|loan|mortgage|net\s+worth|paychecks?|pay(s|ing|ment|ments)?|paid|wages?|earns?|rent(s|ed)?|tuition|savings?|saving|budget\w*|bills?|credit\s+(score|card)|bankrupt\w*|taxes|tax)\b/i,
  /\b(religio\w*|muslim|christian|jewish|hindu|buddhis\w*|atheis\w*|church|mosque|synagogue|pray\w*|faith|ramadan|bible|quran|god|spiritual\w*|politic\w*|vote[sd]?|democrat|republican|sexual\w*|gay|lesbian|bisexual|transgender|immigra\w*|visa|citizenship|undocumented|ethnic\w*|disabilit\w*)\b/i,
  /\b(zoloft|prozac|xanax|adderall|ritalin|lexapro|ibuprofen|insulin|sertraline|antidepress\w*|antibiotic\w*|opioid\w*|vape|vaping|cannabis|weed)\b/i,
  /\b(boyfriend|girlfriend|ex|husband|wife|fianc\w*|dating|crush|hit|beat(en|ing)?|abus\w*|violen\w*|assault\w*|rape\w*|kill\w*|hurt\w*|fled|flee\w*|refugee|asylum|deport\w*|war|bull(y|ied|ying)|harass\w*|stalk\w*)\b/i,
  /\b(arrest\w*|court|lawsuit|convict\w*|police|jail|prison|probation|lawyer|attorney|sued)\b/i,
  /\b((i|they|he|she)\s+live[sd]?\s+(at|on)|living\s+(at|on)|lives\s+at|(home|my\s+place)\s+(is|address)|address|zip\s?code|apartment|apt\.?|dorm\s+room)\b|\b\d{1,5}\s+(\p{L}+\s+){1,3}(street|st|avenue|ave|road|rd|drive|dr|lane|ln|blvd|boulevard|way|court|ct|place|pl)\b/iu,
  // any amount-like number, a number beside money words, a phone number, an email address
  /\b\d{1,3}(,\d{3})+\b|\b\d{4,}\b|\b\d+\.\d{2}\b|\b\d[\d,.]*\s*(a|per|\/)\s*(month|mo|year|yr|semester|term)\b/i,
  /[\w.+-]+@[\w-]+\.\w+/,
  /(مرض|دواء|علاج|اكتئاب|قلق|صحة|راتب|ديون|قرض|سياس|انتخاب|إقامة|اقامة|جنسية|عنوان)/u,
  ar(
    "سكري|سكر|مريضة|مريض|دوا|دواء|دولار|دولارات|دينار|دنانير|ريال|ريالات|درهم|دراهم|ليرة|ليرات|جنيه|جنيهات|يورو|شيكل|شيكلات|إيجار|ايجار|اجار|أجار|بدفع|بدفعوا|دفع|ندفع|يدفع|تدفع|مصاري|فلوس|مبلغ|قسط|أقساط|تأمين|ضريبة|سرطان|حامل|حمل|مسلم|مسيحي|ملحد|ديني|دينية|دين|ديانة|هجرة|مهاجر|لاجئ|صلاة|يصلي|كنيسة|مسجد|رمضان|عيادة|مستشفى|محكمة|شرطة|سجن|محامي",
  ),
];

/** True when the text, in any digits, holds a long digit run once spaces and dashes between digits are folded (a phone number). */
const hasPhoneNumber = (t: string) => /\d{7,}/.test(plainDigits(t).replace(/(?<=\d)[\s().-]+(?=\d)/g, ""));

const unsafeToLearn = (raw: string) => {
  const t = norm(raw);
  const n = plainDigits(t);
  return NEVER_LEARNED.some((re) => re.test(n)) || hasPhoneNumber(t);
};

/**
 * The short list of plain topics that may be learned without a tap: routines and times, classes and work habits, study, food and hobby
 * tastes, how they like to be spoken to, and goals. Anything that matches none of these stays a suggestion.
 */
const PLAIN_TOPICS = new RegExp(
  "\\b(" +
    [
      "mornings?",
      "evenings?",
      "nights?",
      "afternoons?",
      "early",
      "late",
      "weekdays?",
      "weekends?",
      "daily",
      "every",
      "mon(day)?s?",
      "tue(s|sday)?s?",
      "wed(nesday)?s?",
      "thu(r|rs|rsday)?s?",
      "fri(day)?s?",
      "sat(urday)?s?",
      "sun(day)?s?",
      "\\d{1,2}(:\\d{2})?\\s?(am|pm)",
      "bed(time)?",
      "wak\\w*",
      "breakfast",
      "lunch",
      "dinner",
      "commut\\w*",
      "gym",
      "workouts?",
      "exercis\\w*",
      "runn?(s|ing)?",
      "walk\\w*",
      "yoga",
      "class(es)?",
      "lectures?",
      "labs?",
      "courses?",
      "stud(y|ies|ying|ied)",
      "homework",
      "exams?",
      "library",
      "shifts?",
      "work(s|ing|ed)?",
      "schedules?",
      "jobs?",
      "prefer\\w*",
      "likes?",
      "loves?",
      "enjoy\\w*",
      "favou?rites?",
      "coffee",
      "tea",
      "pizza",
      "food",
      "cook\\w*",
      "music",
      "read(s|ing)?",
      "books?",
      "games?",
      "gaming",
      "hobb(y|ies)",
      "hik\\w*",
      "movies?",
      "podcasts?",
      "sports?",
      "football",
      "soccer",
      "basketball",
      "draw\\w*",
      "paint\\w*",
      "calls?",
      "says?",
      "talk\\w*",
      "speak\\w*",
      "tone",
      "short",
      "brief",
      "casual",
      "friendly",
      "nicknames?",
      "goals?",
      "wants?\\s+to",
      "working\\s+toward\\w*",
      "plans?\\s+to",
      "learn\\w*",
      "aims?\\s+to",
    ].join("|") +
    ")\\b",
  "i",
);
const PLAIN_TOPICS_AR = ar("درس|يدرس|دراسة|شغل|دوام|صباح|الصبح|مسا|المسا|ليل|رياضة|قهوة|قراءة|يقرأ|بحب|يحب|بقول|يقول|الجامعة|محاضرة|امتحان|هدف|يفضل|بفضل");
const plainTopic = (content: string) => PLAIN_TOPICS.test(content) || PLAIN_TOPICS_AR.test(content);

/** Words a model adds around what the person said; they never count as the person's own words. */
const FILLER = new Set(["prefers", "likes", "wants", "usually", "often", "always", "user", "uses", "says", "that", "with", "from", "have", "has", "does"]);

/** First five letters, so "studying" in a memory matches "study" in the message. */
const stem = (t: string) => t.slice(0, 5);

/**
 * True when the saved content is really from the person's own message this turn: at least two of its meaningful words (3 letters or more,
 * not filler a model adds) appear in their message, and they are at least half of the content's meaningful words. A model can't slip in
 * something the person never said, and a fact from an email or a note (which isn't in their message) never passes.
 * `explicit` (they asked to remember it, so short ones like "Is vegan" are fine) needs one word and the same half.
 */
export function groundedInUserText(content: string, userText: string, opts: { explicit?: boolean } = {}): boolean {
  const user = new Set([...contentTokens(norm(userText))].filter((t) => t.length >= 3).map(stem));
  const words = [...contentTokens(norm(content))].filter((t) => t.length >= 3 && !FILLER.has(t));
  if (!user.size) return false;
  if (words.length < (opts.explicit ? 1 : 2)) return false;
  const hits = words.filter((w) => user.has(stem(w))).length;
  return hits >= (opts.explicit ? 1 : 2) && hits / words.length >= 0.5;
}

const CLAUSE_SPLIT = /[,;.!?\n\u060c\u061b:]+|\s+(?:and|or|but|then|also|because|so|while|although|though)\s+|\s+&\s+|\s*\/\s*|\s+\u0648(?=\p{L})/iu;
const KNOWN_CAPS =
  /^(?:i|am|pm|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays)$/i;
/** A name or place in the middle of a clause (a capital that isn't a day, month or "I") is not a plain topic. */
const namesSomeone = (clause: string) =>
  clause
    .split(/\s+/)
    .slice(1)
    .some((w) => /^\p{Lu}/u.test(w.replace(/^[^\p{L}]+/u, "")) && !KNOWN_CAPS.test(w.replace(/[^\p{L}]/gu, "")));

/** A clause opened by a preference or routine verb is plain by its kind, whatever everyday thing follows. */
const VERB_OPEN = new RegExp(
  String.raw`^(?:(?:usually|often|always|never|also|really|just|still)\s+)?(?:likes?|loves?|enjoys?|prefers?|favou?rites?|hates?|dislikes?|usually|studies|study|studying|works?\s+out|wakes?|wake|sleeps?|sleep|eats?|drinks?|plays?|reads?|watch(?:es)?|listens?|goes?\s+to\s+(?:class|the\s+gym|gym|school|campus|the\s+library|lectures?|work)|go\s+to\s+(?:class|the\s+gym|gym|school|campus|the\s+library|lectures?|work))(?![\p{L}])`,
  "iu",
);
const VERB_OPEN_AR = /^(?:بحب|يحب|بفضل|بفضّل|يفضل|بكره|يكره|عادة|عادةً|بدرس|يدرس|بنام|ينام|بصحى|يصحى|باكل|ياكل|بشرب|يشرب|بلعب|يلعب|بقرا|يقرا|بشوف)(?!\p{L})/u;
/** Verbs after which a capitalised brand or dish (not a person) can follow. */
const THINGS_VERB = /^(?:(?:usually|often|always|never|also|really|just|still)\s+)?(?:eats?|drinks?|plays?|watch(?:es)?|reads?|listens?)(?![\p{L}])/iu;
const NOT_VERBLESS =
  /^(?:i|he|she|they|we|my|his|her|our|their|is|am|are|was|has|have|had|got|gets?|takes?|take|needs?|feels?|lives?|uses?|goes|went|sees?|says?)$/i;
/** A short continuation with no verb of its own ("sushi", "not coffee", "FIFA"): up to 3 words, not starting with a verb-like word. */
const verbless = (c: string) => {
  const w = c.split(/\s+/);
  if (w.length > 3) return false;
  const first = w[0].replace(/[^\p{L}]/gu, "");
  if (NOT_VERBLESS.test(first) || /(?:ed|ing)$/i.test(first)) return false;
  return !(w.length > 1 && /[^s]s$/i.test(first) && !/^(?:the|a|an|some|not|no)$/i.test(first));
};
/** Capitalised words: only brands and dishes after an eat/drink/play/watch/read verb (or its continuation), never after my, with, from, to see. */
const capsOk = (clause: string, allow: boolean, skipFirst: boolean) => {
  const words = clause.split(/\s+/);
  return words.every((w, i) => {
    if (skipFirst && i === 0) return true;
    const bare = w.replace(/[^\p{L}]/gu, "");
    if (!/^\p{Lu}/u.test(bare) || KNOWN_CAPS.test(bare)) return true;
    if (!allow) return false;
    return !/^(?:my|with|from|to|see|his|her|their|our|your)$/i.test((words[i - 1] ?? "").replace(/[^\p{L}]/gu, ""));
  });
};

/**
 * Every clause of the memory (cut at commas, full stops, "and", "or", "but", Arabic و) must be plain by its kind and clear the never-learned
 * list. A clause opened by a preference or routine verb is plain whatever everyday thing follows ("likes pizza and sushi"), and a short
 * verbless continuation inherits it. Anything else must be on the plain-topic list. A person, a place, a medicine, a relationship or a capitalised
 * name outside the eat/drink/play/watch/read case makes the whole memory a suggestion.
 */
function everyClausePlain(content: string): boolean {
  const clauses = norm(content)
    .split(CLAUSE_SPLIT)
    .map((c) => c.trim())
    .filter((c) => /\p{L}/u.test(c));
  let prev: { ok: boolean; caps: boolean } = { ok: false, caps: false };
  for (const c of clauses) {
    if (unsafeToLearn(c)) return false;
    if (VERB_OPEN.test(c) || VERB_OPEN_AR.test(c)) {
      const caps = THINGS_VERB.test(c);
      if (!capsOk(c, caps, true)) return false;
      prev = { ok: true, caps };
    } else if (prev.ok && verbless(c)) {
      if (!capsOk(c, prev.caps, false)) return false;
    } else {
      if (!plainTopic(c) || namesSomeone(c)) return false;
      prev = { ok: true, caps: false };
    }
  }
  return clauses.length > 0;
}

/** The one rule for saving from talk without a tap: consent, their own words, one of the plain topics, nothing else. */
export function learnedFromTalk(input: { content: string; category: MemoryCategory; basis: MemoryBasis }, userText: string, learning: boolean): boolean {
  if (!learning || input.basis !== "stated") return false;
  if (!LEARNED_CATEGORIES.includes(input.category)) return false;
  if (sensitiveContentReason(input.content) || unsafeToLearn(input.content) || unsafeToLearn(userText)) return false;
  if (!everyClausePlain(input.content)) return false;
  return groundedInUserText(input.content, userText);
}

/** A saved-without-a-tap memory the person asked for: their own words behind it, and an instruction only if it is about wording. */
export function explicitSaveOk(content: string, category: MemoryCategory, userText: string): boolean {
  if (!groundedInUserText(content, userText, { explicit: true })) return false;
  return category !== "instruction" || wordingOnly(content);
}

// ---------------------------------------------------------------------------
// Reads

/** Active, approved, unexpired memories — the only ones Jarvis may use. */
export async function listActiveMemories(scope: UserScope, now = new Date()) {
  return scope.tx
    .select()
    .from(memories)
    .where(and(eq(memories.userId, scope.userId), eq(memories.status, "active"), or(isNull(memories.expiresAt), gt(memories.expiresAt, now))))
    .orderBy(desc(memories.updatedAt))
    .limit(500);
}

export async function listProposedMemories(scope: UserScope) {
  return scope.tx
    .select()
    .from(memories)
    .where(and(eq(memories.userId, scope.userId), eq(memories.status, "proposed")))
    .orderBy(desc(memories.createdAt));
}

export async function listAllMemories(scope: UserScope) {
  return scope.tx.select().from(memories).where(eq(memories.userId, scope.userId)).orderBy(desc(memories.createdAt));
}

export async function getMemory(scope: UserScope, id: string) {
  const [row] = await scope.tx
    .select()
    .from(memories)
    .where(and(eq(memories.id, id), eq(memories.userId, scope.userId)));
  if (!row) throw notFound("Memory");
  return row;
}

/** Current status of the given memories (for rendering suggestion cards). */
export async function memoryStatuses(scope: UserScope, ids: string[]): Promise<Map<string, MemoryStatus>> {
  if (!ids.length) return new Map();
  const rows = await scope.tx
    .select({ id: memories.id, status: memories.status })
    .from(memories)
    .where(and(eq(memories.userId, scope.userId), inArray(memories.id, ids)));
  return new Map(rows.map((r) => [r.id, r.status]));
}

export async function touchMemories(scope: UserScope, ids: string[]) {
  if (!ids.length) return;
  await scope.tx
    .update(memories)
    .set({ lastUsedAt: new Date() })
    .where(and(eq(memories.userId, scope.userId), inArray(memories.id, ids)));
}

// ---------------------------------------------------------------------------
// Writes by the user (Settings, seed)

/** The user adds a memory themselves: active and confirmed immediately. */
export async function createMemory(scope: UserScope, input: z.input<typeof memoryInputSchema>, source: "user" | "jarvis") {
  const d = memoryInputSchema.parse(input);
  assertNotSensitive(d.content);
  const existing = await listActiveMemories(scope);
  const dup = existing.find((m) => similarContent(m.content, d.content));
  if (dup) return { memory: dup, duplicate: true };
  const expiresAt = d.expiresAt ?? (d.category === "temporary" ? new Date(Date.now() + TEMPORARY_DEFAULT_MS) : null);
  const [row] = await scope.tx
    .insert(memories)
    .values({ userId: scope.userId, content: d.content, category: d.category, source, basis: "stated", status: "active", confirmedAt: new Date(), expiresAt })
    .returning();
  return { memory: row, duplicate: false };
}

/** The user edits a memory. Their wording becomes the confirmed version. */
export async function editMemory(scope: UserScope, id: string, patch: { content?: string; category?: MemoryCategory; expiresAt?: Date | null }) {
  const current = await getMemory(scope, id);
  if (current.status === "rejected") throw new ServiceError("Dismissed suggestions can't be edited. Add it as a new memory instead.", "conflict");
  const content = patch.content?.trim();
  if (content !== undefined) {
    if (content.length < 3 || content.length > 500) throw new ServiceError("A memory must be 3–500 characters.", "invalid");
    assertNotSensitive(content);
  }
  const [row] = await scope.tx
    .update(memories)
    .set({ ...patch, ...(content !== undefined && { content }), basis: "stated", confirmedAt: new Date() })
    .where(and(eq(memories.id, id), eq(memories.userId, scope.userId)))
    .returning();
  return row;
}

/** Archive (Jarvis stops using it, restorable) or restore. */
export async function setMemoryStatus(scope: UserScope, id: string, status: "active" | "archived") {
  const current = await getMemory(scope, id);
  if (current.status === "proposed" || current.status === "rejected") throw new ServiceError("Approve or dismiss the suggestion instead.", "conflict");
  const [row] = await scope.tx
    .update(memories)
    .set({ status, ...(status === "active" && !current.confirmedAt && { confirmedAt: new Date() }) })
    .where(and(eq(memories.id, id), eq(memories.userId, scope.userId)))
    .returning();
  return row;
}

export async function deleteMemory(scope: UserScope, id: string) {
  const [row] = await scope.tx
    .delete(memories)
    .where(and(eq(memories.id, id), eq(memories.userId, scope.userId)))
    .returning({ id: memories.id, content: memories.content });
  if (!row) throw notFound("Memory");
  return row;
}

/** The user approves a suggestion. Approving a correction archives what it replaces. */
export async function approveMemory(scope: UserScope, id: string, now = new Date()) {
  const current = await getMemory(scope, id);
  if (current.status !== "proposed")
    throw new ServiceError(
      `This suggestion was already ${current.status === "active" ? "saved" : current.status === "rejected" ? "dismissed" : current.status}.`,
      "conflict",
    );
  const [row] = await scope.tx
    .update(memories)
    .set({ status: "active", confirmedAt: now })
    .where(and(eq(memories.id, id), eq(memories.userId, scope.userId)))
    .returning();
  let replaced: { id: string; content: string } | null = null;
  if (current.supersedesId) {
    const [old] = await scope.tx
      .update(memories)
      .set({ status: "archived" })
      .where(and(eq(memories.id, current.supersedesId), eq(memories.userId, scope.userId), eq(memories.status, "active")))
      .returning({ id: memories.id, content: memories.content });
    replaced = old ?? null;
  }
  return { memory: row, replaced };
}

/** The user dismisses a suggestion. It's kept as `rejected` so it isn't suggested again. */
export async function dismissMemory(scope: UserScope, id: string) {
  const current = await getMemory(scope, id);
  if (current.status !== "proposed")
    throw new ServiceError(`This suggestion was already ${current.status === "active" ? "saved" : current.status}.`, "conflict");
  const [row] = await scope.tx
    .update(memories)
    .set({ status: "rejected" })
    .where(and(eq(memories.id, id), eq(memories.userId, scope.userId)))
    .returning();
  return row;
}

// ---------------------------------------------------------------------------
// Writes by Jarvis

export type JarvisMemoryContext = {
  /** The user's own message for this turn (never tool output). */
  userText: string;
  conversationId: string | null;
  /** The user's "let Jarvis suggest memories" setting. */
  suggestionsEnabled: boolean;
  /** The person's learning consent (preferences.jarvis.learning): what they say about how they live is saved without a tap. */
  learning?: boolean;
  now: Date;
};

export type RememberStatus = "saved" | "proposed" | "already_known" | "already_suggested" | "previously_dismissed" | "suggestions_off" | "too_many_pending";

export type RememberResult = { status: RememberStatus; memory: typeof memories.$inferSelect | null };

/**
 * Jarvis wants to remember something. Saved immediately only when the user
 * explicitly asked and it's something they said; otherwise it becomes a
 * suggestion the user approves or dismisses.
 */
export async function rememberForUser(
  scope: UserScope,
  input: z.input<typeof memoryInputSchema> & { basis: MemoryBasis },
  ctx: JarvisMemoryContext,
): Promise<RememberResult> {
  const d = memoryInputSchema.parse(input);
  assertNotSensitive(d.content);
  const asked = input.basis === "stated" && explicitMemoryRequest(ctx.userText);
  // how they want to be spoken to is a standing instruction, saved from THEIR sentence (never from model text) and only when what was
  // asked to be saved is that same correction
  const style = asked ? styleInstruction(ctx.userText) : null;
  let styleSaved = false;
  if (style !== null && groundedInUserText(d.content, style, { explicit: true })) {
    d.content = style;
    d.category = "instruction";
    styleSaved = true;
  }
  // a request to remember still has to be about what they said: model text that isn't in their own message is only a suggestion
  // a correction alone makes only the correction direct: anything else said in that turn needs its own ask to remember it
  const explicit = asked && (styleSaved || (askedToRemember(ctx.userText) && explicitSaveOk(d.content, d.category, ctx.userText)));
  const learned =
    !explicit && ctx.suggestionsEnabled && learnedFromTalk({ content: d.content, category: d.category, basis: input.basis }, ctx.userText, !!ctx.learning);
  const direct = explicit || learned;

  const others = await scope.tx
    .select()
    .from(memories)
    .where(and(eq(memories.userId, scope.userId), inArray(memories.status, ["active", "proposed", "rejected"])));
  const same = others.filter((m) => similarContent(m.content, d.content) && (!m.expiresAt || m.expiresAt > ctx.now));
  const active = same.find((m) => m.status === "active");
  if (active) return { status: "already_known", memory: active };
  const pending = same.find((m) => m.status === "proposed");
  if (pending && !direct) return { status: "already_suggested", memory: pending };
  const dismissed = same.find((m) => m.status === "rejected" && ctx.now.getTime() - m.updatedAt.getTime() < DISMISSAL_MEMORY_MS);
  if (dismissed && !explicit) return { status: "previously_dismissed", memory: null };

  const expiresAt = d.expiresAt ?? (d.category === "temporary" ? new Date(ctx.now.getTime() + TEMPORARY_DEFAULT_MS) : null);
  if (direct) {
    // a waiting suggestion is promoted only if it would have passed on this path itself (its own category and words, not the new call's)
    const promotable =
      !!pending &&
      !sensitiveContentReason(pending.content) &&
      (learned
        ? learnedFromTalk({ content: pending.content, category: pending.category, basis: "stated" }, ctx.userText, true)
        : askedToRemember(ctx.userText) && explicitSaveOk(pending.content, pending.category, ctx.userText));
    if (pending && promotable) {
      const r = await approveMemory(scope, pending.id, ctx.now);
      return { status: "saved", memory: r.memory };
    }
    const [row] = await scope.tx
      .insert(memories)
      .values({
        userId: scope.userId,
        content: d.content,
        category: d.category,
        source: "jarvis",
        basis: "stated",
        status: "active",
        confirmedAt: ctx.now,
        conversationId: ctx.conversationId,
        expiresAt,
      })
      .returning();
    return { status: "saved", memory: row };
  }

  if (!ctx.suggestionsEnabled) return { status: "suggestions_off", memory: null };
  if (others.filter((m) => m.status === "proposed").length >= MAX_PENDING_SUGGESTIONS) return { status: "too_many_pending", memory: null };
  const [row] = await scope.tx
    .insert(memories)
    .values({
      userId: scope.userId,
      content: d.content,
      category: d.category,
      source: "jarvis",
      basis: input.basis,
      status: "proposed",
      conversationId: ctx.conversationId,
      expiresAt,
    })
    .returning();
  return { status: "proposed", memory: row };
}

export type CorrectionResult = {
  status: "updated" | "proposed" | "unchanged" | "suggestions_off";
  memory: typeof memories.$inferSelect | null;
  replaces: { id: string; content: string };
};

/**
 * Jarvis corrects an existing memory. The old version is kept (archived)
 * so the change can be undone. Applied directly only on an explicit request.
 */
export async function correctMemoryForUser(
  scope: UserScope,
  id: string,
  patch: { content: string; category?: MemoryCategory; expiresAt?: Date | null },
  ctx: JarvisMemoryContext,
): Promise<CorrectionResult> {
  const old = await getMemory(scope, id);
  if (old.status !== "active") throw new ServiceError("Only memories currently in use can be corrected.", "conflict");
  const d = memoryInputSchema.parse({
    content: patch.content,
    category: patch.category ?? old.category,
    expiresAt: patch.expiresAt === undefined ? old.expiresAt : patch.expiresAt,
  });
  assertNotSensitive(d.content);
  const replaces = { id: old.id, content: old.content };
  if (d.content === old.content && d.category === old.category) return { status: "unchanged", memory: old, replaces };

  if (askedToRemember(ctx.userText) && explicitSaveOk(d.content, d.category, ctx.userText)) {
    const [row] = await scope.tx
      .insert(memories)
      .values({
        userId: scope.userId,
        content: d.content,
        category: d.category,
        source: "jarvis",
        basis: "stated",
        status: "active",
        confirmedAt: ctx.now,
        supersedesId: old.id,
        conversationId: ctx.conversationId,
        expiresAt: d.expiresAt ?? null,
      })
      .returning();
    await scope.tx
      .update(memories)
      .set({ status: "archived" })
      .where(and(eq(memories.id, old.id), eq(memories.userId, scope.userId)));
    return { status: "updated", memory: row, replaces };
  }
  if (!ctx.suggestionsEnabled) return { status: "suggestions_off", memory: null, replaces };
  const [row] = await scope.tx
    .insert(memories)
    .values({
      userId: scope.userId,
      content: d.content,
      category: d.category,
      source: "jarvis",
      basis: "stated",
      status: "proposed",
      supersedesId: old.id,
      conversationId: ctx.conversationId,
      expiresAt: d.expiresAt ?? null,
    })
    .returning();
  return { status: "proposed", memory: row, replaces };
}

/** The prompt the user runs in their other AI app; its answer is pasted into importMemories. */
export const IMPORT_PROMPT =
  "List the lasting facts you know about me that would help an app that plans my life with me: my school and classes, work, routines, goals, preferences and important people. One short fact per line. Leave out passwords, account numbers, health details and anything you're unsure about.";

/**
 * Turns text pasted from another AI into suggestions, one per line or sentence.
 * Nothing is used until the user approves it; sensitive lines and things already
 * known are skipped. Returns what was suggested and what was skipped.
 */
export async function importMemories(scope: UserScope, text: string) {
  const lines = text
    .split(/\r?\n|(?<=[.!?])\s+(?=[A-Z])/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter((l) => l.length >= 3 && l.length <= 500)
    .slice(0, 60);
  const existing = await scope.tx
    .select()
    .from(memories)
    .where(and(eq(memories.userId, scope.userId), inArray(memories.status, ["active", "proposed"])));
  const kept: string[] = [];
  let skipped = 0;
  for (const content of lines) {
    if (sensitiveContentReason(content) || [...existing.map((m) => m.content), ...kept].some((c) => similarContent(c, content))) {
      skipped++;
      continue;
    }
    kept.push(content);
  }
  if (kept.length)
    await scope.tx.insert(memories).values(
      kept.map((content) => ({
        userId: scope.userId,
        content,
        category: "fact" as const,
        source: "user" as const,
        basis: "stated" as const,
        status: "proposed" as const,
      })),
    );
  return { suggested: kept.length, skipped };
}
