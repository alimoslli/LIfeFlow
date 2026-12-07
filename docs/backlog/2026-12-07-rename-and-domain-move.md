# The rename and the domain move: lifeflowweb.com to skylingsapp.com

Spec, 2026-12-07. Docs only. Nothing here changes the product until the owner says yes (see "Decisions for the owner").

Sources read: CLAUDE.md (first ground rule), `docs/research/2026-12-07-getting-found.md` and its `search-pages` skill draft, `docs/ios-build.md`, `docs/native-app-plan.md`, `docs/store/app-store.md`, `docs/go-live-checklist.md`, `capacitor.config.ts`, and the code listed in section 2.

## 0. What "done" means

- The site, the sign-in providers, the email and the iPhone app all live on `skylingsapp.com`.
- `lifeflowweb.com` keeps answering for at least one year: pages redirect, the universal-link file keeps answering, nothing a person already holds breaks without a way back.
- The words say "Skylings" (and "Skylings by LifeFlow" where the company is named) in one planned pass, not piecemeal.
- Out of scope: the LLC, a new design, new pages, a changed bundle ID (`com.skylingsapp.app` is permanent), renaming the repo or code names.

## 1. Short answer

Four stages and one later clean-up. Only stage 3 needs a new app build. The best moment is now, before TestFlight build 2 ships and before App Review, because the reviewed build is the one that ships (`docs/store/app-store.md`, line 167) and nobody real has an account yet.

| Stage | What | Needs a new app build? | Can land before TestFlight build 2? |
| --- | --- | --- | --- |
| 0 | Owner's console work, additive only (DNS, Vercel, Google, Apple, Microsoft, Plaid, Resend, Search Console, Bing). Nothing breaks. | No | Yes |
| 1 | Code made ready for two hosts, still serving the old one as home. Redirect rules written and tested, switched off. | No | Yes |
| 2 | The flip: `APP_URL` and friends move to skylingsapp.com, redirects on, Change of Address. | No (build 1 is expected to follow the redirect, see 3.8; confirm on a phone first) | Yes |
| 3 | Build 2 loads skylingsapp.com directly. | Yes | This is build 2 |
| 4 | The words, in one pass (web, email, push, legal, store, marketing). | No for the web; the store listing is App Store Connect text | Yes, but at least a week after stage 2 |
| Later | "Skylings by LifeFlow" company page; drop lifeflowweb.com only after a year, with a build. | Dropping the old host from the entitlement needs a build | No |

Why this order: Google says do not change the domain, the URLs and the design in the same week. So the flip (stage 2) keeps today's words, and the words (stage 4) follow once the redirects settle. With no search history, the cost of doing both together is small (decision 3 below), but the safe order costs only a week.

## 2. What is bound to the domain today (read in the code)

