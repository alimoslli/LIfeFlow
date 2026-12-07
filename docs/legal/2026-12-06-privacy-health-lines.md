# Privacy page: Apple Health lines for App Review 5.1.3 (DRAFT, held for the owner's yes)

Branch `claude/privacy-health-lines`. Not shipped. Legal text: needs the owner's yes and a legal read before it merges.
File changed: `src/app/(legal)/privacy/page.tsx` (three places). The page's existing "LifeFlow" naming is kept; the rename is a separate job.

## What changed (before and after)

### 1. "Information you give us" list, Apple Health bullet

Before:

> Apple Health: if you set up the LifeFlow shortcut on your iPhone, it sends the health measurements you choose (for example steps, sleep, active energy, heart rate and weight) to your LifeFlow account. Health data is sensitive, and we treat it that way: it is used only to show you your own health information and to answer your own questions about it.

After:

> Apple Health: we read Apple Health data only if you connect it, for example by setting up the LifeFlow shortcut on your iPhone, and only the health measurements you choose (for example steps, sleep, active energy, heart rate and weight). It is stored in your LifeFlow account on our servers, not in iCloud, and it is deleted with your account. Health data is sensitive, and we treat it that way: it is used only to show you your own health information and to answer your own questions about it, and it is never used for advertising or marketing and never sold.

