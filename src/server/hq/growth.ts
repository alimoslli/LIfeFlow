import type { HqRole } from "../db/schema";

/**
 * What HQ's Growth page says that needs no database: the journey's seven steps, the ten moves from the getting-found research
 * (docs/research/2026-12-07-getting-found.md, section 4), where the App Store listing stood on 2026-12-07, and the four skills.
 * Pure data and wording, so tests can check it. A number is never made up here: a step with no record says what connects it.
 */

/** The seven steps, in the order a person goes through them. */
export const JOURNEY_STEPS = ["found", "visits", "pageviews", "downloads", "signups", "setup", "cameback"] as const;
export type JourneyStep = (typeof JOURNEY_STEPS)[number];

/** The four steps whose numbers come from outside (read in by an agent through /api/hq/report, never guessed). */
export const READING_STEPS = ["found", "visits", "pageviews", "downloads"] as const;
export type ReadingStep = (typeof READING_STEPS)[number];

export const STEP_LABEL: Record<JourneyStep, string> = {
  found: "Found",
  visits: "Website visits",
  pageviews: "Store page views",
  downloads: "Downloads",
  signups: "Sign-ups",
  setup: "Set up",
  cameback: "Came back",
};

/** The words under a step's name. */
export const STEP_HELP: Record<JourneyStep, string> = {
  found: "Search and AI answers",
  visits: "People on the website",
  pageviews: "Looked at the App Store page",
  downloads: "First-time downloads",
  signups: "Accounts made",
  setup: "Connected one real thing",
  cameback: "Back after day 1 and day 7",
};

/** What a step with no number says it needs: the one thing that connects it. */
export const CONNECT: Record<ReadingStep, string> = {
  found: "Verify skylingsapp.com in Google Search Console and Bing Webmaster Tools.",
  visits: "Turn on visit counting for the website (the builder adds it; then switch on Vercel Web Analytics).",
  pageviews: "Open App Store Connect Analytics for the app once it is on TestFlight or the store.",
  downloads: "Open App Store Connect Analytics for the app once it is on TestFlight or the store.",
};

/** The role that hosts each move's mission. The App Store lead's work sits with the CTO's department. */
export const DEPT: Partial<Record<HqRole, string>> = { developer: "CTO", marketing: "CMO" };

export type Move = {
  n: number;
  title: string;
  /** Who does it, as the research report says. */
  who: string;
  role: HqRole;
  effort: string;
  /** What it should change. */
  change: string;
  measure: string;
  priority: "high" | "normal" | "low";
  /** Under way on 2026-12-07 according to PLAN: the mission starts "doing" with this line. */
  underway?: { progress: string; plan: string };
};

/** The ten ranked moves, from section 4 of the research report. The order is the rank. */
export const MOVES: readonly Move[] = [
  {
    n: 1,
    title: "Move to skylingsapp.com",
    who: "Builder, then the owner clicks verify",
    role: "developer",
    effort: "Small to medium",
    change: "Keeps all future ranking on one name. 301s, canonicals, a new title and description, Search Console on both domains.",
    measure: "Pages indexed on the new domain (Search Console)",
    priority: "high",
    underway: {
      progress: "Stage 1 is being built behind switches that stay off; the words pass is building too and waits for the flip.",
      plan: "PLAN section 2: stage 1 on claude/domain-stage1, the words pass on claude/rename-words, held until the flip.",
    },
  },
  {
    n: 2,
    title: "robots.txt and a sitemap",
    who: "Builder",
    role: "developer",
    effort: "Small",
    change: "Pages get crawled at all. Allow search bots, publish sitemap.xml, llms.txt only if wanted.",
    measure: "Indexed pages in Search Console and Bing Webmaster Tools",
    priority: "high",
  },
  {
    n: 3,
    title: "Visit counting and tagged links",
    who: "Builder, marketer",
    role: "developer",
    effort: "Small",
    change: "We can see where visitors come from. Count visits and put UTM tags on every link we post.",
    measure: "Visits by source",
    priority: "high",
  },
  {
    n: 4,
    title: "The store listing words",
    who: "App Store lead",
    role: "developer",
    effort: "Small",
    change: "Search tap and download rate. Caption the first three screenshots, subtitle, keywords, promotional text.",
    measure: "App Store Connect conversion rate",
    priority: "high",
    underway: {
      progress: "The App Store lead has the listing drafted; the name is waiting on the owner.",
      plan: "PLAN section 9: the App Store record exists as a working name; drafts are in docs/store/app-store.md.",
    },
  },
  {
    n: 5,
    title: "Read App Store Connect analytics weekly",
    who: "App Store lead",
    role: "developer",
    effort: "Small",
    change: "We see the funnel from day one, in a dated file.",
    measure: "Impressions, page views, downloads",
    priority: "normal",
  },
  {
    n: 6,
    title: "Two custom product pages",
    who: "App Store lead",
    role: "developer",
    effort: "Medium",
    change: "A better match for 'student' and 'work plus school' searches.",
    measure: "Conversion per page",
    priority: "normal",
  },
  {
    n: 7,
    title: "A 'What is Skylings' page and 5 to 8 question pages",
    who: "Marketer, builder",
    role: "marketing",
    effort: "Medium",
    change: "Direct answers and AI citations, from real student questions.",
    measure: "Search Console queries and the monthly AI check",
    priority: "normal",
  },
  {
    n: 8,
    title: "The monthly 15-prompt AI check",
    who: "Marketer (agent)",
    role: "marketing",
    effort: "Small",
    change: "A baseline for how AI tools name us, in five tools.",
    measure: "Named, correct, sources (a dated file)",
    priority: "normal",
  },
  {
    n: 9,
    title: "Smart App Banner on the site",
    who: "Builder",
    role: "developer",
    effort: "Small",
    change: "Site visitors become store visits. After the app is live.",
    measure: "Referral source in App Analytics",
    priority: "low",
  },
  {
    n: 10,
    title: "A rating prompt after a real win, and review replies",
    who: "Builder, App Store lead",
    role: "developer",
    effort: "Small to medium",
    change: "The rating, which shows in search and ranks.",
    measure: "Rating count and average",
    priority: "low",
  },
];