| Thing | Where | How it is bound |
| --- | --- | --- |
| Public address | `APP_URL` env. Read by `server/auth/passkeys.ts`, `google-signin.ts`, `apple.ts`, `integrations/google.ts`, `microsoft.ts`, `plaid.ts`, `billing.ts`, `services/youre-in.ts`, `app/layout.tsx` (metadataBase), the waitlist page | All OAuth redirect URIs are `${APP_URL}/api/.../callback`. The Google and Microsoft start routes refuse to start on another host (the state cookie would be lost). |
| Fallbacks hard-coded to lifeflowweb.com | `youre-in.ts:46`, `(onboarding)/waitlist/page.tsx:59`, `app/layout.tsx:20`, `components/hq/office-scene.tsx:28` (`CEO_SITE`), `capacitor.config.ts`, `.github/workflows/ios.yml:23`, `desktop/src/config.cjs` and `updater.cjs` (the Mac app) | Must be changed in stage 2 or 3. |
| Passkeys | `relyingParty()` in `passkeys.ts`: `rpID` is `WEBAUTHN_RP_ID` or the hostname of `APP_URL`; `rpName` is "LifeFlow" | A passkey is bound to its rpID. Stored: public key, credential id, counter (ADR 0011). |
| Universal links and the passkey link to the app | `src/app/.well-known/apple-app-site-association/route.ts`, `server/auth/aasa.ts`, `ios/App/App/App.entitlements` | Already lists BOTH `skylingsapp.com` and `lifeflowweb.com` (applinks and webcredentials). Needs `APPLE_TEAM_ID`. Public in `proxy.ts`. |
| iPhone shell | `capacitor.config.ts` (`CAP_SERVER_URL`, default lifeflowweb.com; `allowNavigation` already has both hosts), `NativeHealthPlugin.swift:26` (both hosts), `appendUserAgent: "LifeFlowApp"`, `ios.scheme: "LifeFlow"` | The server address is baked into a build at `cap sync`. |
| Sign in with Google | Same OAuth client as Gmail. Redirect URIs `/api/auth/google/callback` and `/api/integrations/google/callback`. The in-app sheet ends at `https://<host>/app-return`. | Console list, plus consent-screen home, privacy and terms links and the Search Console domain. |
| Sign in with Apple | `APPLE_CLIENT_ID` (a Services ID), return URL `/api/auth/apple/callback` | The Services ID lists domains and return URLs. |
| Microsoft | `/api/integrations/microsoft/callback` | Entra redirect URI list. |
| Plaid | `PLAID_REDIRECT_URI` = `https://<host>/plaid-oauth` | Plaid dashboard allowed list, plus the universal link for the app. |
| Stripe | `billing.ts` uses `APP_URL`; the web paywall is off (owner, 2026-11-21) | Checkout return URLs and the webhook URL would need the move if Stripe is ever turned on. Not needed now. |
| Twilio | The number's "A message comes in" webhook, `https://lifeflowweb.com/api/sms/inbound` (PLAN section 10) | Set in Twilio's console. A redirect does not fix a webhook. |
| Email out | Resend: `EMAIL_FROM` (go-live checklist example `LifeFlow <hello@lifeflowweb.com>`), `RESEND_API_KEY`. Support address is already `support@skylingsapp.com` (GoDaddy mailbox). | SPF and DKIM are on the sending domain. Push's VAPID subject falls back to `notifications@lifeflow.app` if `LEGAL_CONTACT_EMAIL` is unset (`services/push.ts:18`), a stale default. |
| Email in | `INBOX_DOMAIN` (Postmark, an MX on a subdomain), each person's address is `u-<token>@<INBOX_DOMAIN>` | People have already given this address to others. Must keep working. |
| Cookies | No `domain` attribute anywhere (searched `src`). `secure` in production, httpOnly. Names include the session cookie and `lf_chat`, `lf_device`, `lf_text`. | Host-only: a cookie never crosses to another host. |
| Service worker and manifest | `public/sw.js` (`lf-v6`, scope `/`), `src/app/manifest.ts` (`id: "/"`, name "LifeFlow", icons `lifeflow-mark-*`). Push uses the browser's per-origin subscription. | Everything is per origin. |
| Search | No robots.txt, sitemap, canonical or structured data exist (research report; confirmed: none in `src/app` or `public`). Metadata says LifeFlow. | Added in stage 1. |
| HQ | `HQ_HOST` is `hq.lifeflowweb.com` (`lib/hq-host.ts`); the proxy and passkeys add it as a second origin. HQ keys and cloud chats reach `lifeflowweb.com` through a network allowlist (`desk.ts`). | Owner-only. See decision 6. |

Count of the word "LifeFlow" in `src` (`.ts` and `.tsx`): about 379 lines. By area, biggest first: legal pages 98 (terms 25, privacy 18, integrity 4, plus the rest of the legal folder), the signed-in app screens 47, server services 33 (emails, notices, proactive wording), the Today clock and sky 29, the Mac app screens 23, the skyling's own server code 20 (prompts, tool text), sign-in screens 16 (+ auth server 14), chat components 15, integrations 12, the landing page 10, the API routes 10, HQ and admin about 20, layout and manifest 12. Many of those are code comments or internal names. A user-facing count needs its own pass (stage 4 starts with it).

## 3. The stages, in order

### Stage 0: owner's console work (additive, nothing breaks, before anything else)

Every step ADDS the new address next to the old one. Nothing is removed or replaced. If a console cannot hold both, stop and tell the COO.

0.1 GoDaddy DNS (skylingsapp.com).
- Sign in at godaddy.com, My Products, find skylingsapp.com, DNS (check in the console for the exact button name; GoDaddy renames it often).
- Do not touch the MX records or the mail TXT records. They belong to the GoDaddy mailbox (`support@skylingsapp.com`). Write them down first (screenshot) so any slip can be put back.
- Point the site at Vercel with the exact records Vercel shows in step 0.2 (normally an A record for the root name and a CNAME for `www`). Do not delete anything GoDaddy created for mail.
- ONE SPF record. A domain may have one TXT record starting `v=spf1`, never two. Put every sender in it: GoDaddy's mail, Resend, and any other (Postmark does not send from this domain; it only receives). Edit the existing SPF TXT; do not add a second. Check in the consoles of GoDaddy and Resend for the exact `include:` values; do not copy from this page. Resend often asks for its records on a subdomain such as `send`, which then needs no change to the root SPF. Check in the Resend console.
- DKIM: add the CNAME or TXT records Resend shows. Add DMARC (`_dmarc` TXT) with `p=none` first. Check in the Resend console.

