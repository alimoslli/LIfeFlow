import type { PixelName } from "@/components/pixel/art";
import type { HqRole } from "@/server/db/schema";

/**
 * Who is on the team (owner, 2026-11-29; ONE-SCREEN.md, VOICE.md rule 11, the approved v12 desks). The one place for titles, names, pictures, colours and the plain line on what each one does: the room shows
 * titles only, the Team page adds names. Each head's team are the people working under them, one plain line each.
 *
 * `role` ties a head to its department in HQ's records (missions, cards, its private line). The Chief of Staff has none (it answers from HQ itself). An empty seat has none either: hiring
 * one is a card the owner says yes to (PRODUCT.md "Hiring a new agent"), so the seat shows without Talk or Message.
 * Colours: eight clear hues, no green (owner), each well over 3:1 on the night sky (tests/unit/hq-roster.test.ts); the
 * office lights a head's team dots in it.
 */

export type TeamMember = { name: string; job: string };
export type TeamHead = {
  key: string;
  /** Their desk and face pictures: public/hq/desks/<pic>-working|off.webp and public/hq/people/<pic>.webp. */
  pic: string;
  role: HqRole | null;
  title: string;
  name: string;
  icon: PixelName;
  /** Their colour: the lit dots of their team in the office. */
  fill: string;
  /** One plain line on what they do. */
  job: string;
  team: TeamMember[];
};

export const COO: TeamHead = {
  key: "coo",
  pic: "coo",
  role: "assistant",
  title: "COO",
  name: "Maya Lin",
  icon: "flag",
  fill: "#fff1d2",
  job: "Runs the team day to day and tells you what needs you.",
  team: [],
};

/**
 * The Chief of Staff (owner, 2026-11-30): reads his words first and answers from HQ itself within seconds
 * (services/hq-staff.ts). Not a chat with a department, so no `role`: no missions, no private line, no key.
 */
export const STAFF: TeamHead = {
  key: "staff",
  pic: "staff",
  role: null,
  title: "Chief of Staff",
  name: "Claire Bennett",
  icon: "chat",
  fill: "#ffe08a",
  job: "Reads what you say first, answers right away, and hands real work to the right head with a clear brief.",
  team: [],
};

/** The office's order: two columns under the owner's and the COO's desks, left then right, row by row. */
export const HEADS: readonly TeamHead[] = [
  {
    key: "cfo",
    pic: "cfo",
    role: "finance",
    title: "CFO",
    name: "Victor Hale",
    icon: "money",
    fill: "#f5968a",
    job: "Watches the money and the spend limits.",
    team: [{ name: "Ruth Kim", job: "Checks prices and spending" }],
  },
  {
    key: "design",
    pic: "design",
    role: "designer",
    title: "Chief Design Officer",
    name: "Owen Park",
    icon: "pencil",
    fill: "#ffdb6a",
    job: "Decides what the app does and how it looks.",
    team: [
      { name: "Nina Brooks", job: "Draws the screens" },
      { name: "Ethan Ross", job: "Watches how students use the app" },
    ],
  },
  {
    key: "cto",
    pic: "cto",
    role: "developer",
    title: "CTO",
    name: "Priya Shah",
    icon: "cog",
    fill: "#bba6f6",
    job: "Builds the app and keeps it working.",
    team: [
      { name: "Sam Ortiz", job: "Checks every code change" },
      { name: "Leo Chen", job: "Keeps the app up and fast" },
      { name: "Ava Kim", job: "Keeps the data correct" },
      { name: "Ben Carter", job: "Puts updates live" },
    ],
  },
  {
    key: "qa",
    pic: "quality",
    role: "qa",
    title: "Quality & Security",
    name: "Grace Moreno",
    icon: "shield",
    fill: "#ffc58e",
    job: "Tests everything and keeps data safe.",
    team: [
      { name: "Tara Nguyen", job: "Tests every screen" },
      { name: "Daniel Ross", job: "Keeps accounts and data safe" },
      { name: "Hannah Wolfe", job: "Tracks the legal rules" },
    ],
  },
  {
    key: "ai",
    pic: "ai",
    role: "ailab",
    title: "Chief AI Officer",
    name: "Kenji Mori",
    icon: "wand",
    fill: "#82a4f4",
    job: "Trains our own AI and checks its answers.",
    team: [
      { name: "Sofia Alvarez", job: "Writes real-life tests for the skyling" },
      { name: "Ezra Lane", job: "Checks the skyling's answers" },
      { name: "Mina Patel", job: "Scores the answers" },
    ],
  },
  {
    key: "fb",
    pic: "feedback",
    role: "support",
    title: "Customer Feedback",
    name: "Rosa Delgado",
    icon: "chat",
    fill: "#ffb0c6",
    job: "Turns what users say into fixes.",
    team: [{ name: "Noah Price", job: "Answers people's reports" }],
  },
  {
    key: "cmo",
    pic: "cmo",
    role: "marketing",
    title: "CMO",
    name: "Chloe Dubois",
    icon: "video",
    fill: "#e284d9",
    job: "Makes the videos and gets people to find us.",
    team: [
      { name: "Marcus Hill", job: "Makes the videos" },
      { name: "Zoe Adams", job: "Talks with our followers" },
      { name: "Jade Morgan", job: "Works with schools" },
      { name: "Liam Foster", job: "Sees what brings people in" },
    ],
  },
  {
    key: "res",
    pic: "research",
    role: "researcher",
    title: "Head of Research",
    name: "Aaron Blake",
    icon: "find",
    fill: "#74d6fb",
    job: "Finds out what students need next.",
    team: [],
  },
];

/** The COO and every head with a department, by role (the room's titles and pictures come from here). */
const BY_ROLE = new Map<HqRole, TeamHead>([COO, ...HEADS].filter((h) => h.role).map((h) => [h.role!, h]));
export const headOf = (role: HqRole): TeamHead => BY_ROLE.get(role)!;
export const headByKey = (key: string): TeamHead | null => [COO, STAFF, ...HEADS].find((h) => h.key === key) ?? null;
export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .join("");
