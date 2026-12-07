# Skylings on the App Store

Owner: the **LF App Store** chat (role created by the owner, 2026-12-06; reports to the COO). This file holds the store listing draft, the path to TestFlight, and the review checklist with evidence. Build steps live in `docs/ios-build.md`; the native plan in `docs/native-app-plan.md`.

Nothing here is submitted, released, priced or sent to outside testers without the owner's yes through the COO.

## 1. The store name (needs the owner's yes)

"Skylings" alone is taken on the App Store. The name under the icon stays **Skylings** either way (`IOS_APP_NAME` in `src/lib/ios-app.ts` sets `CFBundleDisplayName`); only the store listing name needs an addition.

**How Apple's search reads a listing** (Apple, guideline 2.3.7 and App Store Connect help): the name (30 characters), the subtitle (30) and the keywords field (100, commas, no spaces) are searched as one set of words, so words combine across fields ("Student Planner" in the name + "schedule" in the subtitle is found for "student schedule"). A word used twice counts once, so the keywords field must not repeat the name or subtitle. Rule 2.3.7 also forbids other apps' names, trademarks (so no "Canvas" or "Notion"), prices and words that aren't true of the app.

**What students search** (sources below): the student apps that rank all lead with the same few words in the name: *School Planner* (My Study Life, School Planner & Timetable, Classify, Schooly), *Student Planner* (myHomework, UniPlan, My Student Planner), and *timetable / class schedule* next. "class schedule" alone has about 450 competing apps (AppGoblin), so it is searched but crowded. None of the big ones mention work shifts or money in their name or subtitle, which is our open space.

**Not measured yet:** real popularity numbers. Apple's free Search Ads keyword popularity score needs the owner's own account (searchads.apple.com, Advanced, start a campaign draft, type keywords; it shows a 5 to 100 score and costs nothing as long as the campaign is never started). Until then the proposal rests on what the ranking apps use.

**Proposal (recommended A):**

| | Name (≤30) | Subtitle (≤30) |
|---|---|---|
| **A** | `Skylings: Student Planner` (25) | `Class schedule, shifts, budget` (30) |
| B | `Skylings: School Planner` (24) | `Classes, shifts and money` (25) |
| C | `Skylings: Planner for Students` (30) | `Class schedule, shifts, budget` (30) |

Keywords field for A (99 characters, no word repeated from the name or subtitle):
`homework,timetable,school,college,calendar,assignment,study,todo,organizer,agenda,exam,work,tracker`

Why A: "student planner" is the phrase both high school and college students type, it leaves "school" free for the keywords field (so "school planner" is still found), and the subtitle fills all 30 characters with three searched words ("class schedule", "budget") plus "shifts", which says what no other planner says. Marketing never leads with "AI", so it is left out on purpose.

**The record exists as "Skylings Ai"** (owner, 2026-12-06; iOS 1.0, Prepare for Submission). That is the working name until he decides; it can change any time before the first submission. If "AI" stays, write it **"AI"**, never "Ai" (Apple shows the name exactly as typed, and "Ai" reads as a typo).

**"AI" in the name against "Student Planner": for the owner to decide before submission.**

| | "Skylings AI" (or "Skylings: AI Planner") | "Skylings: Student Planner" |
|---|---|---|
| Search it gains | "AI" is now a common search word and appears in many top listings' metadata (MobileAction 2026 ASO report); "AI planner" and "AI study planner" are searched. With "Planner" beside it, the listing is found for "AI planner" as well | "student planner" and "school planner" are the phrases the ranking student apps all use; "planner" alone scores about 72 to 75 popularity with 3,500 to 8,800 competing apps (AppGoblin snapshots) |
| What it says | Says how it works, not who it's for or what it does; "Skylings AI" alone matches no planner search | Says who it's for and what it is in two words |
| Our rules | **Conflicts** with the product rule "Marketing never leads with AI" (CLAUDE.md, Product rules) and the north star "not another AI assistant" (ADR 0033). The store name is our most visible piece of marketing | Fits the rules |
| Crowding | Crowded with AI chat and AI planner apps, where we would look like one more of them | Crowded too, but no other student planner names shifts or money |

**My recommendation:** keep AI out of the name and subtitle. If he wants the search, put `ai` in the keywords field instead (it costs 3 of 100 characters, for example in place of `tracker`). Apple's search still finds the app for "AI planner", nothing on the listing leads with AI, and our rule holds. Whatever he decides, check it in his free Search Ads keyword tool first ("AI planner", "student planner", "school planner").

