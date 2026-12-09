# App Store purchase: second security read (2026-12-09, branch claude/app-store-purchase at 2f333446)

**Verdict: ship with notes.** The verifier held against forged chains, an RSA intermediate, a 4-certificate chain, the wrong token type for each route
(a notification where a transaction goes, and the reverse) and another app's bundle.

| # | Finding | Severity | What was done |
|---|---|---|---|
| F1 | Apple Pro escaped the monthly Pro AI cap: three callers built the AI subject without `appleProUntil` | medium | `subjectFor` always reads plan and `apple_pro_until` from the user's row (a hint is ignored), so Stripe Pro and Apple Pro are capped the same. Tested. |
| F2 | `recordTransaction` marked a row expired when the posted transaction's expiry had passed, ending grace early | medium | Grace and billing retry stay unless the transaction has a later expiry or is revoked. Tested. |
| F3 | Sandbox counted on any non-production deployment, but previews share the live database | low | Sandbox counts freely only with no `VERCEL_ENV` (local dev, tests); a preview is treated like production. Tested. |
| F4 | A JWS header of `null` threw a TypeError and the public route answered 500 | low | Malformed header, payload or notification shape is the verifier's own refusal (400). Tested. |
| F5 | The product allow-list was checked only on the transaction route | low | Also checked in `applyNotification` (ignored); in production everything is refused while `APP_STORE_PRODUCT_IDS` is unset. Tested. |
| F6 | A refund of one past month revokes Pro until the app next posts a transaction | note | Not changed; noted in the contract doc. |
| F7 | The account-token check ran outside the write's lock and could race an under-13 lock | low | The token and the age-lock flag are checked under the same row lock as the write. Tested. |
