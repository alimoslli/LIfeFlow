# What is true now (read this first; it wins over anything older)

The COO keeps this page current. Every chat reads it at start and right after it compacts (a hook prints it). When an older note, plan line, picture, branch or memory disagrees with this page, this page is right and the older thing is out of date. Never bring back anything listed under "Retired". Last updated 2026-12-08 by the LF COO.

## The product and the company
- The app is **Skylings**. The characters are **skylings** (lower case): Dawn, Ray, Goldie, Twinkle, Dreamy, or the name the person gave theirs. **LifeFlow** is only the company ("Skylings by LifeFlow", legal lines, "LifeFlow HQ"). The naming rule is in `docs/marketing/WORDS.md`: "Ray noticed", "your skylings noticed", "Skylings" only for the product, never "the app noticed".
- Public tagline: **"Skylings: your whole week on one sky"**. It stays general, not "for students" (owner, 2026-12-07).
- **The logo is the owner's pixel sun** (`public/brand/*`, `src/app/icon.png`, the iOS AppIcon). The share card is that pixel sun tile with "Skylings" beside it. Any other sun drawing is the retired mark.
- Price when it comes: $13.99 a month, students $8.99. The student price needs a school email checked (owner, 2026-12-09: "Students have to sign up with a student email or a school email ... like all the other apps do"): a 6-digit code sent to a school address (US `.edu`, plus a list of school domains abroad), checked again once a year; until that is built nobody is offered $8.99. Inside the iPhone app the only way to pay will be Apple in-app purchase; until it exists, connecting Google, Microsoft, Canvas and the bank is free in the app.

## Addresses (the move is approved, 2026-12-07)
- Today everything still answers at **lifeflowweb.com**. After switch-over day: **skylingsapp.com** is the website only, **app.skylingsapp.com** is the app and what the iPhone app loads, **hq.skylingsapp.com** is Headquarters and Admin as their own website with their own Home Screen icon. lifeflowweb.com forwards for one year (its registration).
- The code for the split is on main behind switches that stay off (`SITE_HOST`, `SITE_URL`, `HQ_HOST`, `WEBAUTHN_RP_ID`); plan in `docs/backlog/2026-12-07-rename-and-domain-move.md`. Never set them before switch-over day.

## The launch path
- Website waitlist, then an **App Store pre-order**, then release. Inside the iPhone app there is **no waitlist**: sign up and go straight into setup.
- Order: the domain move and switch-over, then **build 2** on the owner's phone, then the **first TestFlight upload** (not build 1), then the App Store listing and review, then pre-order, then release.
- The company: the LLC papers are filed on 2027-01-04 (owner, 2026-12-09, on purpose for taxes). After California accepts it: the free D-U-N-S number through Apple's lookup, then NO new Apple membership: the owner's existing individual Apple Developer membership (already paid) is converted to the LLC (developer.apple.com/contact, Membership and Account, "convert individual to organization", with the LLC's exact legal name and the D-U-N-S; Apple checks he can sign for it; same account, app record and TestFlight, only the seller name changes). Steps in order: California accepts the LLC, EIN at irs.gov (free), D-U-N-S free via developer.apple.com/enroll/duns-lookup (never pay D&B), then the conversion. The company is needed because Skylings connects banks (Apple 5.1.1(ix)). Until then (owner, 2026-12-09): keep training, improving and fixing bugs, and make sure every connection works, so we submit to Apple as soon as the company is ready.
- Open for the owner: the store name with or without "AI", the demo account, the pre-order date.

## How the app looks and moves (approved)
- Navigation: one top bar, horizon tabs, a dock of Today, the skyling, Money, one life place, More.
- Inside the iPhone app it opens as the app, never the website; Today fits the screen and never scrolls; bars stay put.
- Calendar is by weeks (option C). To-dos are stars under day tabs; Goals is the climb to a flag.
- The Mac app (owner, 2026-12-09, after using the unsigned build: "That looked awesome"): the skyling on the Mac's screen, the day box and widgets, a tap opens his account where he was. It goes to the Mac App Store after the iPhone launch (LF App Store owns it; the store's sandbox and review rules decide what stays, the screen reading above all).
- Approved and still to build, in order: the add control in the top bar and its sheet, Today's small touches, Bills, Notifications, Updates, Recap (Recap needs its rules first). The iPhone widget v2 (the owner's pictures of 2026-12-07) is being built by LF App Store.

## How we spend (owner, 2026-12-08: "this is not free money")
- One builder at a time per chat. Builders and helpers run on Sonnet; Opus only for qa-security reviews of money, security or data.
- One full e2e run per change; a second only for money or security changes or a failure. No repeat runs for timing flakes.
- The COO's scheduled light passes are off until the weekly limit resets. A usage warning means stop starting new work and tell the COO.

## Next focus (owner, 2026-12-08)
- "Did you do it?" (owner, 2026-12-08): an open assignment or a dated to-do 2 days past due leaves the wheel and the skyling asks once (Yes, done / Still on it / Drop it). Only the person's answer or a real source (a verified submission email) ever ticks it; silence never does.
- The day wheel and the timeline: concept designs of the DETAILS first, no code changes (owner, 2026-12-08: "don't change anything in the code. We're just testing out new concept designs ... designing the details of the line and the wheel in the timeline"). Same wheel and line, the details only: the path, its colours, the morph, the background, and how many things fit and read on a busy day. The A/B/C whole-wheel prototypes were off brief. Round 2 pick (owner, 2026-12-09): the PIXEL path (C2b). Being refined: a thinner line; the wheel straightens into the line inside the SAME frame, size and aspect ratio ("I don't want it to turn into a different widget"); no drawn moon in the night sky, because Dreamy is the moon; the room the bigger skyling has shows either earned cloud rewards or a speech box with one note or insight. Tested 2026-12-09 and not ready: see docs/design/2026-12-08-wheel-and-line-record.md and docs/design/2026-12-09-wheel-test-feedback.md (crowded words, a bubble that repeats, a small box on a laptop, and every other screen looks bare: pictures first). Source: docs/design/2026-12-08-wheel-and-line-record.md.

## Retired (never bring these back)
- The old smooth sun with two dots, and any logo other than the pixel sun.
- "LifeFlow" as the app's name anywhere a user reads it; "Jarvis", "assistant", "companion", "Dev"; a sparkle icon.
- The tagline "Your whole life, in flow."
- "Safe to spend", daily allowance, Budget and Subscriptions pages.
- The month grid and drag-to-move on the Calendar; pills under the top bar; idea clouds on a phone's Today.
- A waitlist or a price inside the iPhone app; the website's front page inside the app.
- Uploading build 1 to TestFlight.

## Where the work lives (owner, 2026-12-09)
- Everything (decisions, designs, prompts, plans, scheduled tasks, roles, skills) is pushed to this repository in the same push as the work, so any AI agent can carry on. Start page: `docs/agents/README.md`. Nothing lives only in a chat.
- The repository is PUBLIC today. Concept designs for the wheel (patent) and other unreleased work are held out of it until the owner makes it private.

## Who does what
- **LF COO** orchestrates, reviews every change and merges; it does not build. **LF Main** builds the app. **LF App Store** owns the iPhone shell, builds, the listing and App Review. The plan is `docs/PLAN.md`.
