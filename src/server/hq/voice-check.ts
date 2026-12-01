/**
 * The voice check (owner, 2026-11-29; docs/design/2026-11-29-headquarters-platform/VOICE.md): every message an agent posts
 * in the Headquarters room is checked by these fixed rules before the owner can see it. One that reads like a report is
 * held for the COO to say simpler. Pure and mechanical: no AI, no database. It returns plain fix-it reasons for the agent.
 *
 * What it can check by itself: length, at most three sentences, at most three bubbles in a row, no report format
 * (headings, lists, labels, semicolons, formatting), no internal names (tickets, branches, files, chat ids, model names,
 * code names, raw links), human numbers and times, one question at a time, and no vague "let me know" asks. What it
 * can't check (leading with what it means for him, sounding warm) stays the COO's read and the owner's "Say that simpler".
 */

/** One bubble, at most (VOICE.md rule 2: short bubbles). */
export const BUBBLE_MAX = 280;
export const SENTENCES_MAX = 3;
/** Bubbles in a row from one sender before the owner answers (VOICE.md: never more than three in a row). */
export const IN_A_ROW_MAX = 3;

export const VOICE_REASON_CODES = [
  "empty",
  "too_long",
  "too_many_sentences",
  "in_a_row",
  "heading",
  "list",
  "label",
  "formatting",
  "semicolons",
  "ticket",
  "branch_or_file",
  "session",
  "model",
  "code_name",
  "link",
  "number",
  "clock",
  "jargon",
  "report_speak",
  "two_questions",
  "vague_ask",
] as const;
export type VoiceReasonCode = (typeof VOICE_REASON_CODES)[number];
export type VoiceReason = { code: VoiceReasonCode; fix: string };
export type VoiceResult = { ok: boolean; reasons: VoiceReason[] };

/** What to do instead, said to the agent. */
export const VOICE_FIX: Record<VoiceReasonCode, string> = {
  empty: "Say something: one short message, like a text to your boss.",
  too_long: `Too long for one bubble. Keep it under ${BUBBLE_MAX} characters, or send the rest as a second bubble.`,
  too_many_sentences: `${SENTENCES_MAX} sentences at most in one bubble. Send the rest as another bubble, or leave it for when he asks.`,
  in_a_row: `That's ${IN_A_ROW_MAX} bubbles in a row already. Wait for him to answer before sending more.`,
  heading: "No headings. Write it the way you'd text it.",
  list: "No bullet or numbered lists. Say the one thing that matters in a sentence.",
  label: "Drop the report labels (a word and a colon, or ETA). Just say it like a person.",
  formatting: "No bold, code or other formatting. Plain words only.",
  semicolons: "Use short sentences instead of semicolons.",
  ticket: "No ticket or PR numbers. Name the thing in plain words.",
  branch_or_file: "No branch names, file names or paths. Say what changed in plain words.",
  session: "No chat ids. Say whose chat it is in words.",
  model: "No model or provider names. Say what happened, not which tool did it.",
  code_name: "No code or internal names. Use the real name of the thing, the way he'd say it.",
  link: "No links in the words. Put the link in the link field instead.",
  number: "Round the numbers the way a person would say them, like about 2 hours left or 18 of 60 credits.",
  clock: "Say the time the way people do, like around 6 tonight or 7:30 PM.",
  jargon: "No jargon. Say it the way you'd say it to a friend.",
  report_speak: "That reads like a report. Say it like a coworker texting: first person, plain words.",
  two_questions: "Ask one question at a time.",
  vague_ask:
    "If he needs to do something, ask it as one plain question he can answer with a tap, like Can I post it Monday? If he doesn't, say there's nothing for him.",
};

// --- the rules -----------------------------------------------------------------------------------------------------

const HEADING = /^\s{0,3}#{1,6}\s+\S/m;
const LIST = /^\s*(?:[-*•–·]|\d{1,2}[.)])\s+\S/m;
const LABEL_WORDS =
  "status|update|updates|eta|summary|tl;?dr|next steps?|blockers?|blocked|action items?|note|fyi|results?|progress|to-?do|risk|risks|impact|cost|details|context|priority|timeline|deadline|recommendation|decision|outcome|issue|problem|owner|reason";