0.2 Vercel.
- vercel.com, the project, Settings, Domains, Add. Add `skylingsapp.com` and `www.skylingsapp.com`. Vercel shows the DNS records to copy into GoDaddy. Wait for the green tick (certificate issued).
- Leave `lifeflowweb.com` as the production domain for now. Do not set a redirect yet. (The Domains page lets a domain redirect to another; check in the console. We use that only in stage 2.)
- Choose one canonical form: `skylingsapp.com` without `www`, and `www` redirects to it (check in the console).

0.3 Google Cloud (same project as Gmail and Calendar).
- console.cloud.google.com, APIs & Services (the new console calls it Google Auth Platform), Clients (or Credentials), open the web OAuth client.
- Authorized redirect URIs, add: `https://skylingsapp.com/api/auth/google/callback` and `https://skylingsapp.com/api/integrations/google/callback`. Keep the lifeflowweb.com ones. Save.
- Branding (consent screen): in stage 2, change home page, privacy and terms links to skylingsapp.com and add `skylingsapp.com` under authorized domains. The domain must be verified in Search Console by the same Google account (0.6). A change to branding can send the app back into Google's verification review (PLAN section 10 item 3 is not done yet, so do it all at once there). Check in the console what it asks.

0.4 Apple Developer (developer.apple.com, Account, Certificates, IDs & Profiles).
- Identifiers, filter Services IDs, open the one that is `APPLE_CLIENT_ID`, Sign in with Apple, Configure. Add `skylingsapp.com` under Domains and Subdomains and `https://skylingsapp.com/api/auth/apple/callback` under Return URLs. Keep the old ones. Apple may ask to verify a domain with a file; check in the console. Save, Continue, Save.
- Private relay email sources. People who hide their email get an `@privaterelay.appleid.com` address, and our mail only reaches it if the sending domain is registered. In the same area look for "More" or "Services", "Sign in with Apple for Email Communication", Configure (check in the console for the exact path). Add the sending domain (`skylingsapp.com`, plus the Resend subdomain if mail comes from one) or the exact From address. Keep the old sending domain too. Apple checks SPF and DKIM on it, so do this after 0.1 has propagated.
- App ID `com.skylingsapp.app` already has Associated Domains and Sign In with Apple (store notes, row 2). Nothing to add: the entitlement lists skylingsapp.com already.

0.5 Microsoft Entra (entra.microsoft.com, App registrations, the Skylings or LifeFlow app, Authentication). Add the Web redirect URI `https://skylingsapp.com/api/integrations/microsoft/callback`. Keep the old one. Save. (The "Authentication" tab name has changed in the past; check in the console.)

0.6 Search Console and Bing.
- search.google.com/search-console, Add property, choose **Domain** and enter `skylingsapp.com`. Google gives one TXT record. Add it in GoDaddy DNS beside the existing TXT records (a second TXT is fine for verification; only SPF must be single). Verify. Do the same for `lifeflowweb.com` (its DNS is wherever that domain is managed; check in the console of its registrar). A Domain property covers every subdomain, so `hq.` is covered too.
- Bing Webmaster Tools (bing.com/webmasters): sign in, Add a site. Add `https://skylingsapp.com`, verify by DNS CNAME or by importing from Search Console (check in the console). Do the same for the old domain. Bing also offers Site Move; use it in stage 2 if the console shows it.
- Do NOT press Change of Address yet. It is stage 2, after the redirects work.

0.7 Plaid (dashboard.plaid.com, Developers, API, Allowed redirect URIs). Add `https://skylingsapp.com/plaid-oauth`. Keep the old one. (Check in the console; the page has moved between "API" and "Team settings".)

0.8 Twilio. Nothing yet; stage 2 changes the webhook. Postmark (inbound): nothing, see 4.9.

Rollback: delete what was added. Nothing depended on it.

### Stage 1: code ready for two hosts (web and server only)

A normal builder mission, small, tested, with the QA review (auth and money-adjacent: it touches sign-in). The site still treats lifeflowweb.com as home because `APP_URL` is unchanged.