Sources added: [MobileAction 2026 ASO report](https://www.mobileaction.co/report/2026-aso-report/executive-summary/), [AppGoblin, School Planner AI](https://appgoblin.info/apps/1550832786/keywords).

**Don't wait on this for TestFlight.** The App Store Connect record can be created now under a working name (A) and renamed any time before the first review submission. TestFlight does not show the store name to internal testers.

Sources: [AppGoblin, UniPlan keywords](https://appgoblin.info/apps/1523085260/keywords), [AppGoblin, School Planner Class Schedule](https://appgoblin.info/apps/1603039692/keywords/discovery), [My Study Life on the App Store](https://apps.apple.com/us/app/-/id910639339), [School Planner & Timetable](https://apps.apple.com/us/app/id6474174333), [myHomework](https://apps.apple.com/app/myhomework/id303490844), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/).

## 2. App Store Connect "New App" form

- Platforms: **iOS** only (Mac comes later on the same listing).
- Name: created by the owner as `Skylings Ai`, a working name (write it "AI" if it stays; renameable before the first submission).
- Primary language: **English (U.S.)**.
- Bundle ID: **Skylings - com.skylingsapp.app** (not the widget's ID).
- SKU: `skylings-ios`.
- User access: **Full Access**.

## 3. Path to the owner's iPhone

1. **Build 1 stays on the owner's phone as the test build** (passed all 13 retest checks, 2026-12-07). No TestFlight upload of build 1 (owner, 2026-12-07: "I'll upload the TestFlight app once we do those changes ... I don't want to ... change the actual app on them"). The first TestFlight build is **build 2**, after the domain flip and the rename are live and he has retested it on his phone (`ios/build-2-domain`, held).
2. **Fix round** from what the device checklist finds, then a new build.
3. **First review submission** only after the device checklist passes, the support and privacy pages are live, and the legal read is done (rule 4.2 is met by push, Health and the widget).

## 4. Review checklist (with evidence)

| # | Item | Status | Evidence / next |
|---|---|---|---|
| 1 | Apple Developer account, Team ID `3PMK69C5D6` | Done | COO, 2026-12-06 |
| 2 | App ID `com.skylingsapp.app` with capabilities | Registered; ticks to confirm with the owner | Needed: App Groups, Associated Domains, HealthKit, Push Notifications, Sign In with Apple; optional Time Sensitive, App Attest, Declared Age Range, Data Protection |
| 3 | Widget App ID `com.skylingsapp.app.widget` (App Groups) | Registered | Confirm the group is attached (Configure) on both IDs |
| 4 | App Group `group.com.skylingsapp.app` on both IDs | To confirm | Owner clicks Configure on each ID |
| 5 | `APPLE_TEAM_ID` on Vercel, AASA live | Done on lifeflowweb.com | 2026-12-06 after the deploy: `lifeflowweb.com/.well-known/apple-app-site-association` answers 200 `application/json`. skylingsapp.com still redirects until its DNS move (part of the rename) |
| 6 | App Store Connect record | Done (working name) | Created 2026-12-06 as "Skylings Ai", iOS 1.0, Prepare for Submission; final name is the owner's call before submission |
| 7 | Build 1 on TestFlight | Not started | Owner's Mac, `docs/ios-build.md` |
| 8 | APNs key (.p8) | Not started | Owner makes it at developer.apple.com › Keys; it reaches Vercel only through the secure credential form, never chat. Settings: `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`, `APNS_BUNDLE_ID` |
| 9 | Rule 4.2 (more than a website) | Waits on build 2 | Push + Apple Health + widget |
| 10 | App Privacy answers = `PrivacyInfo.xcprivacy` | Draft in `docs/ios-build.md` | Add the health-to-AI disclosure (below) on the privacy page and in review notes |
| 11 | Rule 5.1.3 (health data) | Wording agreed (owner, 2026-12-06); legal read before submission | One wording in section 8: privacy page and Health card (LF Main), purpose string (`ios/health-wording`), review notes, App Privacy answer |
| 12 | Rule 5.1.1(ix) (finance/health apps "should be submitted by a legal entity") | **Open risk** | The LLC isn't formed; the account is an individual's. Legal read before the first submission; options: form the LLC and move the account to an organization first, or submit as an individual and accept the risk |
| 13 | Sign in with Apple offered beside Google | Built | ADR 0011 |
| 14 | Account deletion inside the app | Built | Settings › Privacy & data |
| 15 | In-app purchase ($13.99, students $8.99) | Waits for the owner's go | Web checkout is already hidden inside the app (`LifeFlowApp` user agent); until IAP exists the app sells nothing |
| 16 | Age rating, category (Productivity or Education), screenshots (6.9"), description, support URL `support@skylingsapp.com`, privacy URL | Not started | Drafts come with build 2 |
| 17 | Demo account + review notes (Plaid sandbox, microphone, Health) | Not started | Demo data only via `scripts/seed-demo.ts` |
| 18 | The rename (domain, sign-in providers, email, passkeys) | One planned job, not piecemeal | App loads `CAP_SERVER_URL` = lifeflowweb.com until skylingsapp.com's DNS is set |

**App Review readiness audit (COO, 2026-12-07, read-only, Apple's guidelines read that day).** Already passing: Sign in with Apple offered first, in-app deletion that revokes Apple tokens, nothing sold inside the app, AI behind an explicit Allow, the privacy manifest matching the drafted answers. Open:
1. **5.1.1(ix), the most likely rejection** (row 12): bank and health apps "should be submitted by a legal entity". Owner's call, through the COO: form the LLC and convert to an Organization account, or submit as an individual and accept the risk.
2. **4.2** (row 9): push, the widget and Health must be proven on a **TestFlight** build before submitting, not only on build 1 from Xcode.
3. **2.1 review setup** (row 17): a demo account the reviewer can't delete (LF Main is adding the guard); review notes saying the demo bank is already linked through Plaid's sandbox, so no real bank is needed; **no domain flip while a review is open**.
4. **3.1.1 trap** (row 15): keep Stripe unconfigured in production during review. With it on, the Pro checks steer to a hidden Plan page ("Upgrade in Settings › Plan").
5. **Still to read before submission (LF App Store):** Apple's HealthKit page, the privacy manifest page and the in-app purchase page; nothing was checked on a phone. Note anything new here.

## 5. Listing drafts (owner's look before anything is typed into App Store Connect)

**Promotional text (170):** Your classes, shifts, assignments and money on one sky. Your skyling notices what's coming and helps you sort it before it turns into a crunch.

**Description:**
> Skylings puts your week on one sky: classes, work shifts, due dates, bills and the money you have right now. Connect what you already use and it fills itself in.
>
> - See today at a glance: what's next, what's due tonight, and whether work is on.
> - Connect Canvas, Google Calendar and Gmail, Outlook and Teams, and your bank. Or snap a picture of your schedule.
> - Ask your skyling in one sentence: "Add my shift Saturday 9 to 5", "What's due this week?", "Can I afford concert tickets this weekend?"
> - Gentle notifications that name the clash and offer the fix.
> - Earn stars for classes, shifts and to-dos, and watch your skyling's cloud grow.
> - Apple Health, if you want it, so your plan fits how you slept.
>
> Your data stays yours: no ads, never sold, and you can delete your account in the app at any time.

(No price, trial or "AI" lead, per the rules. The Apple Health and widget lines stay only if they pass the device checklist.)

**Category:** Productivity (primary), Education (secondary).
**URLs:** privacy `https://lifeflowweb.com/privacy` (200). Support URL: `https://lifeflowweb.com/support` (public, 200 since 2026-12-06; `skylingsapp.com/support` after the rename). Marketing: `https://lifeflowweb.com`.
**Copyright:** "2026 LifeFlow" (the LLC's legal name replaces it once formed).

**Age rating answers (draft):** no violence, sexual content, profanity, drugs, gambling or horror: all "None". Unrestricted web access: **No** (the app opens only our own site and the bank/sign-in pages). User-generated content shared with others: No. Medical/treatment information: No (the skyling never diagnoses). Expected result: 4+. Our own Terms say 13 and older, enforced in the app (birthday at setup, under-13 lock).

**Review notes (draft):** "Skylings plans a student's week: classes, shifts, due dates and money. Demo account: [email] / [password] (pre-filled with demo data, bank in Plaid sandbox). The microphone is used only when you start a voice chat with your skyling; the camera and photos only when you choose a picture of a schedule or receipt. Apple Health is read-only and only after the person connects it; when the skyling needs those health numbers to help, it looks them up and sends them to the AI service that powers it only to write that answer (never for advertising or training). Subscriptions are not sold in this version." The demo login is made by `scripts/seed-demo.ts`; the password goes into App Store Connect only, never into this file.

**Screenshots:** 6.9" iPhone (1320 × 2868), 3 to 10. Taken from the real app on the demo account once the device checklist passes, so they show push, Health and the widget. Planned frames: Today's sky, the week as a line, asking the skyling, Money's Available now, School, the widget.

## 6. What the app still needs before review (missions for the COO; no code changed here)

1. **Done 2026-12-06:** public support page live at `/support`. (Was: Apple requires a Support URL with a way to reach us; `/support` redirects to sign-in today. Needs a small public page (`support@skylingsapp.com`, account deletion steps, the privacy link).)
2. **The privacy page** must name the app and add the Apple Health lines and the health-to-AI sentence (rule 5.1.3; held change on `ios/native-health-widget`'s notes). It says "LifeFlow" 60 times today; best done with the rename job.
3. **`ios/ExportOptions.plist`** is referenced in `docs/ios-build.md` but doesn't exist. Not needed for the Organizer route (the one we'll use); I'll add it through the gate only if the command-line route is ever wanted.
4. **iOS compile check on main.** The workflow ran only on `ios/*` branches; a manual run on main passed on 2026-12-06 ([run](https://github.com/alimoslli/LIfeFlow/actions/runs/47696738971)). `ios/ci-on-main` adds `ios-main.yml` so main is checked whenever the native app changes (through the COO's gate).

## 7. The Mac

- **Fastest:** the iPhone app runs on Apple silicon Macs as "Designed for iPhone" with no extra build; App Store Connect › Pricing and Availability › "iPhone and iPad Apps on Apple Silicon Macs". **Recommend turning it off for the first review**, so a Mac-only problem can't hold up the iPhone approval, then turning it on once accepted and tested on his Mac.
- **The real Mac version** the owner wants (widgets, the live skyling) is a Mac build on the same listing. Two routes, decided later: Mac Catalyst from this Xcode project (same bundle, same listing, widgets work), or the existing `desktop/` build (separate app, separate listing unless set up for universal purchase). Recommendation: Catalyst, after iPhone acceptance.

## 8. Apple Health: one wording everywhere (owner's decision, 2026-12-06)

What happens: the skyling looks up the person's connected Health numbers when it needs them to help (not only on a direct health question), through the `get_health_summary` tool only (never the prompt), and they go to the AI provider only to write that answer.

**The core sentence** (privacy page, Connect Apple Health card, review notes; LF Main ships the page and the card):
> When your skyling needs your health numbers to help you, it looks them up and sends them to the AI service that powers it, only to write that answer. They are never used for advertising, never sold, and never used to train any model.

**Purpose string** (`NSHealthShareUsageDescription`, `ios/App/App/Info.plist`; branch `ios/health-wording`, through the gate):
> Skylings reads your steps, sleep, active energy, exercise minutes, walking and running distance, resting heart rate, weight and mindful minutes from Apple Health, only after you tap Connect Apple Health. They show on your Health page, and when your skyling needs them to help you, it sends them to the AI service that powers it, only to write that answer. They are never used for advertising, and Skylings never writes to Health.

**App Privacy answer (App Store Connect):** Health and Fitness: Health, Fitness. Collected: Yes. Linked to the user: Yes. Used for tracking: No. Purpose: App Functionality only. (Apple's form has no separate "sent to a service provider" box; a processor acting for us counts as our own use. The privacy page and the review notes carry the AI sentence.) Same in `PrivacyInfo.xcprivacy`, unchanged.

**Review notes** carry the core sentence (section 5).

**Before submission:** a legal read on rule 5.1.3 (health data to a third-party AI provider: is "only to answer you, never for advertising or training" within 5.1.3(i)'s "improving health management"?), next to the 5.1.1(ix) read. Checklist items 11 and 12.

## 9. Pre-order for the launch (owner's ask, 2026-12-07; nothing set in App Store Connect)

Sources, opened 2026-12-07 (neither page shows a "last updated" date): [Offering apps and games for pre-order](https://developer.apple.com/app-store/pre-orders/) and [App Store Connect Help: publish for pre-order](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/publish-for-pre-order). Lines marked *(help page, summarised)* come from a summary of the long help page, not a word-for-word read; check them in the console before relying on them.

**What it needs before it can go live**
- The app must pass App Review first: "Once your app has been submitted and reviewed by App Review, you can publish your pre-order." The pre-order uses the version that is "Ready for Distribution" or "Pre-Order Ready for Distribution" *(help page, summarised)*. So the reviewed build is the build people get on release day: anything the app needs (section 6, rule 4.2) must already be in it.
- Window for a brand-new app: release "2 to 180 days after the pre-order is published". The date can be moved during the pre-order, staying within 180 days of the first publication *(help page, summarised)*; the app can also be released early.
- First version and price: pre-orders work for "brand-new apps that have never been published on the App Store", and "both free and paid apps" are eligible *(help page, summarised)*. Our plan (free download, subscriptions inside) fits; the subscriptions need setting up and reviewing with that version.
- It is set in App Store Connect › Pricing and Availability, by hand only (not through the API).

**What people see and get**
- A limited product page with "Expected <date>" (full date when under 180 days away) and the pre-order button.
- On release day the app "will automatically download onto their devices", with a notice. Paid pre-orders are charged only on release day (not relevant to a free download).
- People can cancel their pre-order themselves; if we remove it, it goes within 24 hours and nobody gets it.

**What works during the pre-order**
- The App Store pre-order badge and links to the product page in our marketing, so skylingsapp.com can send people to it. (A Smart App Banner isn't mentioned on either page.)
- Apple Ads can promote the pre-order.
- App Analytics counts pre-orders by date, region and source; Sales and Trends lists pre-orders and cancellations.
- Custom product pages and product page tests: Apple names these for **existing** apps' pre-order pages only, so we should not plan on them for our first pre-order.
- Search: pre-orders "are also discoverable in search results". Neither page says pre-orders count towards charts or ranking on release day, so we don't claim that.

**What it changes in our plan (order of work)**
1. TestFlight builds until the device checklist passes (section 4 of `docs/ios-build.md`), including the app-feel fixes LF Main owns: the app opens as the app, Today doesn't scroll, fixed bars, sign-up inside the app.
2. The move to skylingsapp.com (LF Main's one spec) **before** we submit: the reviewed build is what ships, and its server address, sign-in domains and passkeys are bound to the domain.
3. Legal read on rule 5.1.1(ix) (finance and health apps from a legal entity; the LLC isn't formed) and on 5.1.3, the demo account and review notes, screenshots, the App Privacy answers, and the store name (section 1).
4. Submit version 1.0 for review (owner's yes), with the subscriptions if they launch on day one.
5. Once approved: publish the pre-order with a release date (owner's yes), point skylingsapp.com's buttons at it, and promote.
6. Release day: the app downloads to everyone who pre-ordered.

**Recommended timeline (dates are the owner's to choose)**
- Submit for review: ______ (after steps 1 to 3; allow a few days for review and any fixes).
- Pre-order goes live: ______ (the day it's approved).
- Release day: ______. Recommendation: 4 to 6 weeks after the pre-order goes live. That is long enough for the website, socials and campus outreach to collect pre-orders, and short enough to keep the excitement; the rule allows 2 to 180 days.

## 10. App Store Connect fields: final drafts (type these in only on the owner's yes)

**App Information**
- Name: per section 1 (owner's choice; working name "Skylings Ai", write "AI" if kept). Subtitle: `Class schedule, shifts, budget`.
- Category: Productivity (primary), Education (secondary). Content rights: the app shows no third-party content it doesn't have rights to (answer "No").
- Age rating: answer the questionnaire truthfully: no violence, sexual content, profanity, drugs, alcohol, gambling, horror, contests or mature themes; "Unrestricted Web Access" No; "User-Generated Content shared with others" No; medical or treatment information No (the skyling never diagnoses). The app has a free-text chat with an AI that answers anything within its rules, and our Terms say 13 and older, so expect a 13+ rating; where the form offers a higher minimum, choose 13+ to match the Terms.

**App Privacy** (matches `ios/App/App/PrivacyInfo.xcprivacy`; for every type: Collected, Linked to the user, Not used for tracking, purpose App Functionality only). "Do you or your partners use data for tracking?" No.
| Group | Types |
|---|---|
| Contact Info | Name, Email Address, Phone Number (only if they add a texting number) |
| Health & Fitness | Health, Fitness (only after they connect Apple Health) |
| Financial Info | Other Financial Info (bank accounts and transactions through Plaid) |
| User Content | Emails or Text Messages, Photos or Videos, Audio Data, Other User Content |
| Identifiers | User ID, Device ID (the notification token) |
| Diagnostics | Crash Data, Other Diagnostic Data (scrubbed error reports) |
Not collected: location, contacts, browsing history, search history, purchases, advertising data, sensitive info beyond the above. The health-to-AI sentence (section 8) is on the privacy page; App Store Connect has no box for it.

**Version 1.0**
- Promotional text and description: section 5 (keep "Apple Health" and widget lines only if the device checklist passes).
- Keywords: section 1 (without words already in the name and subtitle).
- Support URL `https://lifeflowweb.com/support`, Marketing URL `https://lifeflowweb.com`, Privacy URL `https://lifeflowweb.com/privacy` (all become skylingsapp.com after the move; change them in the same visit).
- Copyright: `2026 LifeFlow` (the LLC's legal name once formed).
- App Review Information: sign-in required Yes, the demo account's email and password (typed here only, never in the repo), contact name, phone and `support@skylingsapp.com`, and these notes:
  > Skylings plans a student's week: classes, shifts, due dates and money. Use the demo account above; its data is made up and its bank is Plaid's sandbox. The microphone is used only when you start a voice chat; the camera and photos only when you choose a picture of a schedule or receipt. Apple Health is read-only and only after the person taps Connect Apple Health; when the skyling needs those numbers to help, it looks them up and sends them to the AI service that powers it only to write that answer, never for advertising or training. Notifications are asked for once. Account deletion: Settings › Privacy & data › Delete account. Subscriptions are not sold in this version.
- Screenshots (iPhone only; the app is iPhone-only, so no iPad set): 6.9-inch display, 1320 × 2868 portrait, 3 to 10, from the demo account on a real phone after the device checklist passes. Shot list: 1 Today's sky with the next thing; 2 the week opened as a line; 3 asking the skyling one sentence and the saved answer; 4 Money's Available now; 5 School's Due; 6 the home-screen widget; 7 Apple Health on the Health page. Status bar clean (full battery, no notifications). Captions follow the `store-listing` skill.
- "iPhone and iPad Apps on Apple Silicon Macs": off for the first review (section 7).

## 11. Only the owner can do these before we submit (exact clicks)

1. **Store name** (section 1): App Store Connect › Apps › Skylings Ai › App Information › Name. Decide AI in or out; then type it.
2. **APNs key** (without it no notification reaches a phone): developer.apple.com › Account › Certificates, IDs & Profiles › **Keys** › **+** › name "Skylings push" › tick **Apple Push Notifications service (APNs)** › Configure: environment **Sandbox & Production** › Save › Continue › Register › **Download** the .p8 file (only once; keep it safe) and note the **Key ID**. Then vercel.com › project lifeflow › Settings › **Environment Variables**, Production: `APNS_KEY_ID` (the Key ID), `APNS_TEAM_ID` = `3PMK69C5D6`, `APNS_PRIVATE_KEY` (open the .p8 in TextEdit and paste all of it), `APNS_BUNDLE_ID` = `com.skylingsapp.app`; Save, then Deployments › the latest › Redeploy. Never paste the key into a chat.
3. **Demo account for App Review**: confirm which account (the seeded demo account, `scripts/seed-demo.ts`) and set its password; type both only into App Store Connect › the version › App Review Information.
4. **Legal reads** before submitting: rule 5.1.1(ix) (finance and health apps "should be submitted by a legal entity"; the account is personal and the LLC isn't formed) and rule 5.1.3 (health data to an AI provider, section 8). Decide: form the LLC and move the developer account to it first, or submit as an individual and accept the risk.
5. **Agreements**: App Store Connect › **Business** › accept the latest Apple Developer Program License Agreement; before any subscription, the **Paid Apps** agreement with tax and bank details.
6. **Pre-order dates** (section 9): the release date, chosen when Apple approves the build.
7. **Submit** (his yes through the COO): the version page › **Add for Review** › Submit. Then, once approved, Pricing and Availability › pre-order on with the date.