/** Every seeded mission's detail starts with this, which is also how the page finds them again. */
export const moveMarker = (n: number) => `Getting found, move ${n} of 10.`;
export const MOVE_TITLE_PREFIX = "Getting found";
export const moveTitle = (m: Move) => `${MOVE_TITLE_PREFIX} ${m.n}: ${m.title}`;
export const moveDetail = (m: Move) =>
  `${moveMarker(m.n)} ${m.change} Measure: ${m.measure}. Who: ${m.who}. Source: docs/research/2026-12-07-getting-found.md, section 4.`;
export const moveNumber = (detail: string | null): number | null => {
  const m = /^Getting found, move (\d{1,2}) of 10\./.exec(detail ?? "");
  return m ? Number(m[1]) : null;
};

/** The words for a mission's status. */
export const MISSION_STATUS: Record<string, string> = {
  todo: "Not started",
  doing: "Under way",
  waiting: "Waiting",
  blocked: "Blocked",
  done: "Done",
  dropped: "Stopped",
};

/** The listing's parts. */
export const STORE_ITEMS = ["name", "subtitle", "keywords", "screenshots", "testflight", "review", "preorder"] as const;
export type StoreItem = (typeof STORE_ITEMS)[number];
export const STORE_STATES = ["not_started", "drafted", "waiting_owner", "in_progress", "done"] as const;
export type StoreState = (typeof STORE_STATES)[number];
export const STORE_STATE_LABEL: Record<StoreState, string> = {
  not_started: "Not started",
  drafted: "Drafted",
  waiting_owner: "Waiting on you",
  in_progress: "In progress",
  done: "Done",
};
export const STORE_LABEL: Record<StoreItem, string> = {
  name: "Name",
  subtitle: "Subtitle",
  keywords: "Keywords",
  screenshots: "Screenshots",
  testflight: "TestFlight build",
  review: "Review",
  preorder: "Pre-order",
};

export type StoreEntry = { state: StoreState; value: string | null; note: string | null; at: string | null };
export type StoreRecord = Record<StoreItem, StoreEntry>;

/** Where the listing stood on 2026-12-07 (docs/store/app-store.md sections 1, 4, 5, 9 and PLAN section 9). The App Store lead updates it. */
export const STORE_SEED: StoreRecord = {
  name: {
    state: "waiting_owner",
    value: "Skylings Ai (working name)",
    note: "Not decided. Proposal A is 'Skylings: Student Planner'. The record can be renamed any time before the first submission.",
    at: null,
  },
  subtitle: {
    state: "drafted",
    value: "Class schedule, shifts, budget",
    note: "Draft for proposal A, 30 of 30 characters. Not typed into App Store Connect.",
    at: null,
  },
  keywords: {
    state: "drafted",
    value: "homework,timetable,school,college,calendar,assignment,study,todo,organizer,agenda,exam,work,tracker",
    note: "Draft, 99 of 100 characters. Not typed into App Store Connect.",
    at: null,
  },
  screenshots: {
    state: "not_started",
    value: null,
    note: "6.9 inch iPhone, 3 to 10, from the demo account. The device run passed on 2026-12-07, so they can be taken.",
    at: null,
  },
  testflight: {
    state: "in_progress",
    value: "Build 1 runs on the owner's iPhone",
    note: "Not on TestFlight yet. Build 2 is held on ios/build-2-domain until the domain flip.",
    at: null,
  },
  review: {
    state: "not_started",
    value: null,
    note: "Not submitted. Waiting on the APNs key, the store name, the demo account and the legal reads (including rule 5.1.1(ix)).",
    at: null,
  },
  preorder: { state: "not_started", value: null, note: "Nothing set in App Store Connect. It can only go live after the app passes review.", at: null },
};

export type SkillLine = { name: string; for: string; who: string };
/** The four getting-found skills, one line each (docs/marketing/skills/README.md, "Getting found"). */
export const SKILLS: readonly SkillLine[] = [
  { name: "store-listing", for: "Writes and checks the App Store name, subtitle, keywords, text and screenshot captions.", who: "App Store lead" },
  {
    name: "search-pages",
    for: "Makes the website easy for Google and Bing to read, and guides the move to skylingsapp.com.",
    who: "Marketer, with the builders",
  },
  { name: "ai-answers", for: "Checks what ChatGPT, Claude, Gemini, Grok and Perplexity say about us each month.", who: "Marketer" },
  { name: "direct-answers", for: "Writes pages that answer a question in their first sentence, so search and voice can lift it.", who: "Marketer" },
];

export const AI_TOOLS = ["chatgpt", "claude", "gemini", "grok", "perplexity"] as const;
export type AiTool = (typeof AI_TOOLS)[number];
export const AI_TOOL_LABEL: Record<AiTool, string> = { chatgpt: "ChatGPT", claude: "Claude", gemini: "Gemini", grok: "Grok", perplexity: "Perplexity" };