1.1 Search basics, driven by `APP_URL` so they follow the flip with no second change: `robots.txt` (allow search bots, point to the sitemap, no block on public pages; every private path stays behind sign-in), `sitemap.xml` (home, privacy, terms, support), a self-pointing canonical tag on each public page. These can ship on the old host first; they harden whatever host is canonical.
1.2 One helper for "the public host" that every hard-coded fallback uses (`youre-in.ts`, waitlist page, `layout.tsx`, `CEO_SITE`), reading `APP_URL`. No literal `lifeflowweb.com` left except in a list of "old hosts".
1.3 A list of OLD hosts (`LEGACY_HOSTS`, in `src/lib/ios-app.ts` beside `IOS_ASSOCIATED_HOSTS`, one source), and a redirect rule in `proxy.ts` that is OFF unless `LEGACY_REDIRECT=on`. Rules:
- Applies only to a GET or HEAD for a page, on a host in `LEGACY_HOSTS`.
- Permanent (308), one hop, same path and same query string, to the same path on the new host. Never everything to the home page.
- NEVER redirects: `/.well-known/*` (the universal-link file must answer 200 with JSON and no redirect on both hosts), `/app-return`, `/plaid-oauth*`, anything under `/api/` (callbacks, webhooks, crons, the widget and Health routes: providers and phones do not follow redirects the way a browser does), `/sw.js`, `/manifest.webmanifest`, `/_next/*`.
- Page-by-page map (about five pages today): `/` to `/`, `/privacy`, `/terms`, `/support`, `/waitlist`, `/login`, `/signup`, `/reset` and the other app pages the same way (path kept). The app pages redirect too, so an old bookmark works.
- A sign-in or sign-up page reached by an old link lands on the new host with a plain line: "Skylings has a new home. Sign in again." (words are the stage 4 job; stage 2 may say "LifeFlow has moved to skylingsapp.com").
1.4 Passkeys, see 4.1. The code change: let `relyingParty()` keep the rpID `lifeflowweb.com` while the origin is skylingsapp.com ONLY if the owner picks option A (related origins). Otherwise the rpID simply becomes `skylingsapp.com` at the flip and no code change is needed.
1.5 Serve `/.well-known/webauthn` (the related-origins file) on lifeflowweb.com only if option A. Check in the code and in a browser that it answers.
1.6 `desktop/` (the Mac app) config reads its address from one place and accepts both hosts for now (separate small change; the Mac app is not in TestFlight).
1.7 A stale default: `VAPID_SUBJECT` and `LEGAL_CONTACT_EMAIL` set in Vercel to a `skylingsapp.com` address so the fallback `notifications@lifeflow.app` is never used. (Env change, not code.) Do not change the VAPID keys: that would stop every web notification.
1.8 Tests (see section 7).

Rollback: the rule is off by default; revert the commit.

### Stage 2: the flip (web and server; before build 2; at a quiet hour)

Do this on a day the COO has the owner and a builder on call, with nobody mid sign-in. Steps in this order:

2.1 Vercel, Settings, Domains: make `skylingsapp.com` the production domain. Keep `lifeflowweb.com` attached so it still answers (and so the redirect rule and the link file keep running there).
2.2 Vercel env (production): `APP_URL=https://skylingsapp.com`; `PLAID_REDIRECT_URI=https://skylingsapp.com/plaid-oauth`; `EMAIL_FROM` to a `skylingsapp.com` sender (name still LifeFlow until stage 4); `WEBAUTHN_RP_ID` per the passkey option; `HQ_HOST` per decision 6; `LEGACY_REDIRECT=on`. Keep `INBOX_DOMAIN` as is (4.9). Never a trailing slash on `APP_URL` (checklist). Redeploy.
2.3 Check by hand, in this order: `curl -i https://skylingsapp.com/.well-known/apple-app-site-association` and the same on lifeflowweb.com (both 200, `application/json`, no redirect); sign in with email, Google, Apple, passkey, and connect the bank (sandbox) and Google on the new host; `curl -I https://lifeflowweb.com/privacy` is a 308 to the new `/privacy`; a password reset email's link opens.
2.4 Twilio: the number's "A message comes in" webhook becomes `https://skylingsapp.com/api/sms/inbound`. Postmark inbound webhook URL (the one with the secret) becomes the new host. The old paths still answer on the old host (not redirected) until these are changed, so this is safe in either order. Stripe: nothing now.
2.5 Search: Search Console, the OLD property, Settings, **Change of address**, pick the new property. Submit the new sitemap on the new property. Bing: Site Move if it shows, and submit the sitemap. (Google may refuse Change of Address while the redirects are not in place or the new site is unverified; fix the cause, do not retry.) Ask Search Console to inspect the home page.
2.6 Google Cloud and Apple: consent-screen links to the new host (see 0.3).
2.7 Test build 1 on the owner's phone before anything else is announced (see 3.8).
2.8 Change nothing else this week: no copy, no design, no URL changes.

