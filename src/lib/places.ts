/**
 * The app's places, in one list. A place is an address and the name a person sees for it in a reply ("Open Work", a link in
 * the chat). Chat links, the "Open ..." buttons, the redirects of places that moved and the tools' own `viewAt` all read
 * this file; `tests/unit/places.test.ts` fails when a tool or a redirect points somewhere that no longer exists, or
 * somewhere that only redirects again.
 *
 * Names here are the names the places already carry for a person (page titles, doors, pills). A rename is a separate,
 * approved change: edit it here and every list follows.
 */
export type Place = { href: string; name: string };

/** Pages that exist. `href` may carry the query or hash that picks the part of the page (the Done side of Goals, say). */
export const PLACES = {
  today: { href: "/", name: "Today" },
  plan: { href: "/plan", name: "Plan" },
  calendar: { href: "/calendar", name: "Calendar" },
  tasks: { href: "/tasks", name: "To-dos" },
  notes: { href: "/notes", name: "Notes" },
  work: { href: "/work", name: "Work" },
  school: { href: "/school", name: "School" },
  money: { href: "/money", name: "Money" },
  accounts: { href: "/finances/accounts", name: "Accounts" },
  investments: { href: "/finances/accounts#investments", name: "Accounts" },
  bills: { href: "/finances/bills", name: "Bills" },
  transactions: { href: "/finances/transactions", name: "Transactions" },
  goals: { href: "/goals", name: "Goals" },
  done: { href: "/goals?view=done", name: "Goals" },
  health: { href: "/habits", name: "Health" },
  chat: { href: "/jarvis", name: "Skyling" },
  updates: { href: "/jarvis/says", name: "Updates" },
  filed: { href: "/jarvis/says#filed", name: "Updates" },
  profile: { href: "/jarvis/profile", name: "Profile" },
  memory: { href: "/jarvis/profile#memory", name: "Profile" },
  settings: { href: "/settings", name: "Settings" },
  you: { href: "/settings/profile", name: "You and the look" },
  notifications: { href: "/settings/notifications", name: "Notifications" },
  connected: { href: "/settings/integrations", name: "Connected" },
  security: { href: "/settings/security", name: "Sign-in and locks" },
  data: { href: "/settings/data", name: "Privacy and your data" },
} as const satisfies Record<string, Place>;

/**
 * Addresses that used to be places and now only send people on. Each one names its final place, never another moved address,
 * so a bounce is one hop. `redirect: true` means next.config.ts redirects it (the others redirect from their own page file,
 * which keeps the query string they were opened with).
 */
export const MOVED: { from: string; to: Place; redirect?: boolean }[] = [
  { from: "/finances", to: PLACES.money },
  { from: "/wealth", to: PLACES.investments },
  { from: "/milestones", to: PLACES.done },
  { from: "/inbox", to: PLACES.filed, redirect: true },
  { from: "/finances/rules", to: { href: "/finances/transactions?rules=1", name: "Transactions" } },
  { from: "/finances/budgets", to: PLACES.money },
  { from: "/finances/subscriptions", to: PLACES.bills },
  { from: "/school/due", to: { href: "/school#due", name: "School" } },
  { from: "/jarvis/memory", to: PLACES.memory, redirect: true },
  { from: "/settings/memory", to: PLACES.memory },
  { from: "/jarvis/ideas", to: PLACES.chat, redirect: true },
];

/** Settings pages that have no door of their own in the lists above but are real (read by the link namer only). */
const MORE_NAMES: Record<string, string> = {
  "/settings/jarvis": "Skyling",
  "/settings/invite": "Invite and feedback",
  "/settings/text": "Text your skyling",
  "/settings/plan": "Plan",
};

const split = (href: string) => {
  const m = /^([^?#]*)([?#].*)?$/.exec(href.trim());
  return { path: (m?.[1] ?? "").replace(/(.)\/+$/, "$1"), rest: m?.[2] ?? "" };
};
const pathOf = (href: string) => split(href).path;

const NAMES = new Map<string, string>();
for (const p of Object.values(PLACES)) if (!NAMES.has(pathOf(p.href))) NAMES.set(pathOf(p.href), p.name);
for (const [path, name] of Object.entries(MORE_NAMES)) if (!NAMES.has(path)) NAMES.set(path, name);

const MOVED_BY_PATH = new Map(MOVED.map((m) => [m.from, m.to]));

/** Every address a reply may name: the live places and the moved ones (which link to where they went). */
export const KNOWN_PATHS = [...new Set([...NAMES.keys(), ...MOVED.map((m) => m.from)])].filter((p) => p !== "/");

/**
 * Where an in-app address really is: a moved address gives its final place (with the query a caller added, so
 * "/milestones?imported=1" stays "/goals?view=done&imported=1"), anything else comes back unchanged.
 */
export function placeHref(href: string): string {
  const { path, rest } = split(href);
  const to = MOVED_BY_PATH.get(path);
  if (!to) return href;
  if (!rest.startsWith("?")) return rest.startsWith("#") ? `${to.href.split("#")[0]}${rest}` : to.href;
  const [base, hash = ""] = to.href.split("#");
  const query = rest.slice(1).split("#")[0];
  return `${base}${base.includes("?") ? "&" : "?"}${query}${hash ? `#${hash}` : ""}`;
}

/** The name a person sees for a known address (a query or hash is allowed, a moved address gives its new place's name), else null. */
export function placeName(href: string): string | null {
  const { path } = split(href);
  return MOVED_BY_PATH.get(path)?.name ?? NAMES.get(path) ?? null;
}

/** next.config.ts redirects, one hop each, from the moved addresses it owns. */
export const configRedirects = () => MOVED.filter((m) => m.redirect).map((m) => ({ source: m.from, destination: m.to.href, permanent: false as const }));
