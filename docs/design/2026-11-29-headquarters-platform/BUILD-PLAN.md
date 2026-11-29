# Headquarters build plan (draft, 2026-11-29)

## In plain words (for the owner)
1. Headquarters becomes its own app on your phone: its own address, icon, sign-in, notifications and database. LifeFlow keeps its own admin (accounts, feedback, errors, waitlist).
2. For now both run from one deploy, so we don't spend weeks on setup before you see anything. Splitting the deploy later is just moving folders.
3. Home is the meeting room: the one thing that needs you, a catch-up you can listen to, the team chat, and a big Talk button. Voice uses your phone's own speech, free. Nothing ever plays on its own.
4. The team talks like people. A message that reads like a report gets held back and rewritten before you see it.
5. The rulebook goes into the server: budgets that stop, pause buttons that hold, nothing deleted, no agent pushing to main, and a record of every slip.
6. Everything is built and tested on a test branch first. Nothing goes live, and no account, key or spend is set up, until you say yes.

## Fast track first (owner, 2026-11-29: "I didn't think it would take that long")
The owner wants a working HQ on his phone soon, built small. So the build runs in two tracks:

**Track 1, now (usable in days, not weeks):** HQ at `/hq` inside today's LifeFlow app, owner-only through `requireAdmin()`, on today's `hq_*` data plus one new table for room messages. In order:
1. **Room messages** (step 7, slimmed): a room-message table in LifeFlow's database (next migration number), the voice check (`checkVoice`) and the button and push wording tests; agents post through today's `/api/hq/report` with their `lfq_` key, and a message that fails the check is held for the COO.
2. **The room on the phone** (step 8): Home (needs you, catch-up, Talk), the meeting room feed built from room messages, check-ins and decision cards, with Text and Voice modes, the phone's own speech, and nothing auto-playing; installable from `/hq` with its own icon.
3. **Replies reach the team** (step 9, slimmed): his text or dictated reply is saved and lands in the agents' inbox (`/api/hq/inbox`, `scripts/hq.ts inbox`), which the COO's rounds already read; answers to decision cards record the yes or no as today.
4. **Team, Work and private chats** (step 11): the constellation, one chat per head.
5. **Rulebook core** (steps 15, 16, 18, slimmed): pause one agent or all (agents' report and inbox calls answer "paused"), per-agent budgets on the spend HQ records, and the consequence log.
Each step ends green and is held on a branch until the owner says yes.

**Track 2, later, on the owner's word:** the rest of this plan (its own database and role, its own address and sign-in, push, cutover, the merge gate, and the lift to its own deploy). Track 1 is written behind the same seams, so Track 2 moves code instead of rewriting it.

**Separate security finding (needs the owner's yes, security change):** today a password plus an emailed code can reach LifeFlow's `/admin` (`issueLoginEmailCode` and `finishTwoFactorRestart` don't refuse admin accounts). Step 2 fixes it; it goes to the owner as its own card.

## The choice, and why
We build **architecture C, "own house, shared street"**, with the best parts of A and B added. The three reviews each picked a different winner: safety picked B, speed picked A, long-term platform picked C. C came first or a close second in all three. Neither A nor B did. Counted that way, C wins (C 7, B 6, A 5).

- **C does the expensive-to-change parts now.** Its own address (passkeys, the installed phone app and push are tied to it), its own database, a company id on every table, its own sign-in and its own migration history. Changing any of these later means you reinstall the app and we move data twice.
- **C puts off the cheap-to-change part.** Splitting the deploy into its own Vercel project is a folder move plus a new project, done when you want it (step 21).
- **What we take from B (safety):** refactor the HQ code in place behind "ports", so there is never a second copy. Give the HQ code a package-shaped wall. Make the logs append-only by database grant as well as by trigger. Bind every agent message to its key, never to what the message claims. Show true receipts, never a made-up "Got it". Keep LifeFlow's signals aggregate-only behind an HTTP-shaped contract.
- **What we take from A (speed and the sign-in hole):** close LifeFlow's admin gap first. Today a password plus an emailed code reaches /admin. Keep your cards pushing to LifeFlow's notifications until the HQ app's own push is confirmed. Let the room screens be built at the same time as the plumbing, so you see a preview sooner.
- **The honest costs of C, and what limits each one:**
  - Until step 21, an HQ build problem can block a LifeFlow release, and the reverse. Each one is tested on every change.
  - HQ code runs in the same server process as LifeFlow. An import wall and an env wall (tests) stop mistakes, and the separate database role stops data access. A true process wall comes only with step 21.
  - Moving today's HQ data needs one short cutover with writes frozen for a few minutes. The old tables are kept frozen for 7 days so we can switch back.

## Ground rules this plan keeps
- Every step ends green: `npm run check`, plus `npm run build && npm run test:e2e` when it touches screens. Phone e2e runs at 390 x 664 and on a laptop, in light and dark.
- Every step is built on a test branch and held. "Needs owner" means an account, a domain, a secret, a yes card, a real paid call, or a production action. Those are reported once through the COO and wait.
- **HQ never holds app users' content.** The HQ database has no users table and no path to one. LifeFlow signals come in as scrubbed aggregates. Agent text is scrubbed (`liveLineText`, `cleanText`), marked untrusted when it quotes outside text, and shown as plain text only.
- **No paid voice and no real AI calls.** Tests use stubs. `tests/unit/ai-paid-clients.test.ts` stays as it is.
- **LifeFlow migrations** take the next number after main's newest (0076, `when` 1799500000000 today; check `drizzle/meta/_journal.json` on main at commit time) and must be safe to re-run. The HQ journal (`drizzle-hq/`) has its own numbers from 0000, under the same re-run and `when` rules.
- Server pages, actions and routes call their gate first: `requireOwner()` in HQ, `requireAdmin()` in LifeFlow. Everyone else gets the same 404.

---

## Technical plan

### Shape of the code (target before the lift)
```
src/hq/core/        plain TypeScript, no Next imports
  db/               schema.ts (HQ tables), client.ts (getHqDb on HQ_DATABASE_URL), migrate.ts, with-company.ts
  services/         the HQ services: missions, cards, check-ins, sync, desk, files, summary, marketing, room, push
  hq/               team, state, rounds, desk, validate, request, untrusted, running-line, types (from src/server/hq)
  rules/            assert-allowed.ts, spend.ts, pause.ts, archive.ts, bulk.ts, ladder.ts, scorecard.ts
  voice/            check.ts (checkVoice), lines.ts (first-person templates), wording.ts (system, push and button words)
  auth/             owner.ts, passkeys.ts, totp.ts, sessions.ts, step-up.ts, enroll.ts
  agents/           roster.ts (hq_agents), bindings.ts, tokens.ts, scopes.ts
  ports.ts          HqPorts: ownerProfile, notifyOwner, audit, signals, rateLimit, withJobLock, clock
  env.ts            reads HQ_* only
  allowed-imports.ts  the only shared LifeFlow modules HQ may import (the future packages/ui)
src/hq/adapters/    lifeflow-legacy.ts (today's behaviour, used until cutover), hq-native.ts, lifeflow-signals.inprocess.ts
src/hq/ui/          room-feed, message-bubble, voice-note, talk-button, needs-you, inline-card, dock, constellation
src/app/hq/**       HQ pages and server actions (the HQ host serves them without the /hq prefix)
src/app/api/hq/**   the agent API, same paths as today, served on both hosts until the lift
src/app/api/hq-cron/**  HQ's own crons
src/server/signals/hq-signals.ts  LifeFlow-owned, read-only, aggregate-only signals
drizzle-hq/ + drizzle-hq.config.ts  HQ's own migration journal
```

### Owner decisions this plan needs (one card each, filed through the COO)
- D1 Architecture C with the grafts above (step 0).
- D2 Privacy: HQ stores the team's and the owner's own words, never app users' content. This reverses ADR 0030's "no chat text" (step 0).
- D3 Security: harden LifeFlow's admin sign-in (step 2), and use HQ's own passkey-first sign-in (step 6).
- D4 Voice check: messages that pass the automatic check post at once, and the COO fixes only the held ones. VOICE.md says the COO reads every message first (step 7).
- D5 Chain of command: whether heads' cards wait for the COO (`pending_coo`) or reach you directly (step 14).
- D6 Numbers: each agent's budget and the company's, the unit (runs or minutes for Claude work, provider credits), the purchase threshold for a card, the bulk row count (default 20), the owner-only list (RULEBOOK 4.1), and whether a critical breach pauses one agent or the company (default: one agent plus a card) (steps 15 to 18).
- D7 Retire the old office art and the building look (step 13).
- D8 Wake path: an "HQ room reply" routine bound to the COO's chat, so your messages wake it at once (step 9).

---

### Step 0. Decision record and card (no code)
- **Do:** Write `docs/adr/0036-headquarters-own-house.md`: architecture C, the seams, the grafts, the privacy decision (D2), and why not A or B. Add an ADR 0030 addendum fixing the drift: the desk fire body is `"<mission id> <pin>"`, not `{text: <mission id>}`. File decision cards D1 and D2 with the v6 pictures (`v6/`). Update `docs/PLAN.md` section 5 (status, next, waiting on the owner) and the change log in the same push.
- **Files:** `docs/adr/0036-headquarters-own-house.md`, `docs/adr/0030-live-hq.md`, `docs/PLAN.md`.
- **Done when:** HQ accepts both cards as complete, and the docs checks pass.
- **Status:** build now. Cards wait on the owner.

### Step 1. Ports, in place, no change in behaviour
- **Do:** Make `services/hq*.ts` and `src/server/hq/*` take an `HqPorts` object and a db handle. Today's behaviour moves into `src/hq/adapters/lifeflow-legacy.ts` unchanged:
  - owner time zone and name from `users`;
  - `notifyOwner` through `withUser` + `sendOnce`;
  - `logAdmin` into `admin_actions`;
  - `listErrorGroups` from `error_reports`;
  - `rateLimit` on `rate_limit_buckets`;
  - `withJobLock`.
  `src/server/hq/request.ts` takes `clientIp` and `readLimitedBody` from the port.
- **Files:** `src/server/services/hq.ts`, `hq-desk.ts`, `hq-desk-start.ts`, `hq-files.ts`, `hq-summary.ts`, `hq-marketing.ts`, `src/server/hq/*.ts`, the new `src/hq/core/ports.ts` and `src/hq/adapters/lifeflow-legacy.ts`, `src/app/api/hq/*/route.ts`, `src/app/admin/hq/actions.ts`, `eslint.config.mjs` (no-restricted-imports for those folders).
- **Tests:** every hq suite stays green untouched: `tests/integration/hq*.test.ts`, `tests/unit/hq*.test.ts`, `tests/e2e/hq*.spec.ts`. The new `tests/unit/hq-import-boundary.test.ts` fails on a planted import of `@/server/db/with-user`, `services/push`, `services/error-reports`, `auth/*` or the `users` table from an HQ service.
- **Status:** build now, held. It is a refactor with no visible change.

### Step 2. Close LifeFlow's admin sign-in gap (security card D3)
- **Do:** LifeFlow migration 0077 (next number, `when` above 1799500000000 and above any pushed branch, `IF NOT EXISTS`) adds `sessions.second_factor` (totp, passkey, backup, email, none) and `second_factor_at`. They are set by `completeLoginChallenge` and passkey sign-in. Then:
  - `issueLoginEmailCode` and `beginTwoFactorRestart`/`finishTwoFactorRestart` refuse `ADMIN_EMAILS` accounts.
  - `requireAdmin()` also refuses a session whose factor is email, none or null. Old sessions sign in once more.
  - The admin recovery path is tested: backup codes reach LifeFlow /admin only, and never mint the HQ bridge in step 6.
  - Extend `tests/unit/admin-gate.test.ts` to parse every exported async function in `src/app/admin/**/actions.ts`, so each must call the gate as its first await.
- **Files:** `drizzle/0077_session_factor.sql`, `drizzle/meta/_journal.json`, `src/server/db/schema.ts`, `src/server/auth/sessions.ts`, `two-factor.ts`, `passkeys.ts`, `require-admin.ts`, `admin.ts`, `tests/unit/admin-gate.test.ts`.
- **Tests:** integration tests prove that a password plus emailed-code session, a remembered device, a Google skip and a null-factor session each get a 404 from /admin. A passkey or authenticator session passes. Admin restart by email is refused. Non-admin sign-in tests (`two-factor`, `remembered-devices`, `login`) stay green.
- **Status:** build now, held. Needs the owner's yes on D3 (a security change), then a re-sign-in.

### Step 3. The HQ wall: one copy of the code, a package-shaped boundary
- **Do:** Move the ported code from step 1 into `src/hq/core/` with `git mv`. LifeFlow's /admin pages and `/api/hq/*` import it from there, so there is still one copy. Add `allowed-imports.ts`: `@/components/pixel/*`, `@/components/sky/sky-scene`, `@/components/day-clock/companion`, `@/components/motion/*`, `@/lib/dates`, `@/lib/day-clock`, `@/lib/sky`, and the named `@/components/ui/*` pieces. Add `env.ts` (HQ_* only).
- **Files:** `src/hq/**`, `src/app/admin/hq/**` imports, `src/app/api/hq/**` imports, `scripts/hq.ts` (imports desk helpers from `src/hq/core/hq/desk`), `tsconfig.json` path alias `@hq/*`.
- **Tests:**
  - `tests/unit/hq-import-wall.test.ts`: `src/hq/core` imports only drizzle-orm, zod, pg, node:* and @simplewebauthn. `src/hq/ui` and `src/app/hq` import only `src/hq/**` plus the allowed list. LifeFlow code imports nothing from `src/hq/**` except the redirect helper `hqUrl()` and the legacy adapter wiring.
  - The env wall: no `process.env.DATABASE_URL`, `ENCRYPTION_KEY`, `PLAID_*`, `OPENAI_*` or `VAPID_PRIVATE_KEY` under `src/hq`.
  - All hq suites stay green.
- **Status:** build now, held.

### Step 4. The HQ database and its baseline
- **Do:** Set up `drizzle-hq.config.ts`, `drizzle-hq/0000_baseline.sql` and `src/hq/core/db/schema.ts`. The baseline holds:
  - Today's hq_* tables and columns (missions, approvals, files, activity, chats, usage_samples, keys, content, metrics, settings, briefs). There are no hard-coded session ids: the 0050, 0051 and 0073 chat rows arrive as copied data in step 13.
  - On every table: `company_id text not null default 'lifeflow'` plus `hq_companies`, and FORCE RLS on `current_setting('app.company_id')` through `withCompany(id, fn)` (the `withUser` pattern; `series()` inside transactions).
  - `archived_at` wherever an agent can remove something.
  - HQ's own `hq_rate_limits`, `hq_job_locks`, `hq_budgets`, `hq_holds`, and the functions `hq_reserve`, `hq_settle`, `hq_release` and `hq_sweep`, copied from LifeFlow 0067 and 0071 with only the names changed.
  - Empty new tables used by later steps: owners, passkeys, totp, sessions, auth challenges, enroll nonces, push subscriptions, notification log, audit, agents, chat bindings, session tokens, threads, messages, reads, pauses, breaches, spend, reviews, signals.
  - Append-only on `hq_audit`, `hq_breaches` and settled `hq_spend` rows: a re-runnable trigger (`CREATE OR REPLACE FUNCTION`, `DROP TRIGGER IF EXISTS`) raises on UPDATE and DELETE. Grants give the runtime role `hq_app` INSERT and SELECT only on those tables.
  - `hq_app` has CONNECTION LIMIT 10 and `statement_timeout` 5s. The pool max is 5.
  - `scripts/deploy-db.ts` runs the HQ journal after LifeFlow's, as the migration role, and only in production (previews skip it, as today).
- **Files:** `drizzle-hq.config.ts`, `drizzle-hq/**`, `src/hq/core/db/*`, `scripts/deploy-db.ts`, `scripts/migrate-hq.ts`, `package.json` (`hq:db:generate`, `hq:db:migrate`), `vitest.config.mts` (an `hq` project using `HQ_TEST_DATABASE_URL`), `tests/hq/global-setup.ts`, `.github/workflows/check.yml` (creates the `hq_test` database and a NOSUPERUSER NOBYPASSRLS `hq_app` role).
- **Tests (`tests/hq/integration/`):**
  - Migrating twice is a no-op.
  - Company isolation on every table, using the fk-guard style walk so a new table fails unless covered.
  - As `hq_app`: UPDATE and DELETE on the append-only tables fail, and the trigger also stops the migration role.
  - `hq_reserve` is all-or-nothing, settles once and counts expired holds as used.
  - `hq_app` has no access to anything outside the HQ database.
  - A guard test fails on `DROP TABLE` naming an hq_ table in `drizzle/` or `drizzle-hq/`, except the one reviewed retirement migration (step 20).
- **Status:** build now on the branch against local Postgres. The production database needs the owner (Neon, below).

### Step 5. The second front door: its own address, app and service worker
- **Do:** Route by host in `src/proxy.ts`, following the `x-lf-landing` pattern:
  - Always delete an incoming `x-lf-hq` first, so a browser can't forge it.
  - On the HQ host (`HQ_APP_URL`, e.g. `hq.lifeflowweb.com`; `hq.localhost` in tests), rewrite page paths `/x` to `/hq/x` with `x-lf-hq: 1`. `/api/hq/*` and `/api/hq-cron/*` pass through. `/sw.js` is served from `public/hq-sw.js`, and `/manifest.webmanifest` from the `/hq/manifest` route. Anything else answers 404.
  - On the LifeFlow host, `/hq/*` answers 404.
  The root layout (`src/app/layout.tsx`) renders a bare shell on `x-lf-hq`: no Splash, no VISIT_SCRIPT, no LifeFlow service worker registration, the same `globals.css` look, and HQ's manifest and icons in `generateMetadata`. `public/hq-sw.js` has its own `VERSION`, handles push and notificationclick only, and caches no owner data. `src/app/hq/layout.tsx` and a placeholder Room page come next; they 404 until step 6. The cookie is `hq_session`, host-only. `hqHref()` and `hqUrl()` build links from `HQ_APP_URL`, never from the Host header.
- **Files:** `src/proxy.ts`, `src/app/layout.tsx`, `src/app/hq/layout.tsx`, `src/app/hq/page.tsx`, `src/app/hq/manifest/route.ts`, `src/app/hq/icon.png`, `public/hq-sw.js`, `public/hq-brand/*`, `src/hq/core/links.ts`, `playwright.config.ts` (an `hq` project on `hq.localhost:3100`).
- **Tests:**
  - `tests/unit/hq-host-routing.test.ts` covers a forged header, both hosts, a stray path and the sw and manifest paths.
  - A unit test checks the HQ manifest JSON: name Headquarters, id and scope `/`.
  - e2e on `hq.localhost` shows no LifeFlow splash, no LifeFlow service worker and HQ's manifest linked. e2e on `localhost` shows `/hq` as 404.
  - LifeFlow's `landing.spec`, `mobile.spec`, `layout-phone.spec` and PWA specs stay green.
- **Status:** build now, held. The domain and DNS need the owner.

### Step 6. The owner's own sign-in (D3)
- **Do:**
  - Passkey first: rpID is the HQ host, one Face ID tap on the phone.
  - Recovery: an authenticator plus 10 hashed backup codes. Never an emailed code, a password, a Google or Apple skip, or a remembered device.
  - `hq_sessions`: token hash, factor, factor_at, step_up_at, a 14-day sliding and 30-day absolute lifetime, idle 12 h.
  - `requireOwner()` answers `notFound()` for everyone else. `requireFreshOwner(10 min)` guards: a yes on spend over the threshold, hire or retire, deploy or publish, bulk or access cards; resuming after a critical or company pause; making or revoking keys; changing budgets or gate settings. Pausing never needs step-up.
  - Enrollment, once: on LifeFlow /admin, "Set up Headquarters on this phone" runs `requireAdmin()` and then a fresh authenticator or passkey check on that screen, with no emailed code offered. It mints a single-use, 10-minute token, stored as a hash and bound to the owner's email. `/enroll` on the HQ host registers the passkey and records the nonce. Then a second passkey on the laptop and the backup codes.
  - Sign-in rate limits use `hq_rate_limits`.
- **Files:** `src/hq/core/auth/*`, `src/app/hq/(auth)/sign-in/page.tsx`, `src/app/hq/(auth)/enroll/page.tsx`, `src/app/hq/actions.ts`, `src/app/admin/hq-enroll/` (LifeFlow side, behind `requireAdmin`), `tests/hq/unit/owner-gate.test.ts`.
- **Tests:**
  - The gate test walks `src/app/hq` for `page.tsx`, `layout.tsx`, `route.ts` and every exported function of a `"use server"` or `actions.ts` file, and each must call the gate first. The manifest and service worker are the only exceptions, and they carry no data.
  - Integration tests: token reuse and expiry are refused; a session with no fresh factor fails step-up; a backup-code session can't mint enrollment; the timing is right.
  - e2e with a Playwright virtual WebAuthn authenticator covers enroll, sign-in, a 404 for strangers, and step-up on a spend card.
  - The security-auditor checklist passes.
- **Status:** build now, held. Needs the owner's yes on D3, and enrolling on his phone.

### Step 7. Messages and the voice check (D2, D4)
- **Do:** These tables are already in the baseline:
  - `hq_threads`: kind room or private, agent key for a private line.
  - `hq_messages`:
    - `author_kind` (owner, agent or system) is set by the server and never taken from a body;
    - agent key, session id, `body` (at most 280 characters a bubble), `reply_to`, `approval_id`, `mission_id`;
    - `client_id`, unique per thread (the idempotency key);
    - `quote`, `quote_source` and `untrusted` for outside text, plus a `link` field checked by `isSafeLinkUrl`; raw URLs never go in the body;
    - `state` (held, shown or rewritten), `held_reason`, `rewritten_from`, `simpler_asks`, `picked_up_at`, `created_at`, `archived_at`.
  - `hq_reads`.

  `checkVoice(text, author)` in `src/hq/core/voice/check.ts` is pure. It returns plain fix-it reasons, like `parseCard` does:
  - 1 to 3 sentences and at most 280 characters, and at most 3 bubbles in a row from one author without an owner reply;
  - no headings, bullets, numbered lists or labels (`Status:`, `Update:`, `ETA`);
  - no file paths or extensions, branch names, PR or ticket numbers, session ids, model or provider names, internal names (Jarvis, assistant, hq_, lfq_, ADR) or raw URLs;
  - long unrounded numbers are flagged;
  - an ask must be one question with answer options; a pure update must say there's nothing for him.

  A message that passes is shown at once (D4). One that fails is stored `held`, never shown, and goes to the COO's inbox as "say that again simpler". The COO's `rewrite` shows the new text and keeps the original for the scorecard. If the owner says no to D4, every message starts `held` until the COO passes it.

  `liveLineText` and `cleanText` run after the check. `src/hq/core/voice/lines.ts` holds the first-person templates for records:
  - a pending card is the asking head: "Can I post it Monday at 7:30?";
  - a brief becomes the COO's catch-up bubbles;
  - a mission done says "Done, it's live" only when its links prove it;
  - a blocked mission is the head owning it.

  `wording.ts` holds every system, push and button word: Go for it / Not yet / Change something, Hold on <title>, Stop for tonight, Pause everything.
- **API:** a new report type `say {thread: "room" | <agent>, text, replyTo?, approvalId?, missionId?, quote?, quoteSource?, link?, clientId}` in `/api/hq/report`, writing through `services/room.ts` (`postAgentMessage`). The owner's messages come only from `postOwnerMessage` in a `requireOwner()` action.
- **Files:** `src/hq/core/voice/*`, `src/hq/core/services/room.ts`, `src/hq/core/hq/feed.ts` (pure feed builder), `src/app/api/hq/report/route.ts`, `scripts/hq.ts` (`say`, `say --rewrite <id>`), the cli tests.
- **Tests:**
  - `tests/hq/unit/voice-check.test.ts`: at least 40 labelled cases, including every row of VOICE.md's bad and good table and every refusal reason, at least 95% right on the labelled set.
  - `voice-lines.test.ts`: every template passes `checkVoice`.
  - `wording.test.ts`: bans "pending approval", "Approve", "Reject", "Submit", "Status:" and "needs your yes" in every system, push and button string.
  - Integration: the API can never write `author_kind` owner; replaying a `client_id` stores one row; links, emails, keys and tokens are scrubbed; `untrusted` is kept; a held message never reaches the feed; only the COO's scope can rewrite.
  - Feed unit test: no record means no "working" bubble.
- **Status:** build now, held. D2 and D4 need the owner.

### Step 8. The room on the phone (read and listen)
- **Do:** Home is:
  - the one gold Needs-you card (the oldest pending card, inline);
  - "Catch me up" (unread since he last looked, read aloud on tap);
  - the room feed;
  - a big Talk button in the LifeFlow chat-bar style.
  Phone dock: Room, Work, Team, More (Training, Videos, Settings). The laptop has the same places in a frosted rail. Titles show in the room. PixelIcon only, no lucide.

  Voice-note bubbles: a play button, a waveform seeded from the message id (the same on every reload), and a length estimated at about 2.5 words a second. Play uses `speechSynthesis` with the best local voice (enhanced, premium or Siri voices first for the language), picked once and remembered per device. The waveform fills on `onboundary` with transform and opacity only, and holds still under reduced motion while playback still works. A per-chat Text / Voice switch is kept in `localStorage` (try/catch, default Text), with "Read it" in Voice mode and a speaker button in Text mode. Nothing ever plays without a tap.
- **Files:** `src/app/hq/page.tsx`, `src/hq/ui/*`, `src/hq/ui/speech.ts` (voice ranking, length estimate, the playback wrapper), `src/hq/ui/hq.css`, colours registered in `@theme` in `globals.css`.
- **Tests:**
  - Unit: the length estimate, voice ranking, waveform seeding, and switch storage when localStorage throws.
  - e2e `tests/e2e/hq-room-phone.spec.ts` (390 x 664) and a laptop spec, light and dark: bubbles render; `speak()` is stubbed and called only after a tap, never on load; the switch survives a reload; no-overlap checks; 44 px targets; bubble contrast measured like `cloud-contrast.test.ts`.
  - `look.test.ts` shows no lucide under `src/hq`.
- **Status:** build now, held, in parallel with steps 5 and 6 against the HQ test database. The owner already okayed the v6 pictures as direction. The built screen still goes to him on a preview (step 12) before going live.

### Step 9. The owner's replies and voice reach the team
- **Do:**
  - The owner writes. A composer, plus Talk: `webkitSpeechRecognition` shows interim text in the box, and he sends with one tap. Where it's missing (often the installed iOS app), Talk focuses the box so the keyboard's own dictation works. Inline card answers call `decideApproval` (approved, declined, or changes with a note required), with step-up where step 6 says so. Private lines live at `/chat/[agent]`. "Say that simpler" bumps `simpler_asks` and files a mission for the COO.
  - Agents pull. `GET /api/hq/inbox` gains `messages`: unread owner messages in that agent's rooms, plus what they reply to. Fetching them stamps `picked_up_at` once. The CLI gains:
    - `hq.ts inbox`, which prints them;
    - `hq.ts read <id> --pin <pin>`, which prints the owner's words from HQ's record and refuses if the pin changed;
    - `hq.ts say --reply <id>`.
  - HQ wakes the COO (D8). First check the routine docs: can an API trigger bound to the COO's persistent session be fired from a website? If yes, a 60-second debounce batches his messages, and `fireRoutine` sends only `"<batch id> <pin>"`, never his words. `fireRoutine` is generalised from `startDeskTask`:
    - the URL is pinned by regex, redirects are refused, and there is a 15 s timeout;
    - the token is never logged;
    - at most 20 fires an hour, with a hold;
    - the batch id is the idempotency key;
    - it refuses while paused or over budget.
    The woken chat runs `hq.ts read`. A stolen fire token can only point the COO at a real owner message.
  - Honest delivery. Each owner bubble shows sent, seen (`picked_up_at`) or answered (`reply_to`), from records only. After a fire, the room shows the true receipt ("Sent. The COO usually picks this up in a couple of minutes."). Without a wake routine, it shows the next pass from `ROUND_SCHEDULE` ("The COO will see this around 4 PM"). Never a made-up "Got it".
  - Private lines are visible to that head. The COO sees that one happened, not its text, unless the head forwards it.
- **Files:** `src/app/hq/actions.ts`, `src/app/hq/chat/[agent]/page.tsx`, `src/hq/ui/composer.tsx`, `talk-button.tsx`, `inline-card.tsx`, `src/hq/core/services/room.ts`, `src/hq/core/services/fire.ts`, `src/app/api/hq/inbox/route.ts`, `src/app/api/hq-cron/tick/route.ts`, `scripts/hq.ts`, `.claude/agents/coo.md` (how to read and answer).
- **Tests:**
  - e2e with SpeechRecognition stubbed: typed and dictated messages land in the room and in the agent's inbox; a card answer updates the card; "Change something" needs a note.
  - Integration with a fake fire endpoint: the body holds no owner text; a retry never fires twice; a fire is refused while paused; the debounce holds; the limits hold. `read --pin` refuses changed text.
  - cli unit tests for `inbox`, `read` and `say --reply`.
- **Status:** build now, held. The wake routine and its token need the owner (D8).

### Step 10. HQ's own push
- **Do:** `hq_push_subscriptions` is written only by a `requireOwner()` action from the installed app. `services/push.ts` uses the existing `web-push` sender with a new HQ VAPID pair (`HQ_VAPID_PUBLIC`/`HQ_VAPID_PRIVATE`) and dedupes through `hq_notification_log`. Only COO-originated items and needs-you cards push. The words come from `wording.ts` ("Maya: one thing needs you tonight, the video."), and the links come from `hqUrl()`. HQ Settings has a "Turn on notifications" door, and an iPhone outside the installed app is told the one step (Share, then Add to Home Screen). **Fallback:** until an HQ subscription exists and has delivered once, `notifyOwner` keeps using LifeFlow's push (the legacy adapter) with HQ links, so cards never go quiet.
- **Files:** `src/hq/core/services/push.ts`, `src/hq/adapters/hq-native.ts`, `public/hq-sw.js`, `src/app/hq/settings/notifications/*`.
- **Tests:** integration with a fake sender: one send per key; quiet hours kept; the fallback until the first HQ delivery, then HQ only. A unit test checks the push words. e2e shows the install hint on iPhone Safari outside the installed app.
- **Status:** build now, held. The VAPID keys, installing on the iPhone and a test push need the owner.

### Step 11. The rest of the screens
- **Do:**
  - Work: Next, Working now, Waiting for you and Done today from missions, with See, Hold on and Stop.
  - Team: the constellation. He is in the middle joined to the COO, the heads ring around them, and their teams are small stars. It is seeded from `EMPLOYEES` until step 14, with names on Team and titles in the room.
  - The agent page: contract (the rules file summary), shift (shown only), scorecard (from step 18) and Talk / Message.
  - The card thread page.
  - Settings: keys, chat mapping, controls, budgets, notifications, Pause everything.
  - Videos (today's Marketing on the same services) and Training, both "Not measured yet" until a job reports. Videos are linked out, never stored in `hq_files`.
  - `files/[id]` and `key-seen` are moved with today's locked-down headers.
- **Files:** `src/app/hq/{work,team,cards,training,videos,settings,files,key-seen}/**`, `src/hq/ui/*`.
- **Tests:** e2e phone and laptop specs for each place (no overlap, dark mode); today's `hq-cards.spec`, `hq-desk.spec`, `hq-marketing*.spec` and `hq-live.spec` ported to the HQ host; the files route keeps its CSP sandbox, nosniff and private-cache headers.
- **Status:** build now, held.

### Step 12. A preview the owner can open
- **Do:** Previews never use a Neon branch of LifeFlow's database, because that would copy users' emails and password hashes and press on Neon's branch limit. Use a separate `headquarters_preview` database instead. `scripts/hq-preview-refresh.ts` refreshes it from a `pg_dump` of the HQ database only (before cutover, from the hq_* tables only), with the same `hq_app` grants. The preview gets a stable domain, `hq-preview.lifeflowweb.com`, because passkeys are bound to the domain. Only the HQ preview's environment has `HQ_DATABASE_URL` pointed there.
- **Files:** `scripts/hq-preview-refresh.ts`, `docs/hq/preview.md`.
- **Tests:** the refresh script's integration test copies only hq tables and refuses a source URL that has a `users` table.
- **Status:** needs the owner (Neon database, domain, Vercel preview env). Then the owner looks at Home and the room before cutover.

### Step 13. Cutover: milestone 1 is met
- **Do:**
  - `scripts/hq-move.ts` upserts every hq_* row by id into the HQ database. It keeps dropped, done and superseded rows; carries session ids as data; rewrites stored `/admin/...` links to HQ paths; and copies `hq_keys` hashes so today's `lfq_` keys keep working. It prints a count check per table. Dry-run it on the preview first.
  - In production, in a window the owner picks: freeze HQ writes for a few minutes (the report route answers 503 "back in a minute"; the hooks already ignore failures), copy, then deploy with the native adapters on. That means owner profile from `hq_owners`, push from step 10, audit into `hq_audit`, signals through `src/server/signals/hq-signals.ts` (in process, aggregate and scrubbed, wrapped untrusted, behind the same shape a later HTTP endpoint will have), and HQ rate limits.
  - `/api/hq/*` runs on the HQ database on both hosts, so agents, hooks and the HQ sync change nothing.
  - `logAdmin` stops writing HQ actions to `admin_actions`.
  - `purgeUnusedPreviews` moves from LifeFlow's notify cron to `/api/hq-cron/daily`. Its keep-list also covers anything messages and content reference.
  - In LifeFlow /admin: the Office, Work, Marketing and hq/* pages become redirect stubs to the HQ host, sent only after `requireAdmin()` and keeping the query string. `/admin` becomes a standard landing (AppToday plus doors to People and App). AdminNav loses Office, Work, Marketing, the HQ gear and the approvals badge, and gains one "Headquarters" link (a plain link, never an embed). The `hq`/`hq-look` classes leave the admin layout.
  - With D7, retire `components/hq` building pieces, `building.css`, the `.hq*` block in `globals.css` and `public/hq/office/*`.
  - The old tables stay frozen for 7 days. Switching back means flipping the adapter env.
- **Files:** `scripts/hq-move.ts`, `src/hq/adapters/*`, `src/server/signals/hq-signals.ts`, `src/app/api/cron/notify/route.ts`, `vercel.json` (HQ crons with `HQ_CRON_SECRET`), `src/app/admin/{layout,nav,page}.tsx`, `src/app/admin/redirects.ts`, the old `src/app/admin/hq/**` pages, `globals.css`, `public/hq/office/`.
- **Tests:**
  - Move-script integration: idempotent, counts match, links rewritten, keys still authenticate.
  - e2e: an outsider gets a 404 on old URLs; the owner is redirected; `/admin` shows no HQ data; `admin-one-place.spec` is updated.
  - The signals test proves no per-user field is ever returned.
  - `isolation-every-table.test.ts` no longer lists new HQ tables.
  - The full LifeFlow and HQ suites are green.
- **Status:** needs the owner: a yes on the release and the window, and the production env values.

### Step 14. Agents as data, and identity (milestone 2 starts)
- **Do:**
  - `hq_agents` is seeded by upsert from `EMPLOYEES`, with columns key, title, display_name, reports_to, rules_file, model, shift, scopes, monthly_budget, probation_tasks_left, status (probation, active, paused, revoked, retired), chat_session_id and hire_card_id. Every `z.enum(HQ_ROLES)` and `isHqRole` reads the rows (cached per request).
  - `hq_keys` gains `agent_key` and `scopes`. The actor comes from the key, never from the body: a body naming another role is refused and writes one `hq_breaches` row (warning, 4.2/7.1).
  - The scope matrix, one test per report type and scope:
    - `coo`: brief, decision activity, rewrite, link --start, cards for others, say as COO, push.
    - `team`: checkin, its own missions, approval new and revise, say, files.
    - `sync`: sessions only.
    - `gate`: review and merge log.
    - guest: check-in, live line, its own inbox, say to the COO only.
  - Session-to-agent bindings (`hq_chat_bindings`) come only from an HQ start (the session id Anthropic's API returned) or the owner's mapping in Team. Unbound sessions are guests.
  - Per-session tokens (`hqs_` prefix; LifeFlow's signals key, if it goes over HTTP later, uses `lfsig_`): an HQ-started session collects its token once from the inbox, within 10 minutes of HQ recording the start. It is never put in the prompt text, because transcripts can be read by other chats. A second claim for the same session revokes the token, refuses both and logs a breach. The CLI keeps it in `~/.claude/hq-session.json` and sends it as `X-HQ-Session`. Pause or revoke kills it. The standing COO and HQ sync chats pair once through "Make this the COO's chat" in Team.
  - The legacy shared key maps to the `team` scope, with a visible warning in Settings until the owner revokes it.
  - With D5, heads' cards arrive as `pending_coo` and the COO forwards them.
  - The hire, retire, access and new-spend-source card kinds, using the complete-card rule. A yes on hire creates the agent row, its private thread and its scopes.
- **Files:** `src/hq/core/agents/*`, `src/hq/core/rules/assert-allowed.ts`, `src/hq/core/hq/request.ts`, `src/app/api/hq/*`, `scripts/hq.ts`, `src/app/hq/team/**`, `src/app/hq/settings/keys/**`.
- **Tests:** the full matrix of types by scopes; spoofing a role or session is refused and logged; the token race; a hired test agent appears in the tree, room and scopes; a retired one is refused with its history kept; `hq-rounds.test.ts` (schedule against `docs/hq/round-prompts.md`) stays green.
- **Status:** build now, held. The owner makes the keys (with step-up), puts the `coo` key in a "LifeFlow COO" cloud environment and the `team` key in LifeFlow's, as network secrets for the HQ host, and answers D5.

### Step 15. Spend: budgets that stop (RULEBOOK 1)
- **Do:** Keys like `a:<agent>:<YYYY-MM>:<unit>` and `c:<YYYY-MM>:<unit>` go on `hq_reserve`, with units `runs`, `minutes`, `credits:<provider>`, and `micros` only where a price exists. The agent subject is HQ's own, so the app's admin bypass can't apply.
  - Every fire HQ controls (desk start, wake, rounds it starts) reserves one run first.
  - `hq.ts spend reserve|settle|release --key <idem>` comes before any paid connector call. The hold id is the idempotency key, so a retry never pays twice.
  - The `hq_spend` ledger stores numbers only, with cost null when unknown, never 0. Claude runs are counted in runs or minutes and labelled that way. Settlement from usage-sample deltas is marked estimated.
  - At 80%, warn the COO and the owner once (the ai-ceiling marker pattern). At 100%, auto-pause plus a breach row.
  - A purchase over the threshold needs a spend card.
  - Budgets are set in Settings with step-up and are never hard-coded.
- **Files:** `src/hq/core/rules/spend.ts`, `src/hq/core/services/fire.ts`, `src/app/api/hq/report/route.ts` (`spend` types), `scripts/hq.ts`, `src/app/hq/settings/budgets/**`.
- **Tests:** a reservation over the cap is refused with nothing changed; the same key never counts twice; an expired hold counts as used; 80% warns once; 100% pauses the agent. No real paid call in any test.
- **Status:** build now, held. Needs D6, plus provider-side caps (Higgsfield, GPU, Metricool) set by the owner as the real backstop.

### Step 16. Pause that holds (RULEBOOK 9)
- **Do:** `hq_pauses` has scope company, workflow or agent; reason; by (owner, COO or auto); and resumed_at, with one open row per scope. `assertAllowed` answers 423 with plain words to everything except check-ins, live pings and the "Sure, holding" ack. The inbox says `paused`, and the CLI exits non-zero on `mission --status doing`, `say` (other than the ack) and `spend reserve`. `fireRoutine` and desk starts refuse while paused. The guard hook described below enforces it on the agent side.
  - A company pause also stops rounds: the COO's round prompts check the pause first, and the HQ sync turns the round scheduled tasks off (`update_trigger enabled=false`) on its next pass and back on when resumed.
  - Auto-pause triggers: a budget at 100%, a hard-rule breach, or the third failure of the same mission.
  - Controls in his words: "Hold on, <title>", "Stop for tonight", "Pause everything". All are one tap. Resume after a critical or company pause needs step-up.
  - `.claude/hooks/hq-guard.sh` is a PreToolUse hook with no packages, like `hq-live.mjs`. It caches the pause state for 30 s and, while paused, blocks everything but reading and reporting. It calls `spend reserve` before paid MCP tools (`mcp__Higgsfield__generate_*`, `gpu_rent`, `gpu_job_start`, `gpu_rental_*`, publish and deploy tools, Metricool `createScheduledPost`) and blocks with exit 2 when refused. It refuses `git push` to main, force pushes and `reset --hard` on shared branches. It runs only in hook-enabled chats; the server checks cover the rest.
- **Files:** `src/hq/core/rules/pause.ts`, `src/app/api/hq/*`, `src/app/hq/**` controls, `scripts/hq.ts`, `scripts/hq-guard.mjs`, `.claude/hooks/hq-guard.sh`, `.claude/settings.json`, `docs/hq/round-prompts.md`, the HQ sync prompt.
- **Tests:** a paused agent is refused at its next call with its state kept; a company pause refuses every agent; resume works; the guard hook's unit tests run on sample hook JSON (paused, paid tool refused, push to main, force push); e2e shows the one-tap control and the "Sure, holding" reply.
- **Status:** build now, held. The settings.json hook change is a code-running change, and the HQ sync prompt edit is the owner's scheduled task, so both need his yes.

### Step 17. Archive, not delete, and the bulk guard (RULEBOOK 2)
- **Do:** The agent API has no delete. Removal sets `archived_at`, and `removeChat` archives. Rows are purged 30 days later only on an owner card. Any agent write over the bulk threshold (import, batched mission updates) needs the id of an approved bulk card, checked by the service.
- **Files:** `src/hq/core/rules/archive.ts`, `bulk.ts`, `src/hq/core/services/*`.
- **Tests:** a delete becomes an archive; a bulk import without a card is refused; with an approved card it runs once; the purge keeps anything a card, message or content row references.
- **Status:** build now, held.

### Step 18. Consequence log, audit and scorecards (RULEBOOK ladder)
- **Do:** Every refusal above goes through one `recordBreach()`, which applies the ladder from history: warning, then pause, then revoke, then retire. A critical breach pauses at once and opens a card. The COO can revoke for a minor breach. Every owner action and agent write lands in `hq_audit`. The scorecard is computed from records only: missions done, reopened, breaches, spend against budget, verified by others (`hq_reviews`), and simpler asks. Probation narrows scopes until `probation_tasks_left` is 0. The COO's monthly review becomes a mission.
- **Files:** `src/hq/core/rules/ladder.ts`, `scorecard.ts`, `src/app/hq/team/[agent]/page.tsx`.
- **Tests:** unit tests of the ladder; integration tests that each trigger writes one row and pauses correctly; a table-driven test that every action in `src/app/hq/actions.ts` writes one audit row.
- **Status:** build now, held.

### Step 19. The merge gate (milestone 5, prepared)
- **Do:** `.github/workflows/merge-gate.yml` merges a PR labelled small-fix only when all of these hold:
  - `check` and `desktop-e2e` are green;
  - HQ holds an `hq_reviews` row from a different bound agent at the same head sha, read with the `gate` key;
  - the small-fix classifier passes: under 200 changed lines; nothing in `drizzle/`, `drizzle-hq/`, `schema.ts`, `server/auth`, `services/finance`, billing, onboarding or age paths, `.claude/` or `.github/`; no added `.skip`, `.only` or `fixme`; no deleted tests;
  - HQ is not paused.

  Every merge is logged to `hq_audit`. Anything else becomes a card. `docs/team.md` and `docs/hq/round-prompts.md` change in the same push to "open a PR, the gate merges". Honest limit: all agents push as one GitHub identity, so independence rests on HQ's review and binding records.
- **Files:** `.github/workflows/merge-gate.yml`, `scripts/merge-gate/classify.ts`, `tests/unit/merge-gate.test.ts`, `src/app/api/hq/report/route.ts` (`review`), `docs/team.md`, `docs/hq/round-prompts.md`.
- **Tests:** classifier fixtures (schema, auth, money and minors paths, size, `.skip`/`.only`, deleted tests all refused); the gate against a fake GitHub API never merges without a different reviewer and a matching sha; a dry run on a test PR.
- **Status:** build now, held. The owner turns on the main ruleset (required checks, no force push, gate-only bypass) and installs the gate app only once this works, or the night rounds stall.

### Step 20. Retire the old tables and update the docs
- **Do:** After the 7 quiet days and a card, a LifeFlow migration (next number, `when` after the newest, `IF EXISTS`) drops the frozen hq_* tables. It is the one reviewed exception in the DROP guard. Delete the legacy adapter. Update the CLAUDE.md "LifeFlow HQ" section, add addenda to ADRs 0024 to 0030, update `docs/hq/company.md` and the role files (`say`, `read`, `inbox`, the writing rules, spend and pause), and update the PLAN section and change log. Run the code-review and security-auditor pass.
- **Status:** needs the owner's yes (destructive).

### Step 21. Optional: lift to its own deploy (option B), on the owner's word
- **Do:** `git mv src/app/hq` to `apps/hq/src/app` (dropping the prefix), `src/app/api/hq*` to `apps/hq`, `src/hq/core` to `packages/hq-core`, and the allowed imports to `packages/ui`. Set up npm workspaces, the root tsconfig exclude, per-app vitest and playwright, a second Vercel project rooted at `apps/hq` with an Ignored Build Step on both projects, and a guard that HQ's deploy never runs LifeFlow's `deploy-db.ts`. Signals switch to HTTP (`GET /api/signals`, `lfsig_` key, aggregate only). The HQ host's network secret goes in the cloud environments, and the old host answers 308 for 30 days. The data and `HQ_DATABASE_URL` stay the same.
- **Status:** needs the owner (Vercel project, cloud network secrets).

---

## Where each rulebook rule is enforced
| Rule | Enforced by | Step |
| --- | --- | --- |
| 1.1 to 1.2 budgets, metered before | `hq_reserve` before every fire and paid connector; the guard hook; provider caps | 15, 16 |
| 1.3 new spend source, 1.4 over threshold | card kinds new-spend-source and spend; step-up on yes | 14, 15 |
| 1.5 never pay twice | the hold id as idempotency key | 15 |
| 2.1 archive not delete | no delete path; DB grants; DROP guard test | 4, 17 |
| 2.2 bulk changes | approved bulk card id required | 17 |
| 3.1, 3.2, 3.5 code | merge gate, ruleset, guard hook | 16, 19 |
| 3.3 no skipped tests | classifier refuses added `.skip`/`.only` and deleted tests | 19 |
| 4.1, 4.2 decisions | no agent can decide a card; actor bound to key; claims refused and logged | 14 |
| 5.3 no self-verify | `hq_reviews` from a different agent | 18, 19 |
| 6.x outside content | quote and untrusted fields; text-only rendering; quarantine report pauses | 7, 16 |
| 7.1 least access | scope matrix per key, binding and token | 14 |
| 7.2 secrets | proxy-injected keys; env wall; hashed tokens | 3, 14 |
| 7.3 no user data | separate database and role; aggregate signals | 4, 13 |
| 8.1 reports to the COO | scopes; `pending_coo` (D5) | 14 |
| 9.1 to 9.3 pause | `hq_pauses` in every write, fire and the guard hook; rounds turned off | 16 |
| Ladder, scorecard | `recordBreach`, append-only `hq_breaches` and `hq_audit` | 18 |

Until steps 14 to 18 are live, the rulebook's own rule holds: no agent runs unattended on new powers. Today's switches (autonomous, round switches, `creditBudget`) are advisory and stop nothing. Settings will say so plainly until step 16 ships.

## How messages move
- **Agent to room.** `hq.ts say` posts to the report route. The server binds the actor to the key, binding and token, then checks scope, pause and status, runs `checkVoice` and the scrub, and stores the message as shown or held. The room renders it as text, or as a voice note read by the phone.
- **Records to room.** Cards, briefs and missions become first-person bubbles from fixed templates, only from real records, with no AI.
- **Owner to agent.** A `requireOwner()` action stores his words as typed, or dictated on the device. Agents read them from the inbox at their next wake. With the wake routine (D8), the COO is woken within about a minute by a fire carrying only an id and a pin. The room says truthfully when he'll hear back.

## Owner actions, in order
1. Cards D1 and D2 (step 0); D3 (steps 2 and 6); D4 (step 7); D7 (step 13); D5 and D6 when steps 14 and 15 are ready; D8 for the wake routine.
2. The name and address (e.g. `hq.lifeflowweb.com`, plus `hq-preview.lifeflowweb.com`), added to the existing Vercel project with DNS records.
3. Neon: a `headquarters` database and a `headquarters_preview` database. Use a separate Neon project if the plan allows, which also gives separate compute; otherwise the same project with branching off for them. Create the non-superuser roles `hq_migrate` and `hq_app` (CONNECTION LIMIT 10, statement_timeout 5s). Passwords go only into Vercel, never into a chat.
4. Vercel env for HQ: `HQ_DATABASE_URL`, `HQ_MIGRATE_DATABASE_URL`, `HQ_APP_URL`, `HQ_OWNER_EMAIL`, `HQ_VAPID_PUBLIC`/`HQ_VAPID_PRIVATE`, `HQ_CRON_SECRET`, `HQ_ENROLL_SECRET`, and `HQ_DESK_FIRE_URL`/`TOKEN` and `HQ_ROOM_FIRE_URL`/`TOKEN` (moved or added).
5. On his phone: enroll the passkey through LifeFlow /admin, save the backup codes, add Headquarters to the Home Screen, turn on notifications, and confirm a test push arrives apart from LifeFlow's. Then a second passkey on the laptop.
6. Claude: the "HQ room reply" routine bound to the COO's chat with an API trigger; a "LifeFlow COO" cloud environment; and the `coo`, `team` and `sync` keys as network secrets for the HQ host. Only he can set network secrets.
7. Provider-side spending caps (Higgsfield, GPU rentals, Metricool).
8. The cutover window (step 13), the old-table drop (step 20), and every production deploy.
9. GitHub: the main ruleset and the gate app, once step 19 works.

## Risks we carry knowingly
- **Shared deploy until step 21.** Both test suites run on every change.
- **Same process, with LifeFlow's secrets in its env.** The walls are tests, not a sandbox. Data stays protected because HQ connects only as `hq_app` to its own database.
- **Coarse identity.** Until per-session tokens (step 14), chats in one cloud environment share a key and can pose as each other, but never as the COO or the sync.
- **The wake path is unverified.** The routines `/fire` endpoint is a research preview. Without it, replies wait for the COO's next pass, up to about 2 hours by day, and the room says so.
- **Spend has no dollar figure per agent for Claude work.** Budgets are in runs, minutes or credits, and settlement is estimated when runs overlap.
- **Device voice varies.** iOS dictation in an installed web app can be missing, so the keyboard fallback must always work. Dictation audio goes to Apple or Google under their terms. Settings says so.
- **Lock-out.** Losing every passkey and the backup codes leaves only the LifeFlow admin enrollment path, so step 2's recovery must be tested.