Rollback (any time in the first weeks): set `LEGACY_REDIRECT=off`, put `APP_URL` back, make lifeflowweb.com production again in Vercel, redeploy. Because both providers' consoles still list both hosts (stage 0 was additive) every sign-in works again at once. Passkeys made on the new rpID in the meantime stop working on the old (people re-add). Search Console's Change of Address can be cancelled in its settings (check in the console); a 301 that Google already saw is slow to un-learn, which is why we do this before any history exists.

### Stage 3: build 2 (needs a new app build)

3.1 `CAP_SERVER_URL=https://skylingsapp.com` in `npx cap sync ios` (and the example commands in `docs/ios-build.md`, and `.github/workflows/ios.yml`). `capacitor.config.ts`'s default changes to the new host. The config's `allowNavigation` already lists both hosts. No other native change is required: the entitlement already has `applinks:` and `webcredentials:` for both, `NativeHealthPlugin` already accepts both hosts, the bundle ID and App Group stay.
3.2 Keep `appendUserAgent: "LifeFlowApp"` and `scheme: "LifeFlow"` as they are. They are internal: the Plan page hides web checkout by that user agent, and builds in testers' hands send it. A rename here would reopen a paywall hole in old builds. If it is ever changed, the server must accept both names for as long as an old build can exist.
3.3 Raise the build number; Archive; upload (the usual steps in `docs/ios-build.md`).
3.4 App Store Connect text: Support URL, Marketing URL, Privacy URL all to skylingsapp.com, in the same visit (the store notes already say so). Review notes: nothing else.
3.5 Device checklist from `docs/ios-build.md`, items 2 (sign-in, Google, Apple, passkey), 3 (notifications), 4 (Health) again on build 2, because each is domain-bound.
3.6 What testers see: build 1 testers who stay on build 1 keep working through the redirect (if 3.8 holds). Everyone signs in again once, because the shell's cookies are per origin.
3.7 The Health key, the widget and push registration are separate: the app stores its address (limited to the two hosts) and refreshes it on open; push tokens are APNs tokens, not tied to the host, and re-register on launch. After the flip the app's stored address should update by itself on first open. Test it.
3.8 Not confirmed: whether build 1's web view keeps its native bridge (push, Health, widget, the Google sheet) after the first page redirects from lifeflowweb.com to skylingsapp.com. Both hosts are in `allowNavigation`, so the navigation is allowed, but Capacitor attaches its bridge at load and I could not check it without a device. Test on the owner's phone in 2.7. If it fails, build 1 testers move to build 2 and nothing else changes.

Rollback: do not release build 2 to more testers; the server side is unchanged by it. Build 1 keeps working while the old host still answers.

### Stage 4: the words (one planned job, at least a week after stage 2)

See section 6. Web copy, emails, push text, legal pages, the manifest and service worker, the store listing and marketing in one pass, one reviewed branch.
Rollback: revert the commit (web). Store text is edited in App Store Connect.

### Later

- "Skylings by LifeFlow": a small public company page (who makes it, the LLC when it exists, contact) on skylingsapp.com. It needs the owner's picture yes (the simple concept rule). The front page already holds About; this is a footer line and a page, not a new site.
- After at least a year (and only if Search Console shows the old pages gone from results and the old host gets almost no traffic): consider dropping lifeflowweb.com from `IOS_ASSOCIATED_HOSTS`. That needs an app build, and old installs would lose universal links and passkeys on that host. The default is to keep it. Domain renewal for lifeflowweb.com must stay on a calendar reminder: if it lapses, someone else can answer our old links.

## 4. What breaks for existing accounts, and how to soften it

Honest list. Today the app is on TestFlight and the owner's test accounts, so the real number of affected people is small. That is the strongest reason to move now.

