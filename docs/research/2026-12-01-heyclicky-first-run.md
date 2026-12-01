# HeyClicky's first run, beat by beat, and how LifeFlow beats it (2026-12-01)

Asked by: the owner (through the COO), after the first HeyClicky report: "It was the best experience I've ever gone through ... I want something even better than that." Written by the market researcher. Read-only on the product.

## 1. Question

What exactly happens in HeyClicky's first minutes, from install to the first real thing done, why does it feel so good, and where is LifeFlow's first run weaker today?

## 2. Short answer

- **Their secret is one moment of proof.** Within about 45 seconds of pressing Start, the character looks at *your* screen, flies to one specific thing on it and says a few words about it. You feel seen before you've done any work. Everything else (typing words, a gliding character, music, a short video) is pacing that builds up to that moment.
- **Since then they have kept cutting and making it hands-on.** The official changelog shows a two-minute tutorial where you *do* things (July), then a short interview that builds helpers made for you (September), then a shorter tour (October). Their own reason: "HeyClicky is a hard product to explain."
- **LifeFlow already has strong pieces:** a real connection before setup ends, the skyling, practice by doing (turn, open, fold), and honest errors. **We are weaker in five places:** no Home Screen icon before the first minute, no "you're in" message (the waitlist page promises one), questions before proof, a generic proof line ("Your classes are on the wheel."), and no first real thing done.
- **How we beat it:** our proof can be bigger than theirs. They point at one thing; we can name the one place where two parts of *your* week touch ("Bio lab ends 4:50, your Target shift starts at 5"), turn the sky to it, and offer the fix. That is the vision in one beat. The spec is in section 6.
- **Verification:** I read their open-source app's code (April 2026) and a full copy of their official changelog (April to November 2026). I did not watch any walkthrough video or open their site. "What the person feels" lines are my reading, not people's words.

## 3. Sources and how sure

- **Code** = the open-source app at `github.com/farzaa/clicky`, read line by line (first public version, 2026-04-07; last commit 2026-10-28). This is the April app. The current one is closed source.
- **Changelog** = the official HeyClicky changelog, copied word for word by a fan project's script into `reference/upstream/heyclicky-changelog.md` (939 lines, v1.0 on Apr 6 to v1.1.7 on Nov 21). I could not open heyclicky.com to compare. Its v1.0.40 and v1.0.49 lines match search snippets of the official page word for word.
- **Summary** = a search summary only, page not opened.
- **Repo** = LifeFlow on `origin/main` 18dbf363.

## 4. Their first run, beat by beat

### Version A: the April app (Code)

| # | Beat | What happens, exactly | How long | What the person likely feels (my reading) | Why it works (the craft) |
|---|---|---|---|---|---|
| 1 | Install and open | A notarized file, drag to Applications. It opens as a small icon in the menu bar; the panel drops open by itself 0.3 s after launch | Seconds | "It just opened." | No dock icon, no window to find. It comes to you |
| 2 | A person says hi | "Hi, I'm [the founder's first name]. This is Clicky." "A side project I made for fun..." Then, in red: "Nothing runs in the background. Clicky will only take a screenshot when you press the hot key." plus a joke | One read | Trust: a real person, an honest limit | Honesty placed right before the scary permission ask |
| 3 | Four permissions | Rows for Microphone, Accessibility, Screen Recording, Screen Content, each with Grant. The app checks every 1.5 s, so each row turns to "Granted" while you're still in System Settings. Screen Recording says "Quit and reopen after granting" | 1 to 3 min (my guess; each is a trip to System Settings) | Effort, but progress you can see | Live ticks. No "check again" button |
| 4 | Email | "Drop your email to get started." with the reason: "If I keep building this, I'll keep you in the loop." | One field | Fair trade | The ask comes with a reason, after the permissions |
| 5 | One button | "You're all set. Hit Start to meet Clicky." The panel closes | One tap | Anticipation | One clear next step |
| 6 | Arrival | The character fades in by the pointer over 2 s. Music starts at 30% volume. "hey! i'm clicky" types itself out at 30 ms a letter, stays 2 s, fades | About 5 s | Delight. It's alive, and it's next to *my* pointer | Fade, then words, then hold. Nothing is rushed |
| 7 | Short video | A small video window follows the pointer and fades in with its sound over 2 s | At least 40 s (full length unknown; the video host was blocked) | Learning without reading | The video moves with you instead of covering the screen |
| 8 | **The proof** | 40 s into the video, it takes one picture of your screen. The AI must pick **one specific thing** near the middle (an app, a file name, a tab title), say 3 to 6 words, never quote the text, and show "you actually read/recognized it". The character flies there in an arc (0.6 to 1.4 s, growing to 1.3 times its size mid-flight), a bubble pops from half size with a glow, letters arrive at 30 to 60 ms (random, like speech), it holds 3 s, then flies back | About 6 s | "Wait, it can *see* that." Surprise and a little awe | It's about *you*, not a demo file. The connection to the AI is opened at launch so this lands on time |
| 9 | Your turn | When the video ends: "press control + option and introduce yourself", typed out, gone after 10 s | 10 s | Invited, not told | The first real use is tiny and social: say hi |
| 10 | First real use | Hold the keys: the character becomes a small sound wave that moves with your voice, then a spinner, then a voice answers. Its rules: one or two sentences, written for the ear, refer to what's on screen, never end with a yes/no question ("dead ends"), end by "planting a seed" | A few seconds | Talking to something that answers back | Each state has its own shape, so you always know if it's listening, thinking or talking |
| 11 | Music fades | The music fades out over 3 s at 90 s | | Calm | Sound frames the welcome, then leaves |

