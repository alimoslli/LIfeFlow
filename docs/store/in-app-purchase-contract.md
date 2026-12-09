# In-app purchase: what the server gives the iPhone app (2026-12-09)

For LF App Store. Server side only; nothing here touches `ios/`. Bundle id `com.skylingsapp.app`.

## Product ids (config, not code)
App Store Connect decides them. Placeholders: `skylings.pro.monthly` ($13.99) and `skylings.pro.student.monthly` ($8.99).
Server setting `APP_STORE_PRODUCT_IDS` (comma list); when unset, any auto-renewable product of our bundle is accepted.
Both products belong to one subscription group. No trial dates or amounts are stated anywhere until the owner sets them.

## 1. Get the account token (signed in)
`GET /api/app-store/account-token` -> `{ "appAccountToken": "<uuid>" }` (session cookie, no-store).
Stable for the person. Pass it to StoreKit 2 on every purchase: `Product.purchase(options: [.appAccountToken(uuid)])`.
A purchase without it, or with another person's, is refused (403).

## 2. Send the purchase (signed in)
After `Transaction` is verified by StoreKit, and on every launch for `Transaction.currentEntitlements` and after a restore:
`POST /api/app-store/transaction` with `{ "signedTransaction": "<the JWS: transaction.jsonRepresentation's signed form, i.e. VerificationResult.jwsRepresentation>" }`.
Same-origin app request with the session cookie. Response `{ ok, status, expiresAt }`. 400 = could not be verified, 401 = not signed in, 403 = not this account's purchase, 429 = slow down (30 an hour).
The server checks the JWS itself (Apple Root CA G3 chain, signature, bundle, environment, account token). The app's own say-so counts for nothing. Call `transaction.finish()` after a 200.

## 3. Server notifications (Apple to us)
In App Store Connect set the V2 URL (production and sandbox) to `https://<site>/api/app-store/notifications`. Handled: SUBSCRIBED, DID_RENEW,
DID_FAIL_TO_RENEW (grace period keeps Pro until its end), EXPIRED, GRACE_PERIOD_EXPIRED, REFUND, REVOKE, DID_CHANGE_RENEWAL_STATUS.
Idempotent by notificationUUID; an unknown person is recorded and ignored (200); a bad signature is 400.

## What the app should read
After a purchase, refresh the session's plan: Pro is on while `users.apple_pro_until` is in the future (server-side `isPro`). Sandbox purchases
(TestFlight, App Review) are accepted and marked `sandbox`.

## Not on yet
- `PAYWALL_IN_APP=on` (default off) will use the free/paid split in `src/lib/paywall.ts`. Nothing reads it yet; connecting stays free in the app (`FREE_IN_APP`, `canConnect`) until the app sells the purchase, then that goes in a separate step.
- Student price: `studentPriceEligible()` (src/lib/paywall.ts) is still the offer hook and still says no. The server side of the school-email check is built (`services/student-email.ts`: `isVerifiedStudent`, actions `student.sendCode` / `student.confirm`, no screen yet). TODO: the offer path needs a screen the owner has approved, then `studentPriceEligible` becomes `isVerifiedStudent(scope)` (it is async and per user, so its signature changes); until then show the $8.99 product to nobody.
- Open: confirm `APPLE_ROOT_CA_G3_SHA256` in `src/server/integrations/app-store.ts` against Apple's downloaded certificate (apple.com was unreachable when this was built). A wrong value fails closed.

## Sandbox purchases in production (decided)
Sandbox transactions and notifications are always recorded (`environment = sandbox`). On a production deployment (`VERCEL_ENV=production`) a sandbox purchase
grants Pro only to the demo account, admins (`ADMIN_EMAILS`) and emails or user ids listed in `APP_STORE_SANDBOX_ACCOUNTS` (comma separated; put the
App Review account there). For everyone else it never sets `apple_pro_until`, so a free sandbox purchase can't unlock paid AI. Dev, previews and tests count sandbox as before.

## Known note (F6)
A refund of one past month can revoke the subscription until the app next posts a current transaction (launch, restore). Accepted for now; the app posts `Transaction.currentEntitlements` on every launch.