4.1 Passkeys. A passkey is bound to its rpID, which today is `lifeflowweb.com`. On skylingsapp.com a browser will not offer it.
- Option A, related origins (WebAuthn's "related origin requests"): keep rpID `lifeflowweb.com`, serve `https://lifeflowweb.com/.well-known/webauthn` listing `https://skylingsapp.com`, and accept that origin on the server. Old passkeys keep working on the new site in browsers that support it. Support in Safari and Chrome versions and a limit on how many labels may be listed: not verified here; check before choosing. It also ties passkeys to the old domain for good, so lifeflowweb.com could never lapse.
- Option B (recommended): rpID becomes `skylingsapp.com` at the flip. Old passkeys stop working on the new host. Softening: passkeys are an extra way in, and Google, Apple or the password still work. The login page, when a person has a passkey that fails, says: "Your passkey was made on the old address. Sign in another way, then add it again in Settings, Security." Keep the old passkey rows (do not delete; they work if the old host ever comes back) and show them in Settings as "Old address" so the person can remove them. Nobody is locked out unless a passkey was their ONLY sign-in: query for those accounts before the flip (accounts with a passkey and no password and no Google or Apple link) and mail them first.
- The iPhone app: `webcredentials:` already lists both hosts. A passkey made in the app on build 2 binds to skylingsapp.com.
- HQ's own passkey (the owner's admin sign-in) is bound to `hq.lifeflowweb.com` or the main rpID (check `HQ_HOST` and `relyingParty`); the owner re-adds it. Admins sign in with two-step too, so he is not locked out.

4.2 Sessions and remembered phones. Cookies have no domain attribute, so they are host-only. Everyone signs in again once: the session cookie, `lf_device` (remember this phone for 30 days), `lf_chat`, `lf_text` (text size) and the theme cookie do not carry over. Softening: do it before real users; the sign-in page after an old link says why; text size and theme are two taps to set again. Do NOT build a cookie hand-off between hosts: it is a new way to start a session and needs a full security review for little gain. Second step: "remember this phone" is gone, so two-step users type a code once more. Data is not lost: it is all on the server.

4.3 Google and Apple sign-in. Redirect URIs fail with "redirect_uri_mismatch" if stage 0 is skipped; with stage 0 both hosts work, so there is no gap. Accounts stay linked, because we link on the provider's stable id, not the host. Apple private relay: mail to a hidden address is dropped by Apple unless the sending domain is registered (0.4). Do 0.4 before the From domain changes and send a test to a hidden address. Apple sign-in on the web returns the person's first name only once per Apple account, so never ask it to "re-link" to get the name again.

4.4 Web push and the service worker. A browser's push subscription and its service worker belong to one origin. On the new host nobody is subscribed, so web notifications stop until each person turns them on again on the new host (the calm ask runs again where notifications are off). The old subscriptions still receive pushes for a while (the endpoint belongs to the push service), and the old worker's `notificationclick` opens its own origin, which redirects: so old notifications still land. Softening: keep sending to old subscriptions until the push service says they are gone (existing cleanup does that); do not unsubscribe them ourselves; keep the VAPID keys. The iPhone app's push is APNs, not tied to the host; it keeps working. Old worker caching: its navigation handler is network first, so a redirect should pass through; verify in 2.3 with a browser that had the old site installed. Bump `VERSION` in `sw.js` in stage 4 (the icons and name change).

4.5 The installed Home Screen web app (the old PWA). An installed web app is tied to its origin; the manifest `id` is `/`, so on the new host it is a different app. The old icon keeps opening lifeflowweb.com, which redirects to the new host and may show inside a browser-like frame instead of full screen (not verified; check on an iPhone). Softening: the one-line note after the redirect, "Add Skylings to your Home Screen again", shown only where the page runs in standalone mode on a legacy host; and the iPhone app is the better home anyway. The old icon and name stay until the person deletes it.

4.6 Email links already sent. Reset, confirm and "your sky is ready" links point to lifeflowweb.com. The path and query survive a 308, and tokens are keyed to the account, not the host, so they work. Make sure the rule keeps the query string (it is tested). Cookies set before the redirect (a login challenge, an OAuth state) do not follow: someone in the middle of a sign-in at the moment of the flip must restart. 10-minute codes in flight expire normally. Emails stay in people's inboxes for years, so the redirect is the reason lifeflowweb.com has to stay for good, not just one year.

4.7 Bank and Gmail connections. They are tied to our account, not our host. Plaid's access tokens and Google's refresh tokens keep working. Only a re-connect (Plaid's update mode, Google's re-consent) needs the new redirect URIs, which stage 0 added.

4.8 Apple Health keys and Shortcuts. The ingest address a person typed into an Apple Shortcut is `https://lifeflowweb.com/api/apple-health/ingest`. The API path is NOT redirected, so it keeps working. The app's own Health sync reads its stored address and refreshes it.

4.9 Forwarded email. Each person's `u-...@<INBOX_DOMAIN>` address is already given out. Keep `INBOX_DOMAIN` and the MX where it is. Do not move it in this job; moving it is a second job with both domains accepted for a year. The Postmark webhook URL changes (2.4).

