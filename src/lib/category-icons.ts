import type { PixelName } from "@/components/pixel/art";

/**
 * A pixel icon for what a transaction was for (owner's yes, 2026-12-06: no coloured letter circles). Matches the person's own
 * category names, forgiving about case, "&" and plural, and falls back to a neutral receipt, never a guess at a vendor.
 * Only icons we already draw.
 */
const BY_NAME: Record<string, PixelName> = {
  "food & dining": "meal",
  groceries: "bag",
  restaurants: "meal",
  coffee: "coffee",
  "food delivery": "meal",
  "bars & alcohol": "meal",
  housing: "home",
  rent: "home",
  utilities: "idea",
  internet: "idea",
  transportation: "car",
  gas: "car",
  "ev charging": "plug",
  rideshare: "car",
  "public transit": "car",
  parking: "car",
  "car maintenance": "car",
  shopping: "bag",
  clothing: "bag",
  electronics: "bag",
  household: "home",
  "online shopping": "bag",
  entertainment: "star",
  streaming: "video",
  events: "star",
  games: "star",
  "hobbies & sports": "workout",
  health: "health",
  pharmacy: "health",
  fitness: "workout",
  medical: "health",
  "dental & vision": "health",
  "mental health": "health",
  education: "books",
  tuition: "school",
  "books & supplies": "books",
  "bills & subscriptions": "bill",
  phone: "bill",
  insurance: "shield",
  software: "bill",
  subscriptions: "repeat",
  "personal care": "person",
  "cash & atm": "money",
  travel: "plane",
  flights: "plane",
  "hotels & lodging": "home",
  activities: "star",
  sports: "workout",
  "gifts & donations": "gift",
  "fees & interest": "card",
  income: "payday",
  paycheck: "payday",
  "side income": "payday",
  "interest income": "money",
  transfers: "sync",
  "credit card payment": "card",
  "savings transfer": "sync",
  "investment transfer": "sync",
};

const NEUTRAL: PixelName = "bill";

export function categoryIcon(categoryName: string | null | undefined, kind?: string): PixelName {
  const key = (categoryName ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (key && BY_NAME[key]) return BY_NAME[key];
  if (kind === "transfer") return "sync";
  if (kind === "income") return "payday";
  return NEUTRAL;
}
