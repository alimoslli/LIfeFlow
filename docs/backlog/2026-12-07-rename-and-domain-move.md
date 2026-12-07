# The rename and the domain move: lifeflowweb.com to skylingsapp.com (website) and app.skylingsapp.com (app)

Spec, 2026-12-07, revised the same day for the owner's front-door decision (`docs/design/2026-12-07-front-door/INDEX.md`: the website at skylingsapp.com, marketing only; the app at app.skylingsapp.com). Docs only. Nothing here changes the product until the owner says yes (see sections 10 and 11).

Sources read: CLAUDE.md (first ground rule), `docs/research/2026-12-07-getting-found.md` and its `search-pages` skill draft, the front-door INDEX, `docs/ios-build.md`, `docs/native-app-plan.md`, `docs/store/app-store.md`, `docs/go-live-checklist.md`, `capacitor.config.ts`, `src/lib/hq-host.ts`, `src/proxy.ts`, and the code listed in section 2.

## 0. What "done" means

- The marketing, legal and support pages live at `skylingsapp.com`. The app lives at `app.skylingsapp.com`. The company's internal tools (HQ and Admin) live at their own address and are gone from the customer app's address.
- The sign-in providers, the email and the iPhone app all use those addresses.
- `lifeflowweb.com` keeps forwarding for ONE year, the length of its registration (owner, 2026-12-07): pages redirect (marketing to the website, app pages to the app), the universal-link file keeps answering, nothing a person already holds breaks without a way back.
- The words say "Skylings" (and "Skylings by LifeFlow" where the company is named) in one planned pass, not piecemeal.
- Out of scope: the LLC, new pages beyond the approved front door, a changed bundle ID (`com.skylingsapp.app` is permanent), renaming the repo or code names.

## 1. Short answer

Where each thing lives from the flip onward (this is decided once, here):

| Address | What answers there |
| --- | --- |
| `skylingsapp.com` (the website, `SITE_URL`) | The front page, About, privacy, terms, integrity, support, `robots.txt` and `sitemap.xml`, the link file `/.well-known/apple-app-site-association`. Marketing only. No sign-in, no app pages, no service worker, no session cookie. The front door's "Get the app" and "Use it in your browser" lead to the app host. |
| `app.skylingsapp.com` (the app, `APP_URL`) | Every signed-in page, sign-in, sign-up, the waitlist, reset links, every `/api/*` route (OAuth callbacks, webhooks, crons, Health, widget, push), `/app-return`, `/plaid-oauth`, the link file, the service worker and manifest. The privacy, terms, integrity and support pages also answer here (Settings, the sign-in screen and App Review link to them), with their canonical tag pointing at the website. Not indexed. The iPhone shell's `CAP_SERVER_URL`. |
| `hq.skylingsapp.com` (`HQ_HOST`) | `/hq`, `/admin` and the agents' `/api/hq/*`. Owner only. Off the app host. See 3.4 and decision 5. |
| `lifeflowweb.com` (legacy) | Page redirects only, plus the link file and API paths answering in place. See section 5. |
| `www.skylingsapp.com` | Redirects to `skylingsapp.com`. |

Five stages and one later clean-up. Only stage 3 needs a new app build, and with this split it needs MORE than a server address (see stage 3 and 3.8). The best moment is now, before TestFlight build 2 and before App Review, because the reviewed build is what ships (`docs/store/app-store.md`, line 167) and nobody real has an account yet.