**When something fails (Code):** if the proof step finds nothing, nothing happens and the user is never told. Any later error, of any kind, speaks "I'm all out of credits" and tells you to message the founder by name, even when credits weren't the problem. The app also adds itself to start at login without asking, and marks the welcome as done the moment Start is tapped.

### Version B: what they changed since (Changelog)

| Date, version | Change to the first run |
|---|---|
| Jul 17, v1.0.40 | "HeyClicky is a hard product to explain ... a lot of people never discovered half of what it can do." New tutorial: "New users now do things instead of reading about them: say a first hello out loud, watch HeyClicky draw on the screen, circle something and ask about it, draft an email reply by voice, and try dictation in a real text box. Takes about two minutes." |
| Sep 12, v1.0.49 | "A setup that gets to know you: Pick a character style, answer four quick questions about yourself and your work, and meet three Clickys made for you." The styles are named "Dreamy Cloud and Puff Pals". "Setup doesn't spend your normal allowance." It remembers "everything you said in the onboarding interview". Fixed "stuck setup transitions" and a screen card stuck on "Pick a display" |
| Sep 18, v1.0.51 | "Replay the welcome tour" in Settings. "Skip the interview by voice." Fixed macOS quietly quitting the app "15 to 30 seconds into onboarding". Plans no longer read as Free while loading: "Checking your plan…" or Try again |
| Sep 24, v1.0.52 | The tour introduces the two default helpers first, then the three made for you. "The three first tasks you get after the tour now each finish differently: one makes you something to use or send, one gives you a straight answer in the chat, and one gets work done inside an app." After checkout it tells you by the pointer whether your plan started |
| Oct 2, v1.0.53 | "Your first routine asks first", with a "Yes, keep it going" button ("Before, a routine was set up quietly"). Setup walkthroughs now ask "what you already have instead of assuming you're starting from scratch" and never repeat "a step that just failed". It "no longer blames your microphone when the connection was the problem" |
| Oct 23, v1.1.1 | "A shorter tour: Onboarding skips the style step, shows HeyClicky driving and dictation, and ends by drawing where you're headed." |

Also relevant: the morning card "rests for five days" after three dismissals in a row, and everything goes quiet during calls (v1.0.51).

**Not verified:** a "mic check" and "three gestures" step (seen only in fan-made copies), the exact sign-up screens (the changelog says only that sign-in and checkout pages open in the browser), the video's length, and what the current tour's screens say word for word. One fan project titled "Permission onboarding like HeyClicky" describes a helper card pinned beside System Settings, a draggable app icon, and an "Access granted" card for 1.4 s. That is their own build and may not match.

### What the pattern says

