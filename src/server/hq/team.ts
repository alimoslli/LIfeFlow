import type { HqRole } from "../db/schema";

/**
 * LifeFlow HQ's eight employees (ADR 0024, 0026): the COO and seven departments. They are the face of the owner's real
 * Claude Code chats: none of them is an AI model of its own, and nothing here runs a model. The founder (the owner) has a room
 * too but is not an employee.
 */
export type Employee = {
  role: HqRole;
  /** What the owner sees on the door. */
  title: string;
  /** Three or four words on what they do. */
  tagline: string;
  /** The jobs from the owner's brief, shown on the employee page. */
  jobs: string[];
  /** What they look like doing their job, used for the "Working" line. */
  workingLine: string;
  /** Their main chat, by title, so the page can explain an empty mapping. */
  chatTitle: string | null;
  /**
   * Whether this department has its own Claude Code chat. QA, Customer Success and Research don't: the COO starts
   * them inside its rounds, so "no chat" is normal and never means offline (ADR 0026, 0029).
   */
  ownChat: boolean;
  /** Their rules, which every chat doing their work follows (the desk's first prompt names it). */
  agent: string;
};

export const EMPLOYEES: readonly Employee[] = [
  {
    role: "assistant",
    title: "COO",
    tagline: "Runs the company · Reports to you",
    jobs: [
      "Runs every scheduled round and decides the order of work",
      "Hands work between departments",
      "Makes the decisions you have delegated, and logs them",
      "Brings you one short brief per round",
      "Tells you what needs your yes and what to do next",
    ],
    workingLine: "Running the round",
    chatTitle: "LF COO",
    ownChat: true,
    agent: ".claude/agents/coo.md",
  },
  {
    role: "developer",
    title: "Engineering",
    tagline: "Fixes · Tests · Reliability",
    jobs: ["Keeps the current app running", "Fixes bugs", "Improves speed and reliability", "Debugs connections and integrations", "Runs the tests"],
    workingLine: "Coding at the desk",
    chatTitle: "LF Main",
    ownChat: true,
    agent: ".claude/agents/engineer.md",
  },
  {
    role: "designer",
    title: "Product & Design",
    tagline: "V3 · Prototypes · UX",
    jobs: ["Builds LifeFlow V3 on its own branch", "Draws prototypes as pictures", "Writes UX proposals for your yes", "Refines the experience"],
    workingLine: "Sketching on the tablet",
    chatTitle: "LF V3",
    ownChat: true,
    agent: ".claude/agents/product-designer.md",
  },
  {
    role: "researcher",
    title: "Research & Insights",
    tagline: "Competitors · Needs · Situations",
    jobs: [
      "Researches competitors",
      "Reads real complaints and needs",
      "Looks into new tech and connections",
      "Grows the situation library",
      "Keeps a backlog with sources",
    ],
    workingLine: "Reading with the magnifier",
    chatTitle: null,
    ownChat: false,
    agent: ".claude/agents/market-researcher.md",
  },
  {
    role: "marketing",
    title: "Marketing & Growth",
    tagline: "Content · Social · Analytics",
    jobs: [
      "Marketing plan",
      "Concepts, scripts and drafts",
      "Schedules approved posts for your review",
      "Reads the real numbers",
      "Comments, messages and feedback",
    ],
    workingLine: "Filming at the ring light",
    chatTitle: "LF Marketing",
    ownChat: true,
    agent: ".claude/agents/marketer.md",
  },
  {
    role: "qa",
    title: "Quality & Security",
    tagline: "Audits · Reviews · Tests",
    jobs: ["Audits the app on phone and web", "Runs the end-to-end tests", "Reviews money, security and data changes", "Hands fixes to Engineering"],
    workingLine: "Testing every screen",
    chatTitle: null,
    ownChat: false,
    agent: ".claude/agents/qa-security.md",
  },
  {
    role: "support",
    title: "Customer Success",
    tagline: "Errors · Patterns · Fixes",
    jobs: [
      "Reads the app's error reports",
      "Spots what keeps breaking for people",
      "Turns errors into fixes for Engineering",
      "Never reads anyone's private content",
    ],
    workingLine: "Reading the error feed",
    chatTitle: null,
    ownChat: false,
    agent: ".claude/agents/customer-success.md",
  },
  {
    role: "ailab",
    title: "AI Lab",
    tagline: "Our own model · GPUs · Scorecards",
    jobs: [
      "Our own model: tests open models on rented GPUs and scores each skill",
      "Runs the skyling bake-offs",
      "Keeps a scorecard for each skill",
      "Reports cost and results to the COO",
    ],
    workingLine: "Running tests on the GPUs",
    chatTitle: "GPU rent work",
    ownChat: true,
    agent: ".claude/agents/ai-lab.md",
  },
  {
    role: "finance",
    title: "Finance",
    tagline: "Spend · Budgets · Usage plan",
    jobs: [
      "Adds up what the team and the app's AI really cost",
      "Checks each head's month against the limit you set",
      "Proposes cheaper ways to run the rounds, for your yes",
      "Never spends, never changes a limit or a price",
    ],
    workingLine: "Adding up the spend",
    chatTitle: null,
    ownChat: false,
    agent: ".claude/agents/cfo.md",
  },
];

/**
 * The old admin building (ADR 0029) has a rendered room per person and no room for the CFO, who was hired after it
 * was drawn (2026-11-30) and lives in the new HQ at /hq. Its snapshot lists everyone but the CFO.
 */
export const BUILDING_EMPLOYEES: readonly Employee[] = EMPLOYEES.filter((e) => e.role !== "finance");

export const employee = (role: HqRole): Employee => EMPLOYEES.find((e) => e.role === role)!;

export const isHqRole = (v: unknown): v is HqRole => typeof v === "string" && EMPLOYEES.some((e) => e.role === v);

/** Weekly usage plan (owner's brief, section 9): aim for 35–40% of the week for automated work, never above 50%. */
export const USAGE_PLAN = { targetLow: 35, target: 40, ceiling: 50, split: { engineering: 25, marketing: 15, reserve: 10 } } as const;

/** Opens a real Claude Code session (the supported way to continue a chat: claude.ai or the Claude app). */
export const chatUrl = (sessionId: string) => `https://claude.ai/code/${encodeURIComponent(sessionId)}`;