| Stage | What | Needs a new app build? | Can land before TestFlight build 2? |
| --- | --- | --- | --- |
| 0 | Owner's console work, additive only (DNS and Vercel for four names, callbacks on the app host in Google, Apple, Microsoft and Plaid, Resend, Search Console, Bing). Nothing breaks. | No | Yes |
| 1 | Code ready: the host split (website, app, HQ, legacy) behind a switch that is off, like `HQ_HOST`; robots, sitemap, canonical; tests. | No | Yes |
| 2 | The flip: `APP_URL` to the app host, `SITE_HOST` on, `HQ_HOST` on, redirects on, webhooks repointed, Change of Address. | No (but build 1 is partly broken afterwards, see 3.8) | Yes, on the day build 2 reaches testers |
| 3 | Build 2: `CAP_SERVER_URL` is the app host, the new host in associated domains and in the Health plugin's allowed list. | Yes | This is build 2 |
| 4 | The words, in one pass (app, emails, push, legal, store, marketing, the front door's bridge). Decided 2026-12-07: the words go now, as their own pass, before and independent of the flip; addresses stay lifeflowweb.com until the flip. | No for the web; store text is App Store Connect | Yes, independent of stage 2 |
| Later | "Skylings by LifeFlow" company page; drop lifeflowweb.com only after a year, with a build. | Dropping the old host from the entitlement needs a build | No |

Why this order: Google says do not change the domain, the URLs and the design in the same week. The owner then decided (2026-12-07) that the words go now, as their own pass (branch `claude/rename-words`), before and independent of the flip; the addresses stay lifeflowweb.com until the flip. The front door's header button and bottom bar are part of stage 4 (they need the new name and the store link). With no search history, doing both together would cost little (decision 3), but the safe order costs only a week.

Why the root name is NOT used for the app (argued once, since the owner chose the split): a separate app host lets the website be cached, indexed and changed freely while the app stays private, `noindex` and cookie-clean; marketing pages never carry a session; and a later app move (a new region, a new brand) changes one host. The cost is one more name in DNS, in every provider's console and in the iPhone entitlement. That is small, and it is the owner's approved picture, so the spec follows it.

## 2. What is bound to the domain today (read in the code)

| Thing | Where | How it is bound |
| --- | --- | --- |
| Public address | `APP_URL` env. Read by `server/auth/passkeys.ts`, `google-signin.ts`, `apple.ts`, `integrations/google.ts`, `microsoft.ts`, `plaid.ts`, `billing.ts`, `services/youre-in.ts`, `app/layout.tsx` (metadataBase), the waitlist page | One value does two jobs today: the app's address (callbacks, passkey origin) AND the site's address (metadata, links). The split gives them two names: `APP_URL` stays the app, a new `SITE_URL` is the website. |
| Fallbacks hard-coded to lifeflowweb.com | `youre-in.ts:46`, `(onboarding)/waitlist/page.tsx:59`, `app/layout.tsx:20`, `components/hq/office-scene.tsx:28` (`CEO_SITE`), `capacitor.config.ts`, `.github/workflows/ios.yml:23`, `desktop/src/config.cjs` and `updater.cjs` (the Mac app) | Changed in stage 1 (one helper) and stage 3. |
| Passkeys | `relyingParty()` in `passkeys.ts`: `rpID` is `WEBAUTHN_RP_ID` or the hostname of `APP_URL`; origins are the `APP_URL` origin plus the HQ origin when `HQ_HOST` is set; `rpName` is "LifeFlow" | A passkey is bound to its rpID, today `lifeflowweb.com`. |
| Universal links and the passkey link to the app | `src/app/.well-known/apple-app-site-association/route.ts`, `server/auth/aasa.ts`, `ios/App/App/App.entitlements` | The entitlement lists `applinks:` and `webcredentials:` for `skylingsapp.com` and `lifeflowweb.com`. It does NOT list `app.skylingsapp.com`. An `applinks:` entry is an exact host, so the app host needs its own entry (stage 3). Needs `APPLE_TEAM_ID`. Public in `proxy.ts`. |
| iPhone shell | `capacitor.config.ts` (`CAP_SERVER_URL`, default lifeflowweb.com; `allowNavigation` from `IOS_ASSOCIATED_HOSTS`), `NativeHealthPlugin.swift:26` (the two hosts the stored address may be), `appendUserAgent: "LifeFlowApp"`, `ios.scheme: "LifeFlow"` | The server address is baked into a build at `cap sync`. The Google sheet returns to `https://<APP_URL host>/app-return`. |
| Sign in with Google | Same OAuth client as Gmail. `/api/auth/google/callback`, `/api/integrations/google/callback` | Console list, plus consent-screen links and domain. |
| Sign in with Apple | `APPLE_CLIENT_ID` (a Services ID), return URL `/api/auth/apple/callback` | The Services ID lists domains and return URLs. |
| Microsoft | `/api/integrations/microsoft/callback` | Entra redirect URI list. |
| Plaid | `PLAID_REDIRECT_URI` = `https://<host>/plaid-oauth` | Plaid dashboard allowed list, plus the universal link. |
| Stripe | `billing.ts` uses `APP_URL`; the web paywall is off (owner, 2026-11-21) | Not needed now. |
| Twilio and Postmark inbound | Webhooks at `/api/sms/inbound` and `/api/inbox/email` | Set in each console. A redirect does not fix a webhook. |
| Email out | Resend: `EMAIL_FROM`, `RESEND_API_KEY`. Support is already `support@skylingsapp.com` (GoDaddy mailbox). | SPF and DKIM are on the sending domain (the root name, not the app host). `services/push.ts:18` falls back to `notifications@lifeflow.app`, a stale default. |
| Email in | `INBOX_DOMAIN` (Postmark MX on a subdomain), each person's `u-<token>@<INBOX_DOMAIN>` | Already given out. Keep. |
| Cookies | No `domain` attribute anywhere in `src`. `secure` in production, httpOnly. Session cookie `bf_session`, plus `lf_chat`, `lf_device`, `lf_text`, theme. | Host-only. On the app host they stay host-only (never `Domain=skylingsapp.com`, which would hand them to the website and HQ). |
| Service worker and manifest | `public/sw.js` (`lf-v6`, scope `/`), `src/app/manifest.ts` (`id: "/"`), registered by `components/pwa/pwa-client.tsx`, which is mounted by `app-shell.tsx` (so the front page is outside it; check in stage 1). | Per origin. |
| Search | No robots.txt, sitemap, canonical or structured data exist. Metadata says LifeFlow. | Added in stage 1. |
| HQ and Admin | `/hq` and `/admin` answer on the main host today. `HQ_HOST` and `hostRule()` (`src/lib/hq-host.ts`, used in `src/proxy.ts`) are built but were NEVER switched on: no `hq.` name exists in DNS, in Vercel or in Search Console, and the cloud chats' `HQ_URL` points at lifeflowweb.com. When `HQ_HOST` is set, the main host redirects `/hq` there; `/admin` and `/api/hq/*` stay on the main host; on the HQ host any other path is a 404. | See 3.4. |

Count of the word "LifeFlow" in `src` (`.ts` and `.tsx`): about 379 lines. By area, biggest first: legal pages 98 (terms 25, privacy 18, integrity 4, plus the rest of the folder), signed-in app screens 47, server services 33 (emails, notices, proactive wording), the Today clock and sky 29, the Mac app screens 23, the skyling's own server code 20 (prompts, tool text), sign-in screens 16 (+ auth server 14), chat components 15, integrations 12, the landing page 10, API routes 10, HQ and admin about 20, layout and manifest 12. Many are code comments or internal names. A user-facing count needs its own pass (stage 4 starts with it).

## 3. The stages, in order

### Stage 0: owner's console work (additive, nothing breaks, before anything else)

Every step ADDS the new address next to the old one. Nothing is removed or replaced. If a console cannot hold both, stop and tell the COO.

0.1 GoDaddy DNS (skylingsapp.com).
- Sign in at godaddy.com, My Products, find skylingsapp.com, DNS (check in the console for the exact button name).
- Do not touch the MX records or the mail TXT records. They belong to the GoDaddy mailbox (`support@skylingsapp.com`). Screenshot them first so any slip can be put back.
- Add the records Vercel shows in 0.2 for FOUR names: the root `skylingsapp.com`, `www`, `app` and `hq`. Normally an A record for the root and CNAMEs for the others; copy the exact values from Vercel. Do not delete anything GoDaddy created for mail.
- ONE SPF record. A domain may have one TXT record starting `v=spf1`, never two. Edit the existing one so it lists every sender: GoDaddy's mail, Resend, and any other. Check the `include:` values in GoDaddy's and Resend's consoles; do not copy them from this page. Resend often asks for its records on a subdomain such as `send`, which then needs no change to the root SPF. Check in the Resend console.
- DKIM: add the records Resend shows. Add `_dmarc` TXT with `p=none` first. Check in the Resend console.
- The sending domain is the root name. The app host (`app.`) never sends mail.

0.2 Vercel.
- vercel.com, the project, Settings, Domains, Add. Add `skylingsapp.com`, `www.skylingsapp.com`, `app.skylingsapp.com` and `hq.skylingsapp.com`. Vercel shows the DNS records for step 0.1. Wait for each green tick (certificate issued).
- All four attach to the SAME project: it is one deployment, and the host rules in stage 1 decide what each name shows.
- Leave `lifeflowweb.com` as production for now. No Vercel redirect yet. (The Domains page can redirect one domain to another; check in the console. We do not use it: the redirects are ours, page by page, in stage 1.)
- Each new name will show the OLD site until stage 2 sets the switches. That is expected. Do not publish the new names yet.

0.3 Google Cloud (same project as Gmail and Calendar).
- console.cloud.google.com, APIs & Services (the new console calls it Google Auth Platform), Clients (or Credentials), open the web OAuth client.
- Authorized redirect URIs, ADD: `https://app.skylingsapp.com/api/auth/google/callback` and `https://app.skylingsapp.com/api/integrations/google/callback`. Keep the lifeflowweb.com ones. Save.
- Branding (consent screen), in stage 2: app home page `https://skylingsapp.com`, privacy `https://skylingsapp.com/privacy`, terms `https://skylingsapp.com/terms`, authorized domain `skylingsapp.com` (it covers `app.`). The domain must be verified in Search Console by the same Google account (0.6). A branding change may send the app back into Google's verification review (PLAN section 10 item 3 is not done yet, so submit it all once). Check in the console what it asks.

0.4 Apple Developer (developer.apple.com, Account, Certificates, IDs & Profiles).
- Identifiers, filter Services IDs, open the one that is `APPLE_CLIENT_ID`, Sign in with Apple, Configure. Add `app.skylingsapp.com` under Domains and Subdomains and `https://app.skylingsapp.com/api/auth/apple/callback` under Return URLs. Keep the old ones. Apple may ask to verify the domain with a file; check in the console. Save, Continue, Save.
- Private relay email sources. People who hide their email get an `@privaterelay.appleid.com` address, and our mail only reaches it if the sending domain is registered. Look for "More" or "Services", "Sign in with Apple for Email Communication", Configure (check in the console for the exact path). Add the sending domain `skylingsapp.com` (and the Resend subdomain if mail comes from one) or the exact From address. Keep the old sending domain too. Apple checks SPF and DKIM on it, so do this after 0.1 has propagated.
- App ID `com.skylingsapp.app` already has Associated Domains and Sign In with Apple (store notes, row 2). The new host goes into the app's entitlement file in stage 3; the App ID needs no new tick.

0.5 Microsoft Entra (entra.microsoft.com, App registrations, the app, Authentication). Add the Web redirect URI `https://app.skylingsapp.com/api/integrations/microsoft/callback`. Keep the old one. Save. (The tab name has changed in the past; check in the console.)

0.6 Search Console and Bing.
- search.google.com/search-console, Add property, choose **Domain** and enter `skylingsapp.com`. Google gives one TXT record. Add it in GoDaddy beside the existing TXT records (a second TXT is fine for verification; only SPF must be single). Verify. A Domain property covers `app.` and `hq.` too, so there is nothing to add per host. Do the same for `lifeflowweb.com` (its DNS is wherever that domain is managed; check at its registrar).
- Bing Webmaster Tools (bing.com/webmasters): Add a site. Add `https://skylingsapp.com` (the website), verify by DNS or by importing from Search Console (check in the console). Do the same for the old domain. The app host is NOT added to either tool.
- Do NOT press Change of Address yet. It is stage 2.

0.7 Plaid (dashboard.plaid.com, Developers, API, Allowed redirect URIs). Add `https://app.skylingsapp.com/plaid-oauth`. Keep the old one. (The page has moved between "API" and "Team settings"; check in the console.)

0.8 Twilio and Postmark. Nothing yet; stage 2 changes both webhooks to the app host.

Rollback: delete what was added. Nothing depended on it.

### Stage 1: code ready for the split (web and server only)

A normal builder mission, with the QA review before it merges (it touches sign-in and what the proxy shows). The site still treats lifeflowweb.com as home because every switch is off.

1.1 The host rules, one pure file `src/lib/site-host.ts` on the same pattern as `src/lib/hq-host.ts` (a decision function, no I/O, shared by `src/proxy.ts` and the pages, run before the signed-out rule). Switch: `SITE_HOST` (the website's host, e.g. `skylingsapp.com`). Unset, nothing here runs and the app behaves exactly as today, like `HQ_HOST`. The app host is the host of `APP_URL`; the HQ host is `HQ_HOST`; the legacy hosts are one list in `src/lib/ios-app.ts` next to `IOS_ASSOCIATED_HOSTS`. The decisions per host:
- **Website host (`SITE_HOST`, `www.` redirects to it):** passes `/`, `/about`, `/landing`, `/privacy`, `/terms`, `/integrity`, `/support`, `/robots.txt`, `/sitemap.xml`, `/.well-known/apple-app-site-association`, `/_next/*`, `/brand/*`, `/icons/*`, `/api/errors` (the browser error reporter). Every other path is a 308 to the same path and query on the app host (so a stale `/login` or `/signup?invite=...` link on the website still works). No session cookie is read or set there.
- **App host:** the app as today, plus: the marketing pages `/`-when-signed-out (becomes sign-in, as the App Store app already does via `websiteInApp`), `/about` and `/landing` redirect to the website; privacy, terms, integrity and support answer in place (canonical to the website); `/hq*` and `/admin*` answer 404 (internal tools are off this address; they are redirected only on legacy hosts, below).
- **HQ host (`HQ_HOST`, `hq.skylingsapp.com`):** extends today's rule so it also passes `/admin*` (each admin page and action still calls `requireAdmin()` itself; unchanged) and `/api/hq/*` (the agents' keys, already passed) and `/hq-sign-in`; everything else is a 404 as today. The main host's old behaviour (hand `/hq` over to the HQ host) stays.
- **Legacy hosts (lifeflowweb.com):** only when `SITE_HOST` is set. GET or HEAD page requests get a permanent redirect (308), one hop, same path, same query:
  - To the WEBSITE: `/`, `/about`, `/landing`, `/privacy`, `/terms`, `/integrity`, `/support`. The invite link `/?invite=<code>` keeps its query on the website, whose buttons carry the code to the app's sign-up.
  - To the APP: every other page path (`/login`, `/signup`, `/waitlist`, `/reset-password`, `/forgot-password`, `/tasks`, `/plan`, `/money*`, `/jarvis`, `/settings/*`, and the rest).
  - To the HQ host with a 307, not permanent (owner only, and it may change): `/hq*` and `/admin*`.
  - Never redirected: `/.well-known/*`, `/app-return`, `/plaid-oauth*`, anything under `/api/` (callbacks, webhooks, crons, Health, widget, push), `/sw.js`, `/manifest.webmanifest`, `/_next/*`, `/brand/*`, `/icons/*`, and any POST. `/robots.txt` on the legacy host allows everything (it must not block the old pages, or Google never sees the redirects) and points to the new website's sitemap.
- Whatever the rule, host matching reads `x-forwarded-host` before `host`, as `hq-host` does, and compares lower case.

1.2 Two addresses where there was one. `APP_URL` stays the app host and keeps every redirect URI, passkey origin and email link to the app. A new `SITE_URL` (the website) feeds `metadataBase` for the marketing pages, canonical tags, the sitemap, and links to legal and support pages from emails and push. One helper returns each; no literal `lifeflowweb.com` is left in `src` except the legacy list. `app/layout.tsx` picks `metadataBase` by the request's host (website vs app).

1.3 Search. `robots.txt` and `sitemap.xml` are served per host:
- Website: allow the search bots, list only the website's real pages in the sitemap (home, privacy, terms, support, integrity), self-pointing canonical on each.
- App host: every response carries `X-Robots-Tag: noindex, nofollow`, the pages say `noindex` in their metadata, no sitemap, and its `robots.txt` blocks only `/api/` and `/hq` (it does NOT `Disallow: /`, because a page Google cannot fetch cannot show its `noindex`). The app host is not added to Search Console or Bing.
- HQ host: `noindex` as well. Legacy host: see 1.1.

1.4 Passkeys: `WEBAUTHN_RP_ID=skylingsapp.com`, explicit. A passkey's rpID may be any registrable parent of the page's host, so one passkey made on `app.skylingsapp.com` is valid for `app.` AND `hq.skylingsapp.com`, and for the website host if it ever needed one. The code already accepts it (`WEBAUTHN_RP_ID` wins; `origins` adds the HQ origin). The change is the test and the Settings wording for old passkeys (4.1). The iPhone app's `webcredentials:skylingsapp.com` entry (already in the entitlement) is the one that matters for the rpID, so the file must answer on the website host (1.1 passes it).

1.5 The link file (`aasa.ts`) is the same on every host. Check in a test that it answers 200 `application/json` with no redirect on: the website host, the app host and the legacy host, and 404 on the HQ host (the app never uses it). `/app-return` and `/plaid-oauth` need the file on the APP host, since that is where the universal links land.

1.6 The service worker and the install prompt belong to the app host only. `PwaClient` is mounted in the app shell, so the website (outside the shell) should register nothing: confirm and test. The front door's Android card ("Install it now as an app") sends people to the app host to install, because Chrome installs the web app of the page's own origin. Confirm that on a phone (not verified here).

1.7 `desktop/` (the Mac app): its address config reads one place and accepts the app host and the legacy host for now (a separate small change).

1.8 Env that is not code: `VAPID_SUBJECT` and `LEGAL_CONTACT_EMAIL` set in Vercel to a `skylingsapp.com` address so the `notifications@lifeflow.app` fallback is never used. Do not change the VAPID keys.

1.9 Tests (section 7).

Rollback: every switch is off by default; revert the commit.

**Stage 1 as built (branch `claude/domain-stage1`, 2026-12-07).** All behind `SITE_HOST` (and `HQ_HOST`); unset, every request, page and file behaves as before (robots.txt and sitemap.xml answer 404 while it is off).
- `src/lib/site-host.ts` (pure): `siteConfigFrom` (the switch: a plain host, `APP_URL` set, a different host from the app), `classifyHost` (site, www, app, hq, legacy, other), `siteRule`, `robotsFor`, `sitemapFor`, `noindexHost`, and `appUrl()` / `siteUrl()` (`SITE_URL`, falling back to `APP_URL`, then today's address). The legacy list is `LEGACY_HOSTS` in `src/lib/ios-app.ts`, the only place the old name is written in `src` (a test scans). `src/proxy.ts` runs it first, adds `X-Robots-Tag: noindex, nofollow` on the app and HQ hosts, and serves the website with no session rules (the front page is the landing page, no splash). Redirect targets come only from configuration plus the request's own path and query.
- HQ host (`hostRule`): now also passes `/admin*` (signed out goes to `/hq-sign-in`; each admin page and action still calls `requireAdmin()`). It serves `/hq*`, `/admin*`, `/api/hq/*`, `/hq-sign-in`, `/api/hq-auth/*` and its own icons and manifest, and 404s everything else (the link file, `/hq-handoff`, the app).
- HQ's own identity: on the HQ host `/manifest.webmanifest` is the HQ manifest (`src/hq/ui/hq-manifest.ts`: "LifeFlow HQ", short name "HQ", `/hq/*` icons, start address `/hq`), the same as `public/hq/manifest-own.webmanifest`. Passkey sign-in is the existing `/hq-sign-in` and `/api/hq-auth/*` and the one-time hand-off; under rpID `skylingsapp.com` the origins are the app host and the HQ host only (tested). A passkey added in Settings, Security on the app host also works on the HQ host. `/hq-handoff` stays on the app host as the owner-only fallback named on HQ's sign-in screen (it needs `requireAdmin()` and a full two-step session; it is not linked from anywhere in the app).
- The Settings doors to Headquarters and Admin are gone from the customer app on every device.
- Page metadata: `metadataBase` is the website's address on the website and the app's elsewhere; the legal pages and the front page carry a canonical on the website's address; the app and HQ hosts say noindex in the page too.
- Service worker: registered only by `PwaClient`, mounted only in the app shell (a test fails otherwise). The website host sends `/sw.js` to the app host.
- Not code (1.7, 1.8): listed for the owner and LF App Store in the stage 1 report: the Mac app address config, `VAPID_SUBJECT` and `LEGAL_CONTACT_EMAIL`, and the stage 0 consoles.
- An installed old web app opens `/` on `lifeflowweb.com`: with the old `bf_session` cookie present (only its presence is checked, never its value) it goes to the app host's `/`, which sends it to sign-in on the new host (the old session does not carry over: expected, once). Without the cookie `/` is the website.
- Host reading: the `host` header first, `x-forwarded-host` only when there is no host (`hostHeaderOf`, `src/lib/hq-host.ts`; Vercel docs read 2026-12-07 say it is identical to host but not that a client-sent value is replaced). A comma list takes its first value.
- WhatsApp to HQ: with `HQ_HOST` set, Twilio's signature is checked against `https://<HQ_HOST>/api/hq/whatsapp`, so the Twilio webhook must be set to the HQ host (2.0).
- After a hand-off the HQ passkey step is always offered (passkeys do not record their ID); it can be skipped.
- Hand-offs are audited at both ends (`auth.hq_handoff_minted` on the app host, `auth.login` with method `hq-handoff` on the HQ host). Paths are matched after decoding once (`/%68q` is `/hq`).
- Handoff and the first HQ sign-in (owner step in stage 2, tested): after the flip no passkey works on the HQ host (the ID changed), and HQ's own sign-in is passkey only. So on day one: (1) open `https://hq.skylingsapp.com`, tap "Sign in on LifeFlow instead" (it goes to `/hq-handoff` on the app host; sign in there with password and the second step first; a session that skipped the second step, a remembered phone or a Google sign-in, is refused, tested); (2) the hand-off lands on `/hq/passkey` on the HQ host, "Add a passkey for Headquarters" (`/api/hq-auth/register-options` and `register-verify`: owner session only, the existing challenge and registration code; the passkey is made under rpID `skylingsapp.com` on the HQ origin; the registration check now accepts the app and HQ origins, never another, tested in `tests/integration/hq-passkey-origins.test.ts`); (3) from then on Face ID signs in at `/hq-sign-in`; then Add to Home Screen (it opens `/hq`). Inside the iPhone app `/hq-handoff` and `/hq-sign-in` are 404 like `/hq` and `/admin`.
- HQ host and Admin: with `HQ_HOST` set, `/admin*` is served on the HQ host whether or not `SITE_HOST` is set. That is intended (the HQ address is the owner's tools address), not gated on the site switch.
- Unknown addresses: with the site config on and `VERCEL_ENV=production`, a host that is none of ours (a `*.vercel.app` alias) is treated as the app host (noindex, no `/hq`, `/admin`, `/api/hq*`, `/hq-handoff`); previews are untouched. Host matching takes the first of a comma list, drops one trailing dot and `:80`/`:443`.
- CSP: `form-action` is `'self'` plus the HQ origin when `HQ_HOST` is set (the hand-off posts a form to the HQ host); `src/lib/csp.ts`.
- After stage 2, once the agents (`HQ_URL`) and Twilio point at the HQ and app hosts, the legacy host should answer 404 for `/api/hq*`, `/hq`, `/admin` and `/hq-handoff`, for all methods (today it forwards `/hq` and `/admin` with a 307 and answers `/api` in place). That is a later, small change and is not built.
- `/sitemap.xml` on the legacy host is answered in place (the route says 404 there).
- Known limits: the website still links the app's web manifest (`<link rel=manifest>` is added by the file convention); Chrome's install offer from the website host is unproven; `rpName` stays "LifeFlow" until stage 4.

### Stage 2: the flip (web and server; before build 2 reaches testers; at a quiet hour)

Do this when the COO has the owner and a builder on call, with nobody mid sign-in, and on the same day build 2 is uploaded to TestFlight (see 3.8). In this order:

2.0 Before the flip, confirm where the HQ callers point. `/api/hq/*` is a 404 on the app host (and `/hq`, `/admin`, `/api/hq-auth`, `/hq-handoff` with it), so the agents' `HQ_URL` (company key and cloud environment), the HQ MCP and the Twilio WhatsApp webhook for HQ (`/api/hq/whatsapp`, its own number) must already point at `https://hq.skylingsapp.com`, with that host on the cloud allowlist. The Twilio console's webhook URL for the HQ WhatsApp sender must be exactly `https://hq.skylingsapp.com/api/hq/whatsapp` (POST, no query string) and is changed in the same step as setting `HQ_HOST` (2.2): the signature is checked against that address, so a mismatch drops every message silently. Until they do, they keep working through `lifeflowweb.com`, which answers `/api/hq*` in place; do not remove that until all three are moved and a report has landed through the new host.
2.1 Vercel, Settings, Domains: make `app.skylingsapp.com` the production domain for the app, with `skylingsapp.com` serving the website from the same project. Keep `lifeflowweb.com` attached so it still answers.
2.2 Vercel env (production), then one redeploy: `APP_URL=https://app.skylingsapp.com`; `SITE_URL=https://skylingsapp.com`; `SITE_HOST=skylingsapp.com`; `WEBAUTHN_RP_ID=skylingsapp.com`; `PLAID_REDIRECT_URI=https://app.skylingsapp.com/plaid-oauth`; `EMAIL_FROM` to a `skylingsapp.com` sender (display name still LifeFlow until stage 4); `HQ_HOST=hq.skylingsapp.com`. Go-live check: `SITE_URL` or `SITE_HOST` is set, and the landing page's canonical names `skylingsapp.com` (view source, not the app host). Go-live check: `WEBAUTHN_RP_ID=skylingsapp.com` is set in production before the redeploy; if `HQ_HOST` is not that name or under it, `relyingParty` throws a clear server error (`RelyingPartyConfigError`) and every passkey step fails loudly instead of quietly. Keep `INBOX_DOMAIN` as is (4.9). No trailing slash on any URL (checklist).
2.3 Check by hand, in this order:
- The link file on all three hosts: `curl -i https://skylingsapp.com/.well-known/apple-app-site-association`, the same on `app.skylingsapp.com` and `lifeflowweb.com`: each 200, `application/json`, no redirect.
- `https://skylingsapp.com/` shows the front page; `https://skylingsapp.com/login` is a 308 to `https://app.skylingsapp.com/login`.
- On the app host: sign in with email, Google, Apple, a passkey; connect the sandbox bank and Google.
- `https://app.skylingsapp.com/admin` and `/hq` are 404; the same paths on `hq.skylingsapp.com` ask the owner to sign in.
- `curl -I https://lifeflowweb.com/privacy` is a 308 to `https://skylingsapp.com/privacy`; `curl -I https://lifeflowweb.com/login` is a 308 to `https://app.skylingsapp.com/login`; `curl -I "https://lifeflowweb.com/?invite=abc"` keeps `?invite=abc`.
- A password-reset email's link opens.
2.4 Repoint the callers that cannot follow redirects, in either order, because the old host still answers API paths in place until they are changed:
- Twilio: the number's "A message comes in" webhook, HTTP POST, `https://app.skylingsapp.com/api/sms/inbound`.
- Postmark: the inbound webhook (with the secret) on `https://app.skylingsapp.com/api/inbox/email`.
- The agents' company key and cloud environment: `HQ_URL` becomes `https://hq.skylingsapp.com` in the Claude cloud environment's network secrets, and the allowlist gets that host (the owner changes it; no chat can). Until then the agents' reports still land through lifeflowweb.com, which keeps answering `/api/hq/*` in place.
2.5 Search: Search Console, the OLD property, Settings, **Change of address**, pick `skylingsapp.com`. Submit the website's sitemap there. In Bing: Site Move if it is offered, plus the sitemap. Google may refuse Change of Address while the redirects are not in place or the new site is unverified: fix the cause, do not retry. Old app paths now go to a `noindex` host; that is intended (they were never pages worth ranking). Ask Search Console to inspect the website's home page.
2.6 Google consent-screen branding and Apple Services ID names (0.3).
2.7 Test build 1 on the owner's phone first, and expect parts of it to fail (3.8).
2.8 Change nothing else this week: no copy, no design.

Rollback (the first weeks): unset `SITE_HOST` and `HQ_HOST`, put `APP_URL` back, make lifeflowweb.com production again in Vercel, redeploy. Because stage 0 was additive, every provider still lists the old callbacks and sign-in works at once. Put the Twilio, Postmark and `HQ_URL` settings back. Passkeys made on the new rpID stop working on the old host (people add them again). Change of Address can be cancelled in Search Console's settings (check in the console); with no history there is little to unlearn.

### Stage 3: build 2 (needs a new app build)

3.1 `CAP_SERVER_URL=https://app.skylingsapp.com` in `npx cap sync ios`, in the example commands in `docs/ios-build.md`, in `.github/workflows/ios.yml`, and as the default in `capacitor.config.ts`.
3.2 Associated domains. Add `applinks:app.skylingsapp.com` and `webcredentials:app.skylingsapp.com` to `ios/App/App/App.entitlements`. Keep `skylingsapp.com` (it is the passkey rpID's host, so `webcredentials:skylingsapp.com` is the one that matters for passkeys), and keep both lifeflowweb.com entries. `IOS_ASSOCIATED_HOSTS` in `src/lib/ios-app.ts` gains `app.skylingsapp.com`; run `ruby ios/scripts/configure.rb` and `npx cap sync ios` (a test fails if the entitlement and the list disagree). The universal links `/app-return` and `/plaid-oauth` land on the app host, so without the new `applinks:` entry the Google sheet and the bank return never reach the app. Apple supports wildcards such as `applinks:*.skylingsapp.com`; the exact entries are used here because they are what we have tested (a wildcard is not verified).
3.3 `NativeHealthPlugin.swift` (`hosts`, line 26) gains `app.skylingsapp.com`, so the app accepts the new address as its own. `allowNavigation` follows from `IOS_ASSOCIATED_HOSTS` with no other change.
3.4 Keep `appendUserAgent: "LifeFlowApp"` and `scheme: "LifeFlow"` as they are: they are internal, and the Plan page hides web checkout by that user agent, so renaming it would reopen a paywall hole in builds that exist. If it is ever changed, the server must accept both names while an old build can exist.
3.5 Raise the build number; Archive; upload (the steps in `docs/ios-build.md`).
3.6 App Store Connect text: Support URL `https://skylingsapp.com/support`, Marketing URL `https://skylingsapp.com`, Privacy URL `https://skylingsapp.com/privacy`, in the same visit. The listing's "open in browser" link, if any, is the app host.
3.7 The device checklist in `docs/ios-build.md`, items 2 (sign-in, Google, Apple, passkey), 3 (notifications), 4 (Health) again on build 2, because each is bound to the domain.
3.8 What happens to build 1 after the flip (not confirmed on a device; this is the honest prediction): it loads lifeflowweb.com, which now redirects the shell to the app host. Both hosts are in its navigation list, so the page opens. Email and password and Apple sign-in should work. Likely broken in build 1: (a) the Google sheet and the bank return, because build 1's entitlement has no `applinks:` for the app host, so the return link does not open the app; (b) Apple Health, because build 1's plugin only accepts the two old hosts as its stored address; (c) the native bridge itself may not attach after a cross-host redirect (unconfirmed). So: do the flip and release build 2 on the same day, and tell TestFlight testers to update. This is a TestFlight-only cost, which is why the move belongs before the public listing.
3.9 Passkeys in the app: build 1 already lists `webcredentials:skylingsapp.com`, which is the rpID host, so passkeys should work in build 1 too (unconfirmed on a device).

Rollback: do not release build 2 further; the server side does not depend on it. A fixed build goes up as build 3.

### Stage 4: the words (one planned job; decided 2026-12-07: now, before and independent of the flip; addresses stay lifeflowweb.com until the flip)

See section 6. It includes the front door's bridge (owner's yes, 2026-12-07): "Get the app" in the website's header and the bottom bar, with "Download on the App Store" as the main action on every device, and "Use it in your browser" (the app host) on the laptop card. The listing link exists only once the listing does; until then the iPhone frame says "Coming to the App Store" with the waitlist, as approved.
Rollback: revert the commit (web). Store text is edited in App Store Connect.

### Later

- "Skylings by LifeFlow": a small public company page on the website (who makes it, the LLC when it exists, contact). It needs the owner's picture yes. The front page already holds About; this is a footer line and a page.
- lifeflowweb.com forwards for ONE year, the length of its registration (owner, 2026-12-07). Dated note, 2026-12-07: decide on renewal two months before it lapses. What breaks if it goes: old links (reset, confirm and "your sky is ready" emails already sent, bookmarks, Shortcuts and the cloud chats' `HQ_URL` if not moved), the link file at that host (old universal links and passkeys there), and anyone still on build 1 (its address and entitlement name only the old host). Dropping the old entries from the entitlement needs a build. If it lapses, someone else can answer our old links, so renew or accept that.

## 4. What breaks for existing accounts, and how to soften it

Honest list. Today the app is on TestFlight and the owner's test accounts, so the real number of affected people is small. That is the strongest reason to move now.

4.1 Passkeys. A passkey is bound to its rpID, today `lifeflowweb.com`. From the flip, the rpID is `skylingsapp.com`. That one name covers the app host, the HQ host and the website, so the passkey ID will not need to change again if the app or HQ later moves to another subdomain. The old passkeys do not work on the new rpID, and the browser will not offer them.
- What the person does: sign in another way (password, Google or Apple), then Settings, Security, add the passkey again. The login page, when a person tries a passkey that fails, says: "Your passkey was made on the old address. Sign in another way, then add it again in Settings, Security." Old passkey rows are kept (not deleted, in case we roll back) and shown in Settings as "Old address" so the person can remove them.
- Nobody should be locked out unless a passkey was their ONLY way in. Before the flip, query for accounts with a passkey and no password and no Google or Apple link, and email them first.
- The owner's admin passkey: HQ and Admin move to `hq.skylingsapp.com`, which the new rpID covers. His old passkey (bound to lifeflowweb.com) does not work; he adds one on the HQ host. Admins sign in with two-step as well, so he is not locked out.
- Option A (related origins, keeping the old rpID so old passkeys keep working) is NOT recommended. It ties passkeys to lifeflowweb.com for good, and browser support is not verified here.

4.2 Sessions and remembered phones. Cookies have no `domain` attribute, so they are host-only. Everyone signs in again once: the session cookie, `lf_device` (remember this phone for 30 days), `lf_chat`, `lf_text` and the theme cookie do not carry over to `app.skylingsapp.com`. Softening: do it before real users; the sign-in page reached from an old link says why; text size and theme are two taps to set again. Do NOT set `Domain=skylingsapp.com` to carry cookies across (it would give the website and HQ the session cookie too), and do NOT build a hand-off between hosts: it is a new way to start a session and needs a full security review for little gain. Two-step users type a code once more. Data is not lost: it is all on the server.

4.3 Google and Apple sign-in. With stage 0 done, both callback lists hold the old and the new address, so there is no gap. Accounts stay linked because we link on the provider's stable id, not the host. Apple private relay: mail to a hidden address is dropped unless the sending domain is registered (0.4). Do 0.4 before the From domain changes and send a test to a hidden address.

4.4 Web push and the service worker. A browser's push subscription and its service worker belong to one origin. On the app host nobody is subscribed, so web notifications stop until each person turns them on again (the calm ask runs again where notifications are off). The old subscriptions keep receiving pushes for a while (the endpoint belongs to the push service), and the old worker's `notificationclick` opens its own origin, which redirects to the app. Keep the VAPID keys; do not unsubscribe anyone ourselves. The old worker's page handling is network first, so a redirect should pass through; verify in 2.3 with a browser that had the old site installed. Bump `VERSION` in `sw.js` in stage 4. The iPhone app's push is APNs and not tied to the host.

4.5 The installed Home Screen web app (the old PWA). Its origin is lifeflowweb.com. The icon keeps opening that host, which redirects to the app host and may show inside a browser-like frame instead of full screen (not verified; check on an iPhone). Softening: a one-line note shown only where the page runs standalone on a legacy host, "Add Skylings to your Home Screen again", pointing to the iPhone app as the better home.

4.6 Email links already sent. Reset, confirm and "your sky is ready" links point to `lifeflowweb.com/<app path>`. The path and query survive the 308 to the app host, and tokens belong to the account, not the host, so they work. Cookies set before the redirect (a login challenge, an OAuth state) do not follow: someone in the middle of a sign-in at the moment of the flip must restart. Old emails sit in inboxes for years; with forwarding for one year only (owner, 2026-12-07), emails sent before the flip stop working when the old name lapses unless it is renewed (see Later).

4.7 Bank and Gmail connections belong to the account, not the host. Plaid's and Google's tokens keep working. Only a re-connect needs the new redirect URIs, which stage 0 added.

4.8 Apple Health keys and Shortcuts. A Shortcut points at `https://lifeflowweb.com/api/apple-health/ingest`. API paths are not redirected, so it keeps working. The app's own Health sync reads its stored address; after build 2 it refreshes to the app host (3.3).

4.9 Forwarded email. Each person's `u-...@<INBOX_DOMAIN>` is already given out. Keep `INBOX_DOMAIN` and the MX. Moving it is a second job with both domains accepted for a year. The Postmark webhook URL changes (2.4).

4.10 Per-origin browser storage resets on the app host: the offline queue and kept pages, one-time hints, the sound setting. None holds data the server lacks.

4.11 The agents and HQ. The company key, the hooks and the cloud chats' `HQ_URL` point at lifeflowweb.com today. They keep working through the in-place API path until the owner changes the cloud environment (2.4). The owner's own HQ bookmark and the HQ passkey change (4.1).

## 5. Redirects and the link file, in one place

- lifeflowweb.com forwards for one year (its registration; owner, 2026-12-07). Marketing pages: 308, one hop, same path and query, to the website. App pages: 308 to the app host. `/hq` and `/admin`: 307 to the HQ host. API paths, callbacks, webhooks, crons and the well-known files answer in place.
- `/.well-known/apple-app-site-association` answers 200 JSON on every host the app or a link can touch: `skylingsapp.com` (passkeys), `app.skylingsapp.com` (universal links), `lifeflowweb.com` (old links and old builds). Apple refuses a redirect there.
- `www.skylingsapp.com` redirects to `skylingsapp.com`. One canonical address per page.
- No `noindex` or robots block on the website or the legacy host. Only the app and HQ hosts are `noindex`.
- Each host serves its own sitemap; the website's is the only one submitted.

## 6. The words (stage 4)

One planned job, one branch, one QA read. Do not rename piecemeal (CLAUDE.md). First a list of every user-facing "LifeFlow" (the 379 above includes comments), then grouped as follows. The product is "Skylings" and the person's own skyling has its own name; the company is "LifeFlow" and appears only as "Skylings by LifeFlow", on legal pages, the footer, the About line and the store's seller field. The banned product words in CLAUDE.md still apply to all new copy.

| Group | What changes | Notes |
| --- | --- | --- |
| App UI | Screen text in the signed-in app, sign-in and sign-up, setup on Today, the Mac app's screens, the skyling's own prompt text and tool labels that a person sees, page titles, the opening screen, the share picture | About 47 + 29 + 23 + 16 + 15 lines in code. Bump `PROMPT_VERSION` when instruction text changes. `lib/jarvis-voice.ts` wording rules still apply. |
| Manifest and service worker | `manifest.ts` name and short name, icon file names `lifeflow-mark-*` (copy, do not delete: the old worker and old installs fetch them), `sw.js` header, the push default title "LifeFlow", bump `VERSION` | Bump `VERSION` in `sw.js` when a file under `/brand/` or `/icons/` changes (CLAUDE.md). |
| Email | `EMAIL_FROM` display name, subjects and bodies (reset, confirm code, sign-in code, "Your sky is ready", notices, the error-report alert), footers | A From name change can hurt delivery for a few days; send test mail to Gmail, iCloud and Outlook. Links to the app use the app host; links to legal pages use the website. |
| Push | Notification titles and bodies, the default title when none is sent | Wording rules from the notification research apply. |
| Legal and trust pages | Terms (25 lines), privacy (18), integrity, support, the legal brand component. Operator "LifeFlow", product "Skylings". New "last updated" date. | The LLC is "to come": do not name an entity that does not exist. Counsel reads it (PLAN section 9). Google's consent screen and Apple's privacy answers must match. |
| Website and front door | The front page, titles and descriptions per the search skill ("Skylings: a day planner for students with classes, shifts and money"), the header's "Get the app", the bottom bar, the laptop card, Sign in moved into the app | The approved pictures in `docs/design/2026-12-07-front-door/`. Instagram `@lifeflowweb` stays unless the owner renames it. |
| Store listing | App Store Connect name, subtitle, description, keywords, promo text, support, marketing and privacy URLs, seller name | Already "Skylings" in the draft. URLs change in 3.6. |
| Sign-in providers | Google consent-screen name and logo; Apple Services ID display name; Microsoft app name | Same visit as stage 2's consoles. A Google name change may trigger re-verification. |
| Mac app (`desktop/`) | Product name, update feed address, bundle name | Separate listing later; no urgency. |

What stays internal (never renamed in this job): the repo name `LIfeFlow`, folder and package names, `src/server/jarvis/`, `jarvis_runs`, `assistantName`, chat roles, the `lf_*` cookie and storage key names, `lf-` CSS classes, the `LifeFlowApp` user agent and `LifeFlow` URL scheme (3.4), database names and tables, env var names, HQ ("LifeFlow HQ" is the company's own tool and keeps the company name), ADR and doc titles, the Xcode target and file names. Renaming a cookie or storage key would sign everyone out again for nothing.

## 7. Tests to add (with the stage that needs them)

Stage 1 (unit and integration, then e2e):
- Host rules (`site-host`, like `tests/unit/hq-host.test.ts`): with `SITE_HOST` unset every request passes untouched. With it set: website host passes only its list and 308s every other path to the app host with the same path and query; the app host 404s `/hq` and `/admin`, sends `/about` and `/landing` to the website; the HQ host passes `/hq`, `/admin`, `/api/hq/*` and `/hq-sign-in` and 404s the rest; a legacy host sends marketing pages to the website, app pages to the app, `/hq*` and `/admin*` to the HQ host.
- Query kept: a page with `?token=...` or `?invite=...` keeps it through every redirect.
- Never redirected: a table test over `/.well-known/apple-app-site-association`, `/app-return`, `/plaid-oauth`, `/api/auth/google/callback`, `/api/sms/inbound`, `/api/inbox/email`, `/api/apple-health/ingest`, `/api/cron/sync`, `/api/hq/report`, `/sw.js` on a legacy host. A POST is never redirected.
- The link file answers 200 `application/json` with no `location` header on the website, app and legacy hosts (extends `tests/unit/ios-shell.test.ts`), 404 on the HQ host.
- `relyingParty()`: with `APP_URL=https://app.skylingsapp.com` and `WEBAUTHN_RP_ID=skylingsapp.com`, the rpID is `skylingsapp.com`, the origins are the app host and the HQ host, and the website and old hosts are not accepted as origins.
- No literal host: a source-scan test that fails when `lifeflowweb.com` appears in `src` outside the legacy list. Redirect URIs for Google, Apple, Microsoft and Plaid each come out as `${APP_URL}/...`, and none is built from `SITE_URL` (extend the existing integration tests).
- Robots and sitemap per host: the website allows the named search bots and lists only its public pages with its own canonical; the app host sends `X-Robots-Tag: noindex` on a page and an API response, has no sitemap, and its `robots.txt` does not say `Disallow: /`; the legacy host's robots allows everything.
- Service worker: the website registers none (the front page does not mount `PwaClient`).
- Cookie guard: no cookie set in `src` has a `domain` attribute.
- Entitlements, Info.plist and `IOS_ASSOCIATED_HOSTS` agree (the existing configure test), including `app.skylingsapp.com`.
Stage 2 (a checklist script in `scripts/`, run by hand, never against real accounts): the checks in 2.3 as one command that prints pass or fail per line.
Stage 3: `tests/unit/ios-shell.test.ts` asserts the default server URL is the app host, that `applinks:` and `webcredentials:` exist for the app host, the website and the legacy host, and that the Health plugin's hosts include the app host. The device checklist on a phone.
Stage 4: `tests/e2e/landing.spec.ts` and `assistant-name.spec.ts` (they fail on the banned words) updated; a scan test that user-facing strings in the groups of section 6 hold no "LifeFlow" except the allowed "by LifeFlow" form; `sw.js` `VERSION` bumped; email subjects and push bodies snapshot-checked for the new name and no banned words; an e2e for the front door's four frames (header button, bar, laptop card) on phone and laptop.

## 8. Rollback, stage by stage (summary)

| Stage | Undo |
| --- | --- |
| 0 | Delete the added records and URIs. Nothing depended on them. |
| 1 | Revert the commit. Every switch is off by default. |
| 2 | Unset `SITE_HOST` and `HQ_HOST`, put `APP_URL` back, old domain production again, redeploy. Sign-in works at once because both hosts are in every console. Webhooks (Twilio, Postmark) and `HQ_URL` back to the old address. Cancel Change of Address if needed. People signed in on the new host sign in again once. |
| 3 | Do not release build 2 further; the server does not depend on it. A fixed build goes up as build 3. |
| 4 | Revert the commit; store text is edited back in App Store Connect. |

## 9. Risks to watch

- Timing: App Review should see the final domain. Flip before submitting. Flip and build 2 on the same day (3.8).
- A name missed in one console (the app host in Google, Apple, Microsoft or Plaid) means a sign-in or bank return that fails with a redirect error. 2.3 tests each one by hand.
- Resend's From domain and Apple's relay list must both be ready before the From address changes, or hidden-email users stop getting mail.
- Google's verification review (not yet done) is where branding changes cost the most; fold the domains into that submission.
- Letting `lifeflowweb.com` lapse (it is kept ONE year, owner 2026-12-07) would hand old email links, old bookmarks and the old universal link to a stranger. Decide on renewal two months before it lapses.
- The proxy now makes more decisions per request. The rule is pure and tested like `hq-host`, and each host's list is short.
- Not confirmed here: the exact console button names; Bing Site Move; whether wildcard `applinks` entries work; build 1's bridge after a cross-host redirect; how an old Home Screen web app opens after a redirect; whether Chrome offers the web-app install from the app host when the visit starts on the website; whether Resend sends from a subdomain; whether Google's branding change re-triggers verification.

## 10. Decided (owner, 2026-12-07)

1. Move now, before build 2 and App Review, in the stages above: yes.
2. Passkeys: the new rpID `skylingsapp.com` (covers `app.` and `hq.`); people add their passkey again.
3. Words: decided 2026-12-07: the words go now, as their own pass, before and independent of the flip; addresses stay lifeflowweb.com until the flip.
4. lifeflowweb.com: forwarding for ONE year only (its registration), then decide on renewal two months before it lapses.
5. HQ: `hq.skylingsapp.com`. In the owner's words: "a different website that I can open and add to my home screen ... that I can open and fully operate Skylings and LifeFlow on", not something inside the customer app, not hidden doors on his account. So: it has its own web-app manifest (name "LifeFlow HQ", short name "HQ", its own icon, opens at `/hq`), its own passkey / Face ID sign-in (`/hq-sign-in`), Settings in the customer app shows no door to Headquarters or Admin on any device, and `/hq` and `/admin` are not found on the app host or the website.

Until the switches are set, nothing changes: the owner still reaches `/hq` and `/admin` by typing them on today's host.

Not in this list because they follow from the approved picture: the website at skylingsapp.com and the app at app.skylingsapp.com (owner, 2026-12-07).

## 11. Recommendations the COO accepts unless the owner objects

- No cookie hand-off between hosts and no `Domain=` cookie; everyone signs in again once.
- Keep the Instagram handle `@lifeflowweb` for now; decide a rename later.
- Build the "Skylings by LifeFlow" company page later, on a picture the owner approves, when the LLC exists.
- Keep `INBOX_DOMAIN` (the forward-a-bill address) as it is during this job.

The go to start stage 1 as a normal builder mission (with the QA review before it merges) is the COO's to give after the owner says yes to the list above. It is not an owner question.