1. **Proof before effort is impossible, so they make effort feel like progress** (live ticks), then **pay it back with proof about you**.
2. **Pacing is the craft.** Things appear in order and hold just long enough: 2 s fade, 2 s hold, 3 s point, 10 s invite.
3. **Do, don't read**, and keep it to about two minutes. They cut a step when it didn't earn its place.
4. **The first real tasks are real and varied**, and anything that repeats asks first.
5. **Failure is where they slipped** (silent proof, wrong blame), and much of their changelog is fixing that.

## 5. LifeFlow's first run today (Repo), and where we are weaker

### Our beats

| # | Beat | What happens now |
|---|---|---|
| 0 | Sign-up | Landing page, "Join the waitlist", email and password with a 6-digit code (or Google or Apple) |
| 1 | Waitlist page | Birthday first, then confirm email, then "You're #N in line." "[Skyling] is holding your spot. We'll email you the moment your sky is ready." Invite card, then a try of the sky |
| 2 | Let in | The owner lets them in from HQ. **No message is sent.** CLAUDE.md says acceptance never sends one, and I found no code that does. The page's promise is not kept |
| 3 | Open | Splash once a session (1.1 to 8 s): the moment's skyling rises from the water with "Rise and shine, [name]" (the name only if this device has it) |
| 4 | Step 1 of 3 | Note: "Hi, I'm one of the skylings who live in this sky. One of us will sit on top of yours. Want to meet us?" Pick one of five or "Changes with the sky", name it, see an example line. Or "Pick later" |
| 5 | Step 2 of 3 | "What should I call you, and when's your birthday?" Name, birthday (three picks), what fills your week (four choices). A waitlist person already gave the birthday, but this step still opens until the week type is saved too |
| 6 | Step 3 of 3 | "I need one thing on your sky before we start ... A picture of your schedule is the quickest." Picture, Canvas, Google, Outlook, bank, or tell the week. Picture: choose, "Reading…", a list of what was found, save. A star with "Connected" |
| 7 | Landed | The wheel opens: "Your classes are on the wheel. Look up, [name]: that's your week. Want to see how to read it?" |
| 8 | Read your sky | Turn it, open it, fold it back, each ticked when the wheel does it. "That's all there is to it. It's yours now." |
| 9 | Notifications | "Want my check-ins as notifications?" On an iPhone outside the installed app: Share, then Add to Home Screen |
| 10 | Today | Setup is done. No first task |

### Beat by beat against theirs

| Beat | Theirs | Ours | Verdict |
|---|---|---|---|
| Installed before the first minute | Yes, a real app from the start | Home Screen asked at the very end, or from the second visit. The installed app may need a new sign-in (iPhone keeps it apart from Safari; untested) | **Weaker.** Fix: proposal B1 (owner already said yes) |
| The bridge from "wait" to "go" | No wait | Nothing tells them they're in, though the page promises an email | **Weaker** |
| Hello | A person, then a character that types itself in | A beautiful splash, then a note that appears all at once | **Weaker on pacing**, stronger on look |
| Asks before proof | 4 permissions and an email, then proof comes for free | Skyling, name, birthday, week type, then *they* must find a picture or a link | **Weaker.** We can't look at their screen, so our proof costs effort. Every ask before it must earn its place |
| The proof itself | One specific thing on *your* screen, in a few words | "Your classes are on the wheel." True, but generic | **Weaker, and the biggest gap** |
| Learning by doing | Since July: say hi, draw, circle, reply, dictate | Turn, open, fold, ticked as you do it | **Equal.** Keep it |
| First real thing done | Three first tasks that end in different ways; routines ask first | None. Setup ends on the notification ask | **Weaker** |
| Failure | April: silent or wrongly blamed. Now: fixed step by step | Plain errors that say what to do ("Couldn't read that just now. Try again."), and other ways to connect on the same sheet (I did not check that they stay in view after a failed picture) | **Stronger.** Keep it |
| Sound | Music, chimes, a voice | Silent until a tap, then a chime made in code | **Ours is right for a phone in class.** Keep it |
| Length | About 2 minutes, and shrinking | Not measured | **Unknown** |

## 6. How LifeFlow beats it: a first-run spec, ranked

Every beat uses our sky, our skylings, our voice and our rules. Nothing borrows their look, words, cursor character, video, music or typing style. Each is a yes or no for the owner (B1 is already a yes).

