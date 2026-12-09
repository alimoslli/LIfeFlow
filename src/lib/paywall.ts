/**
 * The free and paid split for the iPhone app (owner, 2026-12-09), kept as data. It does nothing until PAYWALL_IN_APP is "on":
 * `paywallInApp()` is false by default, and the code that connects things (billing.ts `canConnect`, `FREE_IN_APP`) is unchanged.
 * Turning it on is a later, separate step, after the app sells the purchase.
 */
export const PAYWALL_PLAN = {
  free: {
    /** The sky with one connection of any kind. */
    connections: 1,
    manualEntry: true,
    checkIns: true,
    /** A small number of skyling messages a month (the number is the owner's to set). */
    skylingMessagesPerMonth: 30,
    voice: false,
  },
  paid: {
    connections: "all", // bank (Plaid), Gmail and every other
    voice: true,
    skylingMessagesPerMonth: "bigger", // the Pro allowance, services/ai-limits.ts
    deeperMoneyViews: true,
  },
} as const;

export const paywallInApp = (env: Record<string, string | undefined> = process.env) => env.PAYWALL_IN_APP?.trim().toLowerCase() === "on";

/** What the plan allows, as data. With the flag off, everyone gets the paid side (the product today). */
export function allowanceFor(paid: boolean, env: Record<string, string | undefined> = process.env) {
  return !paywallInApp(env) || paid ? { paid: true as const, ...PAYWALL_PLAN.paid } : { paid: false as const, ...PAYWALL_PLAN.free };
}

/**
 * Student price ($8.99 a month) hook. Not built: a school email check comes later. Until then nobody is a student for pricing, and the
 * product id for the student price is only a config placeholder.
 */
export const studentPriceEligible = (_email: string): boolean => false;

/** Product ids are config (App Store Connect decides them); comma separated. Unset means any product of our bundle is accepted. */
export const appStoreProductIds = (env: Record<string, string | undefined> = process.env) =>
  (env.APP_STORE_PRODUCT_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
