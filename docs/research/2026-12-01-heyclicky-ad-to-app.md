# HeyClicky: from one ad to an app on the computer (2026-12-01)

Asked by: the owner (Nov 30, through the COO). Written by the market researcher. Read-only on the product.

## 1. Question

What makes HeyClicky's path from an Instagram ad to a working app so fast that the owner downloaded it at once, and what can LifeFlow learn from it without copying it?

## 2. Short answer

- **Their path is four short steps:** a rough real demo, a one-button page, a file that installs without a scary warning, and a first minute where the buddy proves it can see *your* screen. In the open-source version I read, that proof comes 40 seconds into the intro: it points at one real thing on your screen and says a few words about it.
- **The download is clean.** I downloaded the current Mac file (v1.1.7, about 210 MB) and checked it without opening it. It carries Apple's notarization ticket. The "not notarized" claim from one review does **not** hold for this build.
- **LifeFlow can't copy the file part on iPhone.** In the US there is no app file to download outside the App Store. Our route is Safari, then Share, then Add to Home Screen. The biggest gap I found is on our side: a tap on an Instagram ad opens Instagram's own browser, where Add to Home Screen does not exist. Today our install sheet would likely still show there, and only from the second visit inside the app.
- **What to take:** the speed, a proof moment built from the person's own life, one plain line before each permission, and a "send it to my other device" step. **What to leave:** their look, words, mascot, sound, and their old habit of sending what people said to an analytics tool.
- **Evidence is mixed.** Their site, the YC page and the reviews were blocked in this session, so those parts come from search summaries. The open-source code and the download file I checked myself.

## 3. Findings

Tags: **Checked** = I opened the code or file myself. **Summary** = a search summary only, page not opened. **Repo** = LifeFlow's own code on `origin/main` (6c77e2b0).

### F1. The ad: rough, real, weekly, from the founder. Summary.
- The founder's advice, per a news summary of a YC podcast: "skip the polished launch and post a rough demo every week." The same summary says Instagram brings about **70%** of their traffic. One source only; I could not find the podcast itself.
- The first demo got about **3 million views** on X. A second-hand breakdown says that turned into about **7,000 downloads (0.23%)**, while a YouTube demo with **20,000 views converted at 20%**. Not company data.
- A newsletter says all their posts together passed **15 million views**, and that a later metrics video cited **20,000 downloads, half a million messages and 10,000 monthly users**. The founder also openly said it was "not a 10/10 idea", and that honesty got attention.
- **LifeFlow mapping:** supports the marketing playbook rule "screen-record the real app". The 0.23% vs 20% gap says views are not the goal; people who reach their own sky are. Instagram is also where the owner found them, so it is likely where students find us.

### F2. The landing page: one button, one sentence of setup. Summary.
- Search captures of heyclicky.com and /for-mac show a "download for mac" button with a "send it to me" option beside it, "free to try", and one line of setup: "download the app, drag it into applications and sign in. allow the microphone, accessibility and screen recording so it can hear you and see your screen."
- Mac needs macOS 14.2 or later, Apple silicon and Intel. Windows gets a setup .exe that "updates itself in the background". Older captures (and a look-alike domain) still say Windows is a waitlist, so that part changed over time.
- I could not see what "send it to me" does. **My inference:** it catches the person who saw the ad on a phone and needs the app on a computer.
- **LifeFlow mapping:** our problem is the mirror image. People see us on a phone, often inside Instagram, and need the app in Safari on that same phone (F6). A laptop visitor needs it on their phone.