### B1. Home Screen before the first minute (owner said yes, 2026-12-01). Small to medium.
On the waitlist page, right after the birthday is saved, on an iPhone in Safari and not yet installed: one calm card with the two steps. Skippable and shown once a device.
**Done means:** shown only on iPhone Safari, not installed, never inside Instagram's or TikTok's browser; "Not now" remembered; a written test on a real iPhone: install from the waitlist, open the icon, and land signed in (or sign in with one tap: passkey, Google, Apple or an email code); the e2e phone suite stays green.
**Proves:** more people open LifeFlow from an icon on day one.

### B2. "It read my week": the proof line names something real, and connects two things. Medium. Rank 1 of the new ones.
When the first connection lands, the skyling's line names one real thing it just saved, and, if there is one in the next 7 days, the one place where two parts of the week touch (a class that ends close to a shift, two things due the same night). The sky turns and opens on that stop (the existing `showStop`). Worked out by our code from saved records, never by a model, so it costs nothing and can't make things up.
**Done means:** the line includes a saved item's real name and its day and time; a tight gap or clash in the next 7 days is named when one exists, and nothing is said about one when none does; the stop is shown on the sky; never an item that isn't saved; a unit test over at least 10 made-up weeks (students first, as the library rule says) and one e2e that saves a picture's schedule and sees the named stop.
**Proves:** the first minute shows what only LifeFlow does: it connects the dots. Theirs points at one thing; ours sees two things meet.

### B3. A "you're in" message that opens straight into setup. Small.
When the owner lets someone in: one email (and a push, if they already allowed them) in the skyling's voice, with one button that opens Today. This keeps the promise the waitlist page already makes.
**Done means:** one per person, sent only when the provider returns an id, no price or plan words, the link is `APP_URL` plus Today; HQ's "Let in" box says it will send it. Changes an owner rule ("acceptance never sends a message"), so it needs his yes.
**Proves:** fewer people let in who never come back.