// A label at the start of the text, a line, a sentence or a bracket: "Status: ...", "(cost: 0, risk: low)".
const LABEL = new RegExp(String.raw`(?:^|[\n.!?(,]\s*)(?:${LABEL_WORDS})\s*:`, "im");
const REQUIRED_LABEL = /\b[a-z]+ (?:required|needed)\s*:/i;
const ETA = /\bETA\b/;
const FORMATTING = /\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|~~[^~]+~~|^\s*>\s/m;
const SEMICOLON = /;/;

const TICKET = [/(?:^|[^\w&])#\d+\b/, /\b(?:PR|MR|pull request|issue|ticket)\s*#?\s*\d+\b/i, /\b[A-Z][A-Z0-9]{1,9}-\d+\b/];
const FILE_EXT =
  /\b[\w-]+\.(?:tsx?|jsx?|mjs|cjs|json|mdx?|sql|css|scss|html?|py|sh|ya?ml|env|toml|lock|txt|csv|log|png|jpe?g|webp|gif|svg|mp4|mov|webm|pdf|zip|webmanifest)\b/i;
const PATH = [
  /(?:^|[\s("'])(?:~|\.{1,2})?\/[\w.-]+/,
  /\b[\w.-]+\/[\w.-]+\/[\w./-]*/,
  /\b(?:claude|feature|feat|fix|hotfix|bugfix|release|chore|origin|main|master|src|app|tests?|docs|scripts|public|drizzle|components|lib|server|node_modules)\/[\w./-]+/i,
  // A commit: 7 to 40 hex characters with a digit and a letter.
  /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/,
];
const SESSION = /\b(?:session|cse|trig|env|ccpool)_[A-Za-z0-9]{6,}/;
const MODEL = /\b(?:gpt[-\s]?\d[\w.-]*|gpt|chatgpt|openai|anthropic|claude|opus|sonnet|haiku|gemini|llama|mistral|deepseek|grok|llms?|o[134](?:-mini)?)\b/i;
const CODE_NAMES = [
  /\bjarvis\b/i,
  /\bassistant\b/i,
  /\b(?:hq|lfq|lfh|hqs)_\w*/i,
  /\bADRs?\b/,
  /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/,
  /\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/,
  /\b\w+\(\)/,
];
// camelCase words that are real names, not code.
const CAMEL = /\b[a-z]+(?:[A-Z][a-z0-9]*)+\b/g;
const REAL_CAMEL = new Set([
  "iphone",
  "ipad",
  "ipod",
  "ios",
  "ipados",
  "imessage",
  "icloud",
  "itunes",
  "macos",
  "watchos",
  "tvos",
  "ebay",
  "facetime",
  "airpods",
]);
const LINK = [/\bhttps?:\/\//i, /\bwww\./i, /\[[^\]]+\]\([^)]+\)/, /\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|ai|app|dev|co|me|so|xyz|tv|us|uk)\b(?![\w-])/i];
const JARGON =
  /\b(?:CI|PRs?|p50|p90|p95|p99|[45]xx|APIs?|endpoints?|repos?|commits?|committed|refactor(?:ed|ing)?|regex|schema|migrations?|cron|webhooks?|payloads?|stack ?trace|stderr|stdout|e2e|lint|typecheck|LGTM|TBD|WIP|N\/A|ack|merged?|deliverables?|actionable|stakeholders?|bandwidth|synergy|circle back|touch base)\b/;
const REPORT_SPEAK =
  /\b(?:awaiting|pending|sign-?off|approval required|requires? (?:your )?approval|is required|as per|per (?:the|your)|please be advised|kindly|fyi|asset|assets|going forward)\b/i;
const VAGUE_ASK =
  /\b(?:let me know|your call|waiting (?:on|for) you|needs? your (?:input|approval|ok|okay|go-ahead|sign-?off|review|decision|eyes)|please (?:approve|review|confirm|advise|check))\b/i;
// A 24-hour or zero-padded clock time: 06:00, 18:30.
const CLOCK = /\b(?:0\d|1[3-9]|2[0-3]):[0-5]\d\b/;

/** Numbers a person wouldn't say: 4,180 or 1.84 or 2.1%. Money ($5.99, $1,250), years and round numbers are fine. */
function hasRobotNumber(t: string): boolean {
  // Decimals with two or more places, not money.
  if (/(?<![$€£\d.,])\d+\.\d{2,}\b/.test(t)) return true;
  // Any decimal percent: 2.1%.
  if (/(?<![$€£\d.])\d+\.\d+\s?%/.test(t)) return true;
  // Large unrounded whole numbers: 4,180, 10234. Not money, not years, not multiples of 100.
  for (const m of t.matchAll(/(?<![$€£\d.,])\d{1,3}(?:,\d{3})+(?![\d.])|(?<![$€£\d.,])\d{4,}(?![\d.,])/g)) {
    const raw = m[0];
    const n = Number(raw.replace(/,/g, ""));
    if (!raw.includes(",") && n >= 1900 && n <= 2100) continue;
    if (n % 100 === 0) continue;
    return true;
  }
  return false;
}

/** Sentences in a bubble, counted on the words (decimals, abbreviations and ellipses don't end one). */
export function countSentences(text: string): number {
  const t = text
    .replace(/\b(?:e\.g|i\.e|etc|vs|mr|mrs|ms|dr|st|a\.m|p\.m)\./gi, (m) => m.replace(/\./g, ""))
    .replace(/(\d)\.(\d)/g, "$1$2")
    .replace(/\.{2,}|…/g, ".");
  return t
    .split(/[.!?]+(?=[\s"'”’)]|$)|\n+/)
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s)).length;
}

/**
 * Checks one bubble against VOICE.md. `inARow`: how many bubbles this sender already sent in this chat since the owner
 * last said something (the room service counts it). Returns every reason it breaks, each with its fix.
 */
export function checkVoice(text: string, opts: { inARow?: number } = {}): VoiceResult {
  const t = typeof text === "string" ? text.trim() : "";
  const found = new Set<VoiceReasonCode>();
  const add = (c: VoiceReasonCode) => found.add(c);
  if (!t) add("empty");
  else {
    if ([...t].length > BUBBLE_MAX) add("too_long");
    if (countSentences(t) > SENTENCES_MAX) add("too_many_sentences");
    if (HEADING.test(t)) add("heading");
    if (LIST.test(t)) add("list");
    if (LABEL.test(t) || REQUIRED_LABEL.test(t) || ETA.test(t)) add("label");
    if (FORMATTING.test(t)) add("formatting");
    if (SEMICOLON.test(t)) add("semicolons");
    if (TICKET.some((r) => r.test(t))) add("ticket");
    if (FILE_EXT.test(t) || PATH.some((r) => r.test(t))) add("branch_or_file");
    if (SESSION.test(t)) add("session");
    if (MODEL.test(t)) add("model");
    if (CODE_NAMES.some((r) => r.test(t)) || [...t.matchAll(CAMEL)].some((m) => !REAL_CAMEL.has(m[0].toLowerCase()))) add("code_name");
    if (LINK.some((r) => r.test(t))) add("link");
    if (hasRobotNumber(t)) add("number");
    if (CLOCK.test(t)) add("clock");
    if (JARGON.test(t)) add("jargon");
    if (REPORT_SPEAK.test(t)) add("report_speak");
    const questions = t.match(/\?+/g)?.length ?? 0;
    if (questions > 1) add("two_questions");
    if (questions === 0 && VAGUE_ASK.test(t)) add("vague_ask");
  }
  if ((opts.inARow ?? 0) >= IN_A_ROW_MAX) add("in_a_row");
  const reasons = VOICE_REASON_CODES.filter((c) => found.has(c)).map((code) => ({ code, fix: VOICE_FIX[code] }));
  return { ok: reasons.length === 0, reasons };
}
