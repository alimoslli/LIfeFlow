# In-app purchase: the iPhone side (plan, 2026-12-09)

LF App Store's plan against `in-app-purchase-contract.md`. **Not started:** nothing is built and no product is made in App Store Connect until the COO passes on the owner's yes to the free/paid split and the prices ($13.99, students $8.99).

## What gets built (one builder, one branch `ios/storekit`)
1. `NativePurchasePlugin` (Swift, StoreKit 2, iOS 16+): `products(ids)`, `buy(id)`, `restore()`, `currentEntitlements()`.
   - `buy`: first `GET /api/app-store/account-token`, then `Product.purchase(options: [.appAccountToken(uuid)])`. No token, no purchase.
   - After every verified transaction, and for each `Transaction.currentEntitlements` at launch and after restore: `POST /api/app-store/transaction` with `jwsRepresentation`, then `finish()` only after a 200. A 4xx leaves it unfinished, so StoreKit offers it again; a 429 waits.
   - `Transaction.updates` is listened to from launch (renewals, Ask to Buy, refunds made outside the app).
2. `src/lib/native-purchase.ts`: the web side's bridge; off outside the shell. Product ids come from the server (`APP_STORE_PRODUCT_IDS`), never typed in the app.
3. The paywall sheet (the owner's picture first): price from StoreKit's own `displayPrice` (never typed), the plan's terms, Restore, Terms and Privacy links, and "Manage subscription" (`showManageSubscriptions`). Apple's rule 3.1.2 needs all of these on the screen that sells.
4. After a 200, the page re-reads the plan; Pro is whatever the server says (`isPro`), never the app's guess.

## Tests
Unit: the bridge's calls and refusals (no token, 403, 429). The StoreKit side is checked on macOS CI with a `.storekit` configuration file (local test purchases, no money, no Apple account) and then in TestFlight's sandbox.

## Open points (owner, via the COO)
- **Student price (decided, owner 2026-12-09).** Students verify a school email: a 6-digit code to a .edu or listed school domain, re-checked yearly, built by LF Main behind `studentPriceEligible()`. Apple can't limit a product to students, so the app shows the $8.99 product only when that says yes.
- **App Review account.** Its email goes in `APP_STORE_SANDBOX_ACCOUNTS`, or review's test purchase unlocks nothing.
- **Apple root certificate.** `APPLE_ROOT_CA_G3_SHA256` still to confirm against Apple's file (apple.com is blocked from the cloud here too). The value matches the published G3 fingerprint as I know it; the owner can confirm in one command on his Mac (below).

## App Store Connect steps (for the owner, only after the yes)
1. Agreements, Tax and Banking: the Paid Apps agreement signed, bank and tax filled in (purchases fail without it).
2. App > Subscriptions: one group "Skylings Pro"; two auto-renewable monthly products with the ids the COO confirms (placeholders `skylings.pro.monthly`, `skylings.pro.student.monthly`), prices $13.99 and $8.99, a display name and description each, a review screenshot of the paywall.
3. App > App Information > App Store Server Notifications: Version 2, production and sandbox URL `https://<app address>/api/app-store/notifications` (the address after switch-over day).
4. Users and Access > Sandbox: one sandbox tester for his own test purchases.

Confirm the certificate (Mac Terminal):
`curl -sO https://www.apple.com/certificateauthority/AppleRootCA-G3.cer && shasum -a 256 AppleRootCA-G3.cer`
It must read `63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179`.