### B4. Fewer asks before the proof. Small.
A person from the waitlist already gave the birthday. Ask only for the skyling (or "Pick later") before the connection, and ask "what should I call you" and "what fills your week" after the sky lands, filled in from the connection where it can be (Canvas means classes, shifts mean work). The birthday stays required before setup finishes (owner's rule).
**Done means:** a waitlist person goes from the first note to the connection sheet in 2 taps; the server still refuses to finish setup without a birthday; nothing asked twice.
**Proves:** the proof comes sooner.

### B5. One real thing done before setup ends. Small to medium.
After "Read your sky" and before the notification ask: if the sky already has a real idea with an action (a study block before a due date, a free gap before a shift), the skyling offers it once. One tap does it, with Undo, and a star. If there's nothing real, this beat is skipped.
**Done means:** only from the sky's existing insights with a real action; never invented; Undo works; anything that repeats asks first; e2e covers both "offered" and "skipped".
**Proves:** the first session ends with LifeFlow having *done* something, not just shown it.

### B6. The skyling speaks at its own pace. Small.
The first time each setup note appears, its words come in at an easy speaking pace, word by word, while the skyling does its "think" pose, then its wave on the last word. A tap shows the rest at once. Under reduced motion, the words show whole and the pose still plays (our reaction exception).
**Done means:** the button appears with the words, never more than about 1 s after the note starts; a tap skips; screen readers get the whole line at once; no sound.
**Proves:** setup feels like the skyling is talking to you, not a form.

### B7. Time the first run. Small.
Count, with numbers only: seconds from the first Today load to the proof line (B2), and the step where people stop.
**Done means:** one small panel on the admin App page; no content stored; target under 90 seconds to proof for the picture path.
**Proves:** whether we are faster than their "about two minutes".

## 7. Things to avoid (rules)

1. Never make the proof line from a guess. It names only saved records (theirs lets an AI choose).
2. Never fail silently at the proof. If B2 finds nothing to name, say the plain landed line (their April proof did nothing).
3. Never blame the wrong cause in an error. Say what failed and offer another way (their "out of credits" for every error; later "no longer blames your microphone").
4. Never ship music or sound files, and never someone else's music. Their April app bundled a track from a video game soundtrack. Ours makes its sounds in code, after a tap.
5. Never mark setup done before it's done (their Start button marked it done at once). Keep ours on the server.
6. Never turn on anything that runs again without asking: no start-at-login, no repeating plan, no notifications (their app added itself at login; they later made routines "ask first").
7. Never let setup run into a usage limit. Setup's picture reading must never be the thing a new person hits a limit on (they gave setup its own allowance). Check ours.
8. Never repeat a step that just failed, and ask what they already have (their v1.0.53).
9. Never let the tour grow past about two minutes. They cut theirs twice.
10. Never send what people say to analytics (their April app did). Already our rule.
11. Never copy: no pointer-side bubbles, no all-lowercase words, no "hey! i'm ...", no intro video, no founder's name inside the app, no helper "made for you" from an interview, no "Dreamy Cloud" or "Puff Pals".

**For the owner, one naming note:** their character styles (Sep 12, 2026) are "Dreamy Cloud" and "Puff Pals". Ours has Dreamy (the moon skyling, named 2026-11-11) and Puff (a cloud item). Ours came from our own sky and were not copied, but a reviewer could think so. Keep them or rename; his call.

## 8. Situation seeds

For Dev's situation library (my own constructions, not real people):
- Student with a part-time job sends a picture of a class schedule and a work schedule; Thursday's lab ends at 4:50 and the shift starts at 5:00 across town. The first landed line must name that Thursday, and nothing else.
- Student whose Canvas feed has nothing due for 10 days and no job. The first landed line names the next class only, with no made-up concern.
- Working adult (not a student) who tells the week in one message: two shifts and a kid's game on Saturday. The line names the game, because that is the real-life thing on the sky.

## 9. Sources (all read 2026-12-01)

**Read myself:**
- https://github.com/farzaa/clicky (cloned read-only; `CompanionPanelView.swift`, `CompanionManager.swift`, `OverlayWindow.swift`, `MenuBarPanelManager.swift`, `leanring_buddyApp.swift`, `ClickyAnalytics.swift`; git log from 2026-04-07 to 2026-10-28)
- https://raw.githubusercontent.com/prasanthsasikumar/openclicky/main/reference/upstream/heyclicky-changelog.md (word-for-word copy of the official changelog, v1.0 to v1.1.7)
- https://github.com/prasanthsasikumar/openclicky/issues/13 and /issues/9 (release notes v1.0.49 and v1.0.53, same text as the copy)
- https://github.com/AI-Answer/creatorclub/pull/30 (a fan build "like HeyClicky"; its own design, not theirs)
- LifeFlow `origin/main` 18dbf363: `src/app/(app)/_today/setup-today.tsx`, `src/app/(onboarding)/waitlist/page.tsx`, `src/components/motion/splash.tsx`, `src/server/services/waitlist.ts`, `docs/PLAN.md`, CLAUDE.md

**Search summaries only:** https://www.heyclicky.com/changelog , https://www.heyclicky.com/for-mac , https://www.therundown.ai/tools/clicky , https://koiscribe.com/blog/heyclicky-review , https://github.com/partham20/clicky/pull/19 , https://explainx.ai/blog/heyclicky-voice-control-mac-gpt-realtime-2-demo-2026

**Blocked:** heyclicky.com, the intro video's host (stream.mux.com), macfolio.com, ycombinator.com, neatprompts.com.

## 10. Gaps and how to close them

- **No walkthrough video, no X thread, no YouTube transcript.** None turned up in search, and their site was blocked. Best fix: **the owner screen-records his own first five minutes on a second Mac account** (he called it the best ever; his recording beats any review). Second best: allow heyclicky.com and youtube.com in the session.
- **The current tour's exact screens and words** (the interview, the first tasks) are known only from the changelog. The owner's recording closes this too.
- **Sign-up and sign-in** (which providers, how many fields) are not described anywhere I could read.
- **Our own timing is unknown** (B7 measures it). A quick hand test: three students set up on their own phones while someone times them.
- **iPhone sign-in after installing** is untested (part of B1's done-means).
- **"What the person feels"** in section 4 is my reading of the code and changelog, not people's words. To get their words: one survey question, "What was the moment a new app first impressed you?"

## What changed because of this report

(For the product session to fill in, with commit links.)