4.10 Other things per origin that quietly reset on the new host: the offline queue and kept pages (browser storage), the one-time hints, the sound setting (`lf-sound`), the browser's saved sign-in. None holds data the server lacks.

## 5. Redirects and the link file, in one place

- lifeflowweb.com stays live for at least a year and ideally for as long as we own it. Pages: 308 (or 301) one hop, same path and query, to the new host. API paths, callbacks, webhooks, crons and the well-known files answer in place.
- `/.well-known/apple-app-site-association` answers 200 JSON on BOTH hosts, never a redirect (Apple refuses redirects). Today the `skylingsapp.com` host still redirects (store notes, row 5); stage 0.2 fixes that when the domain points at Vercel, and stage 2.3 checks both hosts.
- `www.` redirects to the bare domain on both. One canonical address per page.
- Remove any `noindex` or robots block left over (the search skill's rule). Do not let the new host serve the old host's sitemap.
- Keep `hq.lifeflowweb.com` until decision 6 is made.

## 6. The words (stage 4)

One planned job, one branch, one QA read. Do not rename piecemeal (CLAUDE.md). First a list of every user-facing "LifeFlow" (the 379 above includes comments), then grouped as follows. The rules: the product is "Skylings" and the person's own skyling has its own name; the company is "LifeFlow" and appears only as "Skylings by LifeFlow", on legal pages, the footer, the About line and the store's seller field. The banned product words in CLAUDE.md still apply to all new copy.

| Group | What changes | Notes |
| --- | --- | --- |
| App UI | Screen text in the signed-in app, sign-in and sign-up, setup on Today, the Mac app's screens, the skyling's own prompt text and tool labels that a person sees, the page title and `<title>` text, the opening screen, the share picture | About 47 + 29 + 23 + 16 + 15 lines in code. Prompts: bump `PROMPT_VERSION` when instruction text changes. `lib/jarvis-voice.ts` wording rules still apply. |
| Manifest and service worker | `manifest.ts` name and short name, icon file names `lifeflow-mark-*` (copy, do not delete: the old worker and old installs fetch them), `sw.js` header, the push default title "LifeFlow", bump `VERSION` | Bump `VERSION` in `sw.js` when a file under `/brand/` or `/icons/` changes (CLAUDE.md). |
| Email | `EMAIL_FROM` display name, subjects and bodies (reset, confirm code, sign-in code, "Your sky is ready", notices, the error-report alert), footers, the Apple relay sender | A From name change can hurt delivery for a few days; send test mail to Gmail, iCloud and Outlook. |
| Push | Notification titles and bodies, quiet-hours text, the default title when none is sent | Wording rules from the notification research apply. |
| Legal and trust pages | Terms (25 lines), privacy (18), integrity, support, the legal brand component. Operator shown as "LifeFlow", product "Skylings". A new "last updated" date. | Legal read: the LLC is "to come". Do not name an entity that does not exist. Counsel reads it before it ships (PLAN section 9 already lists legal reads). Google's consent screen and Apple's privacy answers must match. |
| Landing and marketing | The front page, titles and descriptions per the search skill ("Skylings: a day planner for students with classes, shifts and money"), Instagram handle `@lifeflowweb` (renaming it is the owner's call; Instagram may keep the old handle), Metricool, the ad reel, the marketing playbook, the research skills | The marketer chat applies it after the site is live. |
| Store listing | App Store Connect name, subtitle, description, keywords, promo text, support, marketing and privacy URLs, seller name | Already "Skylings" in the draft. URLs change in 3.4. |
| Sign-in providers | Google consent-screen name and logo; Apple Services ID display name; Microsoft app name | Part of the same visit as stage 0 or stage 2 consoles. A Google name change may trigger re-verification. |
| Mac app (`desktop/`) | Product name, update feed address, bundle name | Separate listing later; no urgency. |

What stays internal (never renamed in this job): the repo name `LIfeFlow`, the folder and package names, `src/server/jarvis/`, `jarvis_runs`, `assistantName`, chat roles, the `lf_*` cookie and storage key names, `lf-` CSS classes, the `LifeFlowApp` user agent and `LifeFlow` URL scheme (3.2), database names and tables, env var names, the HQ ("LifeFlow HQ" is the company's own tool, so it keeps the company name), the ADR and doc titles, the Xcode target and file names. Renaming a cookie or storage key would sign everyone out again for nothing.

## 7. Tests to add (with the stage that needs them)

Stage 1 (unit and integration, then e2e):
- Redirect rule: a legacy host and a page path gives a 308 with the same path and the same query string; a page with `?token=...` keeps it; a non-legacy host is untouched; `LEGACY_REDIRECT` off does nothing.
- Never redirected: a table test over `/.well-known/apple-app-site-association`, `/app-return`, `/plaid-oauth`, `/api/auth/google/callback`, `/api/sms/inbound`, `/api/inbox/email`, `/api/apple-health/ingest`, `/api/cron/sync`, `/sw.js`. Each answers on a legacy host with no redirect. A POST is never redirected.
- The link file answers 200 with `application/json` and no `location` header for both hosts (extends `tests/unit/ios-shell.test.ts`).
- `relyingParty()` for each option: rpID and origins for `APP_URL` new with and without `WEBAUTHN_RP_ID`; the old origin is never accepted unless option A.
- No literal host: a source-scan test (like the existing look tests) that fails when `lifeflowweb.com` appears in `src` outside the one `LEGACY_HOSTS` list and the HQ list. Redirect URIs for Google, Apple, Microsoft and Plaid each come out as `${APP_URL}/...` (extend the existing integration tests).
- Entitlements and Info.plist keep both hosts (the existing configure test).
- robots.txt allows the named search bots and points to the sitemap; the sitemap lists only the public pages and uses the canonical host; each public page has one self-pointing canonical.
- Cookie guard: a test that no cookie set in `src` has a `domain` attribute (so host-only stays a known fact).
Stage 2 (a checklist script in `scripts/`, run by hand, never against real accounts): the curl checks in 2.3 as one command that prints pass or fail.
Stage 3: `tests/unit/ios-shell.test.ts` asserts the default server URL is the new host and both hosts are still allowed in navigation and in the entitlement. The device checklist on the phone.
Stage 4: `tests/e2e/landing.spec.ts` and `assistant-name.spec.ts` (they fail on the banned words) updated; a scan test that user-facing strings in the groups of section 6 hold no "LifeFlow" except the allowed "by LifeFlow" form; `sw.js` `VERSION` bumped (test exists for brand files); email subjects and push bodies snapshot-checked for the new name and no banned words.

## 8. Rollback, stage by stage (summary)

| Stage | Undo |
| --- | --- |
| 0 | Delete the added records and URIs. Nothing depended on them. |
| 1 | Revert the commit. The redirect is off by default. |
| 2 | `LEGACY_REDIRECT=off`, `APP_URL` back, old domain production again, redeploy. Sign-in works at once because both hosts are in every console. Webhooks (Twilio, Postmark) back to the old URL. Cancel Change of Address if needed. People signed in on the new host sign in again once. |
| 3 | Do not release build 2 further; build 1 still works. A fixed build goes up as build 3. |
| 4 | Revert the commit; text in App Store Connect is edited back. |

## 9. Risks to watch

- The three-way timing: App Review should see the final domain. Flip before submitting.
- Resend's From domain and Apple's relay list must both be ready before the From address changes, or hidden-email users stop getting mail.
- Google's verification review (not yet done) is where branding changes cost the most; fold the domain into that submission.
- Letting `lifeflowweb.com` lapse would hand old email links, old bookmarks and the old universal link to a stranger.
- Not confirmed (see the report): browser support for related origins, the exact consoles' button names, build 1's bridge after a cross-host redirect, how an old Home Screen web app opens after a redirect, whether Bing's Site Move is offered.

## 10. Decisions for the owner (yes or no)

1. Move the domain now, before build 2 and App Review, in the four stages above? (Recommended yes.)
2. Passkeys: option B (new rpID, people add the passkey again)? Or option A (related origins, tied to the old domain for good)? (Recommended B.)
3. Words one week or more AFTER the domain flip (safe order, recommended), or in the same week (faster, a little more search wobble, which at zero history costs little)?
4. Keep `lifeflowweb.com` for at least one year, renewed, with page redirects and the link file answering? (Recommended yes, renew it for several years.)
5. No cookie hand-off between hosts; everyone signs in again once? (Recommended yes.)
6. `hq.lifeflowweb.com`: keep as the HQ address for now (HQ is the company's tool), and decide a `hq.skylingsapp.com` later? (Recommended yes, keep.)
7. Keep the old Instagram handle `@lifeflowweb` for now and decide a rename later? (Recommended yes.)
8. The "Skylings by LifeFlow" company page and the footer line: build it later, on a picture the owner approves, when the LLC exists? (Recommended yes.)
9. Keep `INBOX_DOMAIN` (the forward-a-bill address) as it is during this job? (Recommended yes.)
10. May the builder start stage 1 as a normal mission, with the QA review before it merges? (Needed to begin.)