### F3. The download file is clean. Checked.
- The Mac page's "latest" link points to a public GitHub release. On 2026-12-01 it led to **v1.1.7, HeyClicky.dmg, 209,560,595 bytes**.
- I read only the file's signature area and never opened or ran it. It holds a stapled Apple **notarization ticket** (signature slot 0x10002, ticket header "s8ch"). So a Mac will open it without the "unidentified developer" block. I did not check the app inside the file.
- Their open-source release script (for an earlier app of theirs) also signs with Developer ID, notarizes, and adds Sparkle auto-updates. Fan-made copies of the app are unsigned and get blocked by Gatekeeper or warned by Windows SmartScreen (summary of one clone's notes).
- **LifeFlow mapping:** "outside the App Store" works on a Mac only when the file is signed and notarized. That needs the paid Apple developer membership (about $99 a year, per a summary). Not needed for the web app.

### F4. The first minute: proof from your own screen. Checked (open-source version), Summary (current app).
What the open-source app does, in order (read in `CompanionPanelView.swift` and `CompanionManager.swift`, last commit 2026-10-28; the current app is closed source and may differ):

| # | Step | What it says or does |
|---|---|---|
| 1 | Hello from the maker | A first-person line and one honest note: "Nothing runs in the background. Clicky will only take a screenshot when you press the hot key." |
| 2 | Four permissions | Microphone, Accessibility, Screen Recording, Screen Content, each with its own Grant button |
| 3 | Email | "Drop your email to get started." with the reason: "If I keep building this, I'll keep you in the loop." |
| 4 | One Start button | Then the panel closes |
| 5 | Welcome | "hey! i'm clicky" types itself out by the cursor, music starts, an intro video plays |
| 6 | The proof | 40 seconds in, it takes a picture of your screen and points at **one specific thing**, with a 3 to 6 word comment. Its instruction says the comment must show "you actually read/recognized it" |
| 7 | Your turn | When the video ends: "press control + option and introduce yourself", gone after 10 seconds |

- About 6 taps before the welcome, then the proof lands with no work from the person.
- The current app's changelog (summary) says "New users now do things instead of reading about them": say hello aloud, watch it draw, circle something, reply to an email by voice, try dictation. The "mic check" and "three gestures" from the lead appear only in fan-made copies. **Not verified** for the official app.
- **LifeFlow mapping:** this is the vision's "the first minute ends on their own sky", done very well. Their proof is "it saw my screen". Ours is "it read my week". Setup on Today already does this with one real connection; the lesson is to get there fast and let the person do it, not read about it.

### F5. Price and limits. Summary.
- Free with no card: about 25 voice messages a month (one source says it resets daily). Pro $20 a month, Max $100 a month, 20% off yearly per one comparison.
- **LifeFlow mapping:** a free start with a clear limit, no card. Matches the owner's planned trial and student offer; no dates or amounts until he sets them.

### F6. The trap on our side: the Instagram browser. Summary + Repo.
- Several guides agree: Instagram, TikTok and Facebook open links in their own browser, which has no Add to Home Screen. The person must choose "Open in Safari" first (summary).
- Since iOS 26, any site added to the Home Screen opens as a web app by default, no address bar (WebKit's Safari 26 post, summary).
- Home Screen web apps on iPhone keep their own storage, apart from Safari (a guide on storage isolation, summary). **My inference:** someone who signs up in Instagram's browser, or in Safari, may have to sign in again inside the installed app. Needs a test on a real iPhone.
- **Repo:** the install sheet lives in `src/components/pwa/pwa-client.tsx`, mounted only inside the app shell, shown from the second visit. Its iPhone check (`isIOS`) excludes Chrome and Firefox but not Instagram's browser, so **my reading** is that it would show the Add to Home Screen steps where they can't work. Not tested.
- **Repo:** the landing page FAQ says "The App Store app is on the way. Today you can open LifeFlow in Safari and add it to your Home Screen."
- Apple's support page (summary) lists other app stores only for the EU and Japan. So in the US, the Home Screen web app is the only route outside the App Store.

### F7. Trust gaps and their old privacy slip. Checked + Summary.
- **Checked:** the open-source app sent the full spoken question (`"transcript"`) and the full AI answer (`"response"`) to a product-analytics service, and tagged the person by email there (`ClickyAnalytics.swift`, `CompanionManager.swift`). The current app may not.
- **Summary:** reviews say their trust page keeps the AI's reading of each screenshot and your prompt, everything runs in the cloud, and there is no SOC 2 yet. One YC watcher rated it "Low Signal" in a crowded category.
- **LifeFlow mapping:** LifeFlow already never stores message content in metrics (CLAUDE.md). That is a real difference worth keeping and saying.

### Review counts
I found **no** App Store, Reddit or Product Hunt review text to tally. There is no Mac App Store listing in the results. So there are no counts in this report.

## 4. Proposals, ranked (each a yes or no for the owner)

None copies their look, words, sound or mascot. All wording would be ours, in the skylings' voice.

| # | Proposal | What it changes | Effort | Risk | Why |
|---|---|---|---|---|---|
| 1 | **Instagram bridge.** On the landing and waitlist pages, when the page is open inside Instagram, TikTok or Facebook, show one calm step: open this in Safari to keep LifeFlow on your Home Screen. Never show the Add to Home Screen steps there. | Landing and waitlist pages get one line and a button in those browsers only; the install sheet's iPhone check skips them | Small | Low. A missed browser falls back to today's behaviour | F6. The ad path breaks exactly where our ads land |
| 2 | **Home Screen first, on the phone.** Right after the birthday on the waitlist page (iPhone, Safari, not installed), one line with the two steps, so the icon is there before they are let in. Test on a real iPhone whether sign-in carries into the installed app, and make that sign-in one tap if not. | The waitlist page gains one ask; the in-app second-visit sheet stays | Small to medium | Medium. One more ask before value; keep it skippable | F6, F4. Their app is "installed" before the first minute; ours is not |
| 3 | **"Open it on my phone"** on a laptop's landing page: a code to scan and an option to email themselves the link. | Laptop landing gains one small option beside the main button | Small | Low. Email only reported sent with the provider's id, as now | F2. Their "send it to me" solves the wrong-device moment |
| 4 | **Time the first minute.** Count seconds from first open of Today to the first real thing on the sky, plus the step where people stop. Numbers only, no content. Target under 60 seconds. | Admin App page gets one small panel | Small | Low | F4. Their proof lands in about 40 seconds; we don't know ours. Builds on proposal 6 of `2026-11-09-first-run-that-converts.md` |
| 5 | **A weekly rough demo of the real app**, filmed on the demo account, ending on one step that matches the landing page's first line. | Marketing only, no app change | Small | Low. Never show real people's data | F1. Rough weekly demos are their engine, and real recordings are already our rule |

Not proposed now: a Mac download. It needs the paid Apple membership, signing and notarization (F3), and a laptop already gets LifeFlow in the browser. A Mac app could come with the App Store app.

## 5. Things to avoid (rules)

1. Never show Add to Home Screen steps in a browser where they can't work (Instagram, TikTok, Facebook). Send them to Safari first (F6).
2. Never send what people say, or what the skyling answers, to any analytics tool. Counts only (F7; already a LifeFlow rule, restated).
3. Never ship a download that the computer warns about. A file outside a store must be signed and notarized (F3).
4. Never judge an ad by its views. Judge it by people who reach their own sky (F1: 0.23% vs 20%).
5. Never ask for a permission without one plain line first saying what is read and when (F4).
6. Never play sound in the first minute unless the person tapped (their intro starts music and a video with sound; ours plays only after a tap, `primeSound`).
7. Never copy their look, words, mascot or flow: no lowercase-only page, no cursor character, no "send it to me", no "drop your email", no "ai buddy", no intro video with music. Our skylings, sky and voice only.
8. Never lead with "AI" in ads or on the page (they say "ai buddy"; our rule says the skyling and the connected day come first).
9. Never promise an App Store date. The FAQ line "on the way" is fine only while it stays true and dateless.

Side note for the COO, not research: `docs/marketing/PLAYBOOK.md` still tells ads to say "your personal assistant", which CLAUDE.md now forbids. Worth a check before the next video.

## 6. Situation seeds

None for Dev's situation library (these are app-flow cases, not life situations). Two flow cases worth an end-to-end test:
- Student taps a LifeFlow reel on iPhone, the page opens in Instagram's browser, signs up there, later opens Safari and finds they are signed out.
- Student on a library laptop likes the page and wants it on their phone without typing the address.

## 7. Sources (all read 2026-12-01)

**Checked by me:**
- https://github.com/farzaa/clicky (cloned read-only at commit e71105c, 2026-10-28: `README.md`, `scripts/README.md`, `leanring-buddy/CompanionPanelView.swift`, `CompanionManager.swift`, `OverlayWindow.swift`, `ClickyAnalytics.swift`)
- https://github.com/farzaa/clicky-releases/releases/latest/download/HeyClicky.dmg (redirects to v1.1.7; signature area read, file not opened, then deleted)
- LifeFlow repo on `origin/main` 6c77e2b0: `src/components/pwa/pwa-client.tsx`, `src/components/shell/app-shell.tsx`, `src/app/landing/page.tsx`, `src/app/(app)/_today/setup-today.tsx`, `docs/marketing/PLAYBOOK.md`

**Blocked in this session** (host not allowed): heyclicky.com, heyclicky.com/for-mac, ycombinator.com/companies/heyclicky, macfolio.com, neatprompts.com. The GitHub API for the repo was also refused; a plain clone worked.

**Search summaries only, not opened:**
- https://www.heyclicky.com/ , https://www.heyclicky.com/for-mac , https://www.heyclicky.com/for-windows , https://www.heyclicky.com/changelog , https://www.heyclicky.com/terms
- https://www.ycombinator.com/launches/QNN-this-is-heyclicky-an-ai-buddy-that-lives-next-to-your-computer-cursor
- https://macfolio.com/blog/heyclicky-yc-backed-mac-ai-assistant-that-lives-on-your-screen
- https://www.therundown.ai/tools/clicky , https://koiscribe.com/blog/heyclicky-review , https://agent-finder.co/reviews/heyclicky
- https://toolfolio.com/articles/is-heyclicky-free-pricing-and-windows-version , https://hokai.io/hub/tools/heyclicky
- https://yctierlist.com/s26/heyclicky/ , https://app.dealroom.co/companies/heyclicky
- https://www.neatprompts.com/p/heyclicky-15m-views-arguing-against-itself
- https://finance.biggo.com/news/5ebe255e36934bf1
- https://weekly.joebuildsai.com/p/inside-heyclicky-s-fast-track-from-demo-to-yc-seed
- https://github.com/thevedus/myclicky (unsigned clone, Gatekeeper and SmartScreen notes)
- https://github.com/partham20/clicky/pull/19 (clone's onboarding steps)
- https://www.mobiloud.com/blog/progressive-web-apps-ios/ , https://freewebtoapp.com/guide-install-web-app-on-iphone , https://help.touchstay.com/article/123-troubleshooting-the-pwa-prompt-for-ios-and-android (in-app browsers)
- https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ (iOS 26 web apps)
- https://openpwa.net/reference/storage/home-screen-storage-isolation/
- https://support.apple.com/118110 (other app stores: EU and Japan)

## 8. Gaps and how to close them

- **Their live page and the ad itself.** I saw neither. Fix: the owner (who did the path himself) sends the COO three screenshots: the ad, the page, the first screen after install. Or allow heyclicky.com and the Meta Ad Library in the session.
- **The current first minute.** I read only the older open-source version. Running a downloaded app is outside my lane. Fix: the owner screen-records his own first two minutes.
- **What "send it to me" does.** Unknown. Fix: tap it once from a phone.
- **Our Instagram-browser behaviour and sign-in carry-over** are inferences from code. Fix: one real iPhone test: open lifeflowweb.com from an Instagram story link, sign up, then add to Home Screen.
- **No review counts.** No public reviews found. Fix: allow reddit.com and producthunt.com and rerun, or add a survey question: "What made you install the last app you saw in an ad?"
- **Traffic numbers** (70% Instagram, 0.23%, 20%) are single second-hand sources. Treat as stories, not facts.

## What changed because of this report

(For the product session to fill in, with commit links.)