Answers: 5.1.3 (i) (health data not used for advertising, marketing or data mining beyond the app's function), 5.1.3 (ii) (not stored in iCloud), 5.1.2 (use disclosed; only after the person connects it).

### 2. Section 3 "Your skyling (the AI)", new paragraph after the OpenAI paragraph

Before: none (the section only said "if you ask about them, your email, calendar or health data").

After (new):

> Your Apple Health data is sent to OpenAI only when your skyling needs it to answer you: when you ask about your health, sleep, steps or exercise, or tell your skyling you are tired, stressed or overwhelmed and it looks at your health numbers to help. Then the measurements it needs for that answer (for example the last few days of steps, sleep, active energy, exercise, resting heart rate, weight, distance and mindful minutes) are sent to write the reply. They are not sent at any other time, such as in the background, in notifications or in the insights shown on your sky, and they are not used for advertising or marketing, not sold, and not used to train any model.

Answers: 5.1.3 (i), 5.1.2 (sharing with a named third party, OpenAI, and why). The section's existing plain statement that the skyling is an AI (heading "Your skyling (the AI)") is untouched.

### 3. Section 2 uses, the "We do not sell or rent" paragraph

Added sentence: "We never use Apple Health data for advertising or marketing, and we never sell it or give it to advertisers, data brokers or information resellers." The paragraph already said no sale, no targeted ads, no training on health data.

Answers: 5.1.3 (i) and the no-advertisers/data-brokers expectation. Health data IS shared with OpenAI as a processor (para 2), so this sentence deliberately says "advertisers, data brokers or information resellers" and not "never shared".

## Code evidence

| Claim | Evidence |
|---|---|
| Read only if the person connects it | Data arrives only at `src/app/api/apple-health/ingest/route.ts:46` (`ingestHealth`) with a personal key the person creates (`src/server/services/health.ts:75-109`, `healthTokens`, revocable at `:93`). Native branch: `NativeHealthPlugin.swift:43-46` asks HealthKit read permission only (`toShare: []`), and syncs only with a saved key (`:178`). |
| Stored in our account, deleted with the account | `healthSamples` and `healthTokens` have `userId: userRef()` and `ownerPolicy()` (`src/server/db/schema.ts:1765-1792`). I did not run a deletion test: see Unproven. |
| Not used for ads or marketing, not sold | No code path exports health rows. Only readers: `services/health.ts`, `jarvis/tools/health.ts`, `services/insight-facts.ts:186`, `services/day-clock.ts:90`, the habits and integrations pages. No ad or analytics code touches them. |
| Not in iCloud | Server side is Postgres only. App side: see "iCloud" below. |
| Sent to the AI provider to answer | The only route to the model is the tool `get_health_summary` (`src/server/jarvis/tools/health.ts:7-19`); its result goes into that turn's context. Voice goes through the same `executeToolCall` gate. No health data is put in `buildContext` (`prompt.ts`, `memory-retrieval.ts`, `voice.ts` hold only wording rules, no data). |
| Not sent in the background, notifications or insights | `healthSummary` is called by `insight-facts.ts:186` and `day-clock.ts:90`, which are our own code (insight clouds, the sky) and call no model. Proactive messages are detectors with fixed wording. |
| OpenAI response storage off, no training | Existing privacy text (section 3), unchanged. |

## Where the code does NOT match the simplest version of the required wording (flag)

The brief said "only when they ask their skyling about their health". The code sends health data in more cases:

1. **The wellbeing skill** (`skills/wellbeing-check-in/SKILL.md:7`, generated into `src/server/jarvis/skills/index.generated.ts` near line 2093) lists `get_health_summary`. A message like "I'm so overwhelmed", "exhausted", "burning out", "can't cope" or "tired" matches its triggers, and `selectToolGroups` adds the group of every matched skill's tools (`src/server/jarvis/tool-select.ts:68`). The model MAY then call it, and the result goes to OpenAI, with no question about health asked. The draft says so ("tell your skyling you are tired, stressed or overwhelmed").
2. **Photos or files attached** load every tool group (`tool-select.ts:63-64`), so the health tool is available on any turn with an attachment; it is called only if the model decides to.
3. **The model's own choice** (`load_tools` escape hatch) can also load it.
4. So "never sent when you haven't asked" (the sentence in `docs/native-app-plan.md` on `ios/native-health-widget`) is NOT strictly true and should not be used as written. The true bound is "only when your skyling needs it to answer you".

Suggested mission (not done here): drop `get_health_summary` from `wellbeing-check-in`, after which the page can say "only when you ask about your health". That is a product change and needs the owner's yes.

## iCloud (native branch `ios/native-health-widget`)

- `ios/App/App/App.entitlements`: aps-environment, associated-domains, `com.apple.developer.healthkit`, `application-groups` (`group.com.skylingsapp.app`). No `com.apple.developer.icloud-*`, no CloudKit, no ubiquity container, no clinical-records access. The widget's entitlements hold only the App Group.
- A grep for iCloud and CloudKit in `ios/`, `package.json` and `capacitor.config.ts` on that branch finds nothing.
- The key lives in the Keychain "this device, after first unlock" (`NativeHealthPlugin.swift:11`, `:260`); sends use an ephemeral URLSession, nothing cached (`:242`).
- So the app itself writes nothing to iCloud. That is about our code: a device's own iCloud Backup, and Apple Health's own sync, are the person's Apple settings. The page says "not in iCloud" about what we store.

## Unproven / for the owner

- Needs a legal read (health data, Apple 5.1.3, state health-privacy laws). Nothing here is legal advice.
- "Deleted with your account": the tables are user-scoped with row-level security, but I did not run a deletion test for `health_samples` and `health_tokens`. Worth a short test before this ships.
- "Not in iCloud" depends on the native app keeping no iCloud or CloudKit entitlement. Re-check at each native build. An iOS Shortcut runs in the person's Apple account, outside our control.
- The page names only the shortcut as the way to connect. The in-app native connection is not on main. When it ships, add "or by connecting Apple Health in the app" and list its measurements (native plan: steps, sleep, active energy, exercise minutes, distance, resting heart rate, weight, mindful minutes).
- The new paragraph says "the last few days". The tool takes 1 to 90 days, default 7 (`tools/health.ts:12`). If the owner wants a hard limit stated, say "up to 90 days".
- App Store Connect's privacy answers and `PrivacyInfo.xcprivacy` (Health, linked, not tracking) should match; unchanged here.
- The changed lines use "LifeFlow" three times because the page does; the rename job should sweep them.

## FINAL TEXT (owner's decision 2026-12-06: behaviour stays as it is, say it truthfully)

This section replaces the "After" texts above. The new lines do not name the app. Unchanged: the "We do not sell or rent" sentence in section 2 (it never names the app).
Health data reaches the model only through the `get_health_summary` tool; `tests/unit/health-to-model-guard.test.ts` keeps it that way.

### Information list, Apple Health bullet (before: see "Before" in 1)

> Apple Health: your skyling reads Apple Health data only if you connect it, for example with the shortcut on your iPhone, and only the health measurements you choose (for example steps, sleep, active energy, heart rate and weight). It is stored on our servers, not in iCloud, and it is deleted with your account. It is used to show you your own health information and to help you, and it is never used for advertising or marketing and never sold. You can disconnect at any time.

### Section 3, Apple Health paragraph (before: none)

Built on the agreed sentence (docs/store/app-store.md section 8), word for word, then extras:

> When your skyling needs your health numbers to help you, it looks them up and sends them to the AI service that powers it, only to write that answer. They are never used for advertising, never sold, and never used to train any model. For example, it may look at your steps or sleep when you say you are tired or ask about your sleep. That AI service is OpenAI. What is sent is a summary of your recent measurements: the latest value, the average and the daily totals for the days in question (steps, sleep, active energy, exercise, resting heart rate, weight, distance and mindful minutes, and anything you logged by hand). Apple Health is read only if you connect it, it is not stored in iCloud, and you can disconnect it at any time.

### The two cards (wording only; the agreed sentence word for word, plus a short extra)

> Connect Apple Health card (iPhone app): "Skylings reads your steps, sleep, active energy, exercise, distance, resting heart rate, weight and mindful minutes. You choose which in the next step. Read only if you connect it. When your skyling needs your health numbers to help you, it looks them up and sends them to the AI service that powers it, only to write that answer. They are never used for advertising, never sold, and never used to train any model. Not stored in iCloud, and you can disconnect any time."
>
> Settings > Integrations > Apple Health card: "A daily Shortcut on your iPhone sends the numbers you pick. When your skyling needs your health numbers to help you, it looks them up and sends them to the AI service that powers it, only to write that answer. They are never used for advertising, never sold, and never used to train any model. Not stored in iCloud, and you can disconnect any time (revoke the key)."

## Gate fix (COO, 2026-12-06)
"Only the measurements that answer needs are sent" was not true: `get_health_summary` (src/server/jarvis/tools/health.ts) returns every recorded metric (latest value, average and daily series) for the asked period, 7 days by default and up to 90. The page now says what is sent: "That AI service is OpenAI. What is sent is a summary of your recent measurements: the latest value, the average and the daily totals for the days in question (steps, sleep, active energy, exercise, resting heart rate, weight, distance and mindful minutes, and anything you logged by hand)."

"Never used to train any model" was checked against our own learned per-person models (ADR 0023). None reads Health data: the only readers of the health service or its tables are the health service itself, the get_health_summary tool, Today's facts (`insight-facts.ts`, `cloud-facts.ts`, `day-clock.ts`, our own code, no model), the data export and the native push key cleanup; the planner (`services/planner/`) reads none. The guard test now also fails if anything under `services/planner/`, or any service file named for learning, imports the health service or reads the health tables.
