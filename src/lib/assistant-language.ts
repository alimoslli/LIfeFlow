/**
 * "How <name> talks to me" (owner, 2026-12-02): the language the skyling answers in, chosen in Settings, saved in preferences and said in the
 * person's context (never INSTRUCTIONS, which is the same for everyone), in chat and in a call. Pure words, tested without a model.
 */
export const ASSISTANT_LANGUAGES = {
  match: { label: "Match me", hint: "Answers in the language you speak. Mixing is fine." },
  en: { label: "English", hint: "Always English" },
  fr: { label: "Français", hint: "Toujours en français" },
  ar: { label: "العربية الفصحى", hint: "Formal Arabic" },
  "ar-sy-aleppo": { label: "حلبي", hint: "Syrian Arabic, Aleppo" },
} as const;
export type AssistantLanguage = keyof typeof ASSISTANT_LANGUAGES;
export const isAssistantLanguage = (v: unknown): v is AssistantLanguage => typeof v === "string" && v in ASSISTANT_LANGUAGES;

/**
 * Aleppo (Halabi) Syrian Arabic, as a short reference the model can lean on. Only forms that are common across Levantine and Syrian speech
 * are listed; the owner (a native Halabi speaker) reviews it. Anything the model is not sure is Halabi, it words the plain Syrian way
 * rather than in formal Arabic.
 */
export const HALABI_REFERENCE = [
  'Grammar: the present takes b- (بدرس، بروح، بشوف); "now doing" takes عم (عم بدرس); the future takes رح (رح روح); "want to" is بدي (بدي روح); negatives are ما (ما بعرف) and مو for adjectives (مو منيح); "there isn\'t" is ما في; "there is" is في.',
  "Words: شو (what), ليش (why), وين (where), كيفك / شلونك (how are you), هلق / هلأ (now), منيح (good), كتير (a lot), هيك (like this), لسا (still, not yet), بس (but, only), شي (something), كمان (also), مشان (so that, for), يلا (come on), تمام (okay), بكرا (tomorrow), مبارح (yesterday), دغري (right away).",
  "Friend markers: لك and ولك to a friend (شو لك؟), خيي (my brother), حبيبي, عيوني, يا زلمة. Light teasing is fine; never mean.",
  "Time and school and work: الساعة تلاتة، تلاتة ونص، تلاتة إلا ربع; نهار الخميس or يوم الخميس; this evening is هالمسا, tonight is الليلة; due is لازم تسلّمو or آخر موعد; a shift is دوام (دوامك الساعة ٤); a class is محاضرة or حصة; an exam is امتحان; a deadline is تسليم.",
].join("\n");

/**
 * The line that goes in buildContext. "match" and the formal choices are short; the Halabi one says to stay in the dialect in every sentence
 * (never formal Arabic with a few dialect words) and carries the reference. English names of classes, apps and places stay as written.
 */
export function languageLine(choice: AssistantLanguage | undefined | null, opts: { voice?: boolean } = {}): string {
  const names = "Names of classes, apps and places stay as they are written in their records (BIO 110, Canvas), in Latin letters.";
  const follow = "If they switch language in the middle of a talk, follow them for that turn.";
  switch (choice) {
    case "en":
      return `Language: answer in English. ${follow} ${names}`;
    case "fr":
      return `Language: answer in French (français), friendly and natural. ${follow} ${names}`;
    case "ar":
      return `Language: answer in clear formal Arabic (العربية الفصحى), in Arabic script, warm and simple, not stiff. ${follow} ${names}${opts.voice ? " Out loud, speak it slowly and clearly." : ""}`;
    case "ar-sy-aleppo":
      return [
        "Language: speak entirely in Aleppo (Halabi) Syrian Arabic, in EVERY sentence, the way a young person from Aleppo talks to a friend. Never Modern Standard Arabic, and never formal Arabic with a few dialect words sprinkled in: the grammar, the verbs and the small words are all Halabi. Write it in Arabic script. Numbers can be written in digits. " +
          names +
          " " +
          follow,
        HALABI_REFERENCE,
        opts.voice
          ? "Out loud: speak it like a friend on a call, relaxed, with the Halabi sounds and rhythm, short sentences, no reading of Arabic script letter by letter."
          : "",
      ]
        .filter(Boolean)
        .join("\n");
    default:
      return `Language: answer in the language they speak to you; mixing languages is fine, so answer the way they wrote. ${follow} ${names}`;
  }
}

/** Arabic script (and other right-to-left scripts) keep a right-to-left layout: `dir="auto"` on a message lets the browser decide per message. */
export const rtlText = (text: string) => /[֐-ࣿיִ-﷿ﹰ-﻿]/.test(text);
