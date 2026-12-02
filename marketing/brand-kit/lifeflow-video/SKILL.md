---
name: lifeflow-video
description: How LifeFlow videos look, move and sound. Use for ANY LifeFlow video edit (TikTok, Reels, Shorts, ads, talking-head clips, app showcases) together with the lifeflow-brand skill. It sets the house look the owner approved ("I love it", Dec 1 2026), the exact specs for captions, pixel clouds, skylings, the day wheel, split screens, punch-ins, sound and export, what is true about the app, and the ideas that already work in our videos.
---

# LifeFlow video look

Read this whole file before editing, every time. Use it with **lifeflow-brand** (the logo, the five skylings, the pixel
clouds tool, fonts, colours and words, in `lifeflow-brand/`). That skill says the editing style is open: **it no longer
is.** This file is the style the owner (Ali) chose, and it is fixed. Do not invent new effect styles, backgrounds, card
designs or fonts. If you have an idea that isn't in this file, finish the video the way this file says, then list the
idea in the hand-over report (section 10) so Ali can say yes or no.

The look in one line: **real people on camera, the real app on screen, and the app's own pixel world (clouds, icons,
skylings, the day wheel) reacting to what the person says.** It is the look of our best videos (the campfire and pier
videos, and "Canvas users", Dec 1): warm, cinematic, playful, never generic short-form effects.

## 1. Rules that never bend
1. **Real only.** Every app screen is a real recording or screenshot of the current app on a test account with sample
   data. Never mock up an app screen, a card, a notification or a progress bar. Never a small phone mockup in a corner:
   show the app big (split screen, section 4) or full screen.
2. **True claims only.** Check every spoken and on-screen claim against `references/app-facts.md` (lifeflow-brand) and
   section 9 here. If a line says something the app doesn't do, cut those words with a punch-in. Never add a chip,
   cloud or caption for a feature that isn't built. Today that means: no calorie or macro tracking, no Apple Watch.
3. **Words.** "Skyling", never assistant, AI, companion or Jarvis. No em dashes anywhere a viewer sees. Banned in ads:
   rent, "all in one place", organize, manage, productivity, planner, and guilt words (falling behind, slipping, you
   missed). Full list: `lifeflow-brand/references/words.md`.
4. **Other people and brands.**
   - Anyone shown or named on screen has said yes to it. That covers coworkers, friends and people in photos. If you
     aren't sure, leave the name off and blur or skip the photo.
   - No other company's logo or store as a backdrop, including an employer's. Saying where you work is fine. Putting
     their logo or store on screen looks like a sponsored deal and can get the video taken down.
   - The one exception is a product LifeFlow connects to (Canvas, for example), using a logo file the owner gives you,
     and only to say it works with LifeFlow.
5. **Our pixel art stays ours.** Skylings, clouds, icons and the logo come from the kit files and are scaled only in
   whole steps with no smoothing. Never redraw, restyle or AI-generate them.
6. **The owner posts.** You deliver the file. Never post, schedule or upload to TikTok or Instagram yourself.
7. **Backgrounds stay real.** Behind the person is only the real room they filmed in. Never replace or cover it with:
   - a website or a landing page (not even lifeflowweb.com);
   - app screens used as wallpaper;
   - a store, a photo of somewhere else, or an AI-made or stock background;
   - blurred text, or any random collage.
   The app appears only in the split screen (section 4), where it can be read. If the room is messy, punch in tighter;
   don't swap the background. The only thing ever drawn behind the person is the app's day wheel in the hook.
8. **One idea on screen at a time.** At any moment the viewer sees the person, the caption, and at most one kind of
   extra: clouds, skylings, the split screen, a title or the wheel. Never two kinds at once, never text over text.

## 2. Format and export
- 1080 x 1920, 30 fps, H.264, high bitrate (CRF 16 to 18 or about 16 Mbps). **Never 720p**: 720 x 1280 looks soft on
  every phone.
- **iPhone footage is HDR (HLG).** Tone-map it to normal colour before editing, or it plays washed out on TikTok. With
  ffmpeg: `zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p`.
- Sound to -14 LUFS, true peak -1.5 dB (`loudnorm=I=-14:TP=-1.5:LRA=11`).
- Keep text and faces inside the safe area: top 11% and bottom 20% of the frame are covered by the apps' own buttons.
- 30 to 50 s for TikTok; up to 60 s is fine for Reels.

## 3. The cut
- **Tight.** Cut every pause longer than 0.3 s inside a take. Each cut is a visible **punch-in**: alternate the framing
  between a medium (about 1.4x) and a close (about 1.6x) zoom, with the face a third of the way down the frame, and let
  each shot push in slowly (about 4% over the shot).
- **Small zoom kicks** (3 to 8%, settling in 0.3 s, a tiny shake) only on beats the voice already stresses
  ("so, so, so easy", "the best part?"). Never on every cut.
- **Drop takes that repeat** the line before them, and anything off-topic. Keep the person's real words and order.
- Captions are what the person actually said. Transcribe, then check by ear. Fix misheard names ("light flow" and
  "Life Flow" are **LifeFlow**).

## 3b. Step by step, every video (do them in this order)
1. **Watch every clip with sound** and write down each line the person says, with its clip name and times.
2. **Check every claim** against section 9. Mark any words to cut (a feature that isn't built, a wrong URL, a banned
   word, a name of someone who hasn't said yes).
3. **Pick the order** using the structure below. Drop repeated and off-topic takes.
4. **Cut** with punch-ins (section 3). Fix the colour (section 2) before anything else touches the footage.
5. **Add the look** (section 4) at the exact spoken words, one kind of extra at a time.
6. **Sound** (section 5). Then export (section 2).
7. **Watch the export twice on a phone with sound**, once for the story and once for mistakes. Fill in the checklist
   (section 7) and the hand-over report (section 10). Fix anything that fails before sending.

## 3c. The structure of every talking video (about 30 to 50 s)
| Part | Time | What's on screen |
|---|---|---|
| Hook | 0 to 3 s | The title on frame 1 (who it's for, why stay), the day wheel behind them, captions hidden while the title is up |
| Who I am | 3 to 8 s | Their name cloud over their head; chips that pile up if they list how much is on them |
| The problem | about 5 s | Their own words, punch-ins, one cloud if they name a thing |
| How LifeFlow helps | 15 to 25 s | Split screens with the real app proving each line; clouds with icons on the items they name; the five skylings on "LifeFlow" |
| The payoff | about 5 s | The thing they're working for (their goal on the sky, real screen); the gold frame on "everything" |
| Sign-off | 3 s | The LifeFlow ending, "Let's clear your sky." or a checked line, lifeflowweb.com |
Chapters (1/3, 2/3, 3/3) are welcome when the video has three clear parts.

## 4. The look, piece by piece (all specs at 1080 x 1920)

**Captions (the launch look).**
- Fraunces Bold, about 70 px, soft white `#FDF8EE`, an 8 px navy edge `#13213D` and a soft dark shadow, no box.
- The line builds word by word: words still to come are dimmed to about 40%, and the word being said turns gold
  `#FFD27A` and lifts slightly.
- About 24 characters a line, breaking at punctuation and pauses.
- Sits at 74% of the frame height, or on the seam during a split screen.

**The hook (first frame).**
- Readable text on frame 1 that says who it's for and why to stay, in the launch title style. That's Fraunces Bold
  92 px with the same navy edge, the key word in gold.
- While the hook title is up, hide the person's first captions so the words aren't doubled.
- **The day wheel behind the speaker:** the app's see-through day wheel rises on the wall behind them, and they stay in
  front of it.
  - Cut the person out with a person matte. MediaPipe selfie segmentation works, or CapCut's "Remove background" on a
    copy layered on top.
  - Timing: it rises in 0.5 s, turns from morning to night over about 3 s, then flips down and away in 0.3 s.
  - Its base sits at shoulder height, at about 90% of the frame width.
  - The wheel clip is `assets/wheel/`, filmed from the real app.

**The app's pixel clouds and icons on the spoken words.**
- When the person names a thing (deadlines, study time, work, the gym), a pixel cloud with those words pops in beside
  them at the moment they say it, with the app's own pixel icon (`assets/pixel-icons/`).
  - Make clouds only with `lifeflow-brand/tools/make_cloud.py "Words" out.png --zoom 4`.
  - Show them about 140 px tall with the icon about 110 px, bobbing gently (6 px). One cloud per spoken item, so up to
    four at once, never a wall.
  - They leave together when the sentence ends.
- A **name cloud** ("Tyler Kardy · CMO") above the person's head the first time they appear, for 3 s.

**The five skylings.**
- On the words "LifeFlow" or "your skyling", the five land one by one along an arc over the person's head, Dawn to
  Dreamy, left to right, 0.13 s apart, then cheer.
  - Use the frames in `lifeflow-brand/assets/skylings_animated/`, at a whole-number scale, about 170 px tall.
  - Use the night versions of Twinkle and Dreamy.
- Use a single skyling for a single moment, for example the one that asks "Did you do your outreach tonight?" in a
  cloud.

**The gold pixel frame.**
- On a summing-up phrase ("literally everything", "help you with all of that"), a gold `#FFD27A` frame, 8 px with a
  soft gold glow, draws itself around the clouds in 0.6 s, then fades with them.

**Split screen with the real app.**
- When the person describes what the app does, the frame splits.
  - **Top half:** the real app recording, 80% of the width, rounded 40 px corners, a thin white rim. It slides down in
    0.3 s and has a small caption label at its bottom ("PLAN · YOUR WHOLE WEEK").
  - **Bottom half:** the speaker, reframed so the face sits at 70% of the frame height.
  - The caption sits on the seam.
- Back-to-back app clips swap panels without leaving the split.
- Show the screen that proves the line: the shift that came from a photo, the slot it found, the check-in, the star,
  the goal.

**Logos of connected products.** A small white pill with `[their logo] ➜ [LifeFlow icon]` ("goes into LifeFlow") or
`[their logo] + [LifeFlow icon]` ("works with it"), popping in on the spoken name.

**Picture.** A gentle warm grade (contrast +7%, saturation +12%, a touch of warmth) and a soft vignette. Real rooms
stay real: no fake or AI backgrounds behind the person.

**Ending.**
- The LifeFlow sign-off: the logo ending video from lifeflow-brand, or the logo, the line and the five skylings on the
  app's night sky.
- Line: **"Let's clear your sky."** or a line written for the video that passes the words list (no "in one place").
- Show lifeflowweb.com on screen. Spoken URLs often come out wrong, so cut a wrong one.

## 5. Sound
- **Music:** `assets/music/pier_score.mp3` (the owner's own track) or another approved track, about 6 dB under the
  voice and a little louder in the hook and the ending.
- **Effect sounds are quiet.** Use the app's own sounds (`assets/sounds/`) at about a third of full volume. Loud pops
  "hit on my nerves" (the owner). One pop for a group of skylings landing, not one each. One soft tick for a group of
  clouds, not one per word.
  - A whoosh into a split screen.
  - `sky_turns` under the wheel.
  - `star_tick_it_off` on a star.
  - `logo_ending_sound` on the sign-off.
- The voice stays at least 2 to 3 times louder than everything under it.

## 6. Keep these ideas (they already work in our videos)
From Tyler's "My real week" edit (Dec 2) and the Canvas video:
- **A real life as the story:** his job, his classes, his goal, told by him to camera. Every video is one person's
  real week.
- **The hook names two big jobs at once:** "Full-time at Gucci. Full-time student. Here's how I do it." Say the job in
  words only, with no brand logo.
- **Chapters:** a thin progress bar at the top with "1/3 · My job", "2/3 · How I use LifeFlow", "3/3 · My goal".
  It gives viewers a reason to stay to the end. Draw it in Geist SemiBold small caps on the app's navy, with a gold
  fill that grows with the chapter.
- **Showing how much is on him:** chips piling up (Selling, Follow-ups, Clienteling, Client outreach...) until the
  screen is full, then "It is a lot." Use gold-edged pills in Geist SemiBold; once it's full, clear it all in one move.
- **Real photos from his life:** as polaroids around him, only photos where everyone has agreed.
- **The day's real items floating around him in the hook:** "Shift today", "Exam Friday", "Text 10 clients". Make them
  pixel clouds with the app's icons (section 4), not made-up notification cards.
- **"Did you do your outreach tonight?" plus "+1 star":** exactly the app's promise check-in. Show the real card from
  the app when you can.
- **"One sky." with the five skylings** as the payoff before the sign-off.
- **"Comment SKY and I'll send you the waitlist link":** a strong call to action, as long as someone really answers the
  comments.

## 6b. "My real week" v5 (Dec 2): keep and fix
Keep: the hook, the chapters, the pile of chips, "Did you do your outreach tonight?" with "+1 star", "One sky." with
the five, "Comment SKY", Fraunces captions with the gold word.

Fix next time:
- **720 x 1280** export. Make it 1080 x 1920.
- **A website and app screens behind him**, plus a store backdrop and collage. Keep his real room (rule 7), and show
  the app only in the split screen.
- **The Gucci logo and store.** Say "Gucci" in his words only (rule 4).
- **Coworkers' names and job titles** on screen. Only with their yes (rule 4).
- **A "Rent ... before payday" card.** Rent is banned in ads.
- **"Macros" and "Calories" chips.** Not features (rule 2). Cut those spoken words with a punch-in.
- **A tiny phone mockup** ("It finds the time for you") **and a made-up "Monthly sales goal" card.** Use the real
  screens, big, in a split screen.
- **Three kinds of extras at once** (chips, a website and a phone). One at a time (rule 8).

## 7. Before you hand it over
- [ ] 1080 x 1920, 30 fps, -14 LUFS, colour tone-mapped (not washed out)
- [ ] Readable hook on frame 1
- [ ] Every app screen is a real recording, big (split or full), never a mockup or a tiny phone
- [ ] Every claim is true today (section 9); no chips for features that aren't built
- [ ] No other company's logo or store; everyone named or shown has said yes
- [ ] Captions match the audio word for word; "LifeFlow" spelled right; no em dashes; no banned words
- [ ] Effect sounds quiet, voice clearly on top, music about 6 dB under
- [ ] Ends on the LifeFlow sign-off with lifeflowweb.com
- [ ] Behind the person is only their real room; the app shows only in the split screen (rule 7)
- [ ] Never more than one kind of extra on screen at a time (rule 8)

## 8. Making it (any editor)
The specs above work in CapCut, Premiere or Final Cut. If you edit with code, the LifeFlow studio has a free pipeline
that does all of this, `marketing/studio/reel/` in the LifeFlow repo (README there):
- `ingest.py` downloads from Drive, tone-maps, and transcribes word by word, on your own computer.
- `cut.py` turns the picks into an edit with pauses tightened and captions from the real words.
- `wheel_behind.py` puts the day wheel behind the speaker.
- `npm run reel` renders it with Remotion; the look is `src/reel/Reel.tsx` and `src/reel/extras.tsx`.

## 9. What's true today (check before every claim; when unsure, ask Ali)
- Real: your day drawn as the sky; type a sentence and your skyling finds the time around shifts and classes; work
  shifts from a photo or screenshot of the schedule (you check what it read before saving); "I'll do it tonight" gets
  one check-in later; a star for every thing ticked off; goals (personal, like a number to reach, and money) on your sky;
  Canvas classes and assignments from one link; Health from Apple Health (steps, sleep, workouts, weight, energy
  burned); Money (Available now, spent and came in); the five skylings that follow your real sunrise and sunset.
- Not built, never claim: calorie or macro tracking, an Apple Watch app.
- In progress, don't show as live yet: LifeFlow for Mac (the skyling on your desktop, the day box widget, talking to
  your skyling).
- Live on the web at lifeflowweb.com; the waitlist is open; the iPhone app is next ("early January 2027" is the date
  the team has said on camera).

## 10. The hand-over report (send it with every video)
Write this short report and send it to Ali with the file. Don't post until he says yes.
1. **File:** name, length, 1080 x 1920, loudness (LUFS).
2. **The script as cut:** every line, in order, with the clip it came from.
3. **Claims:** each claim the video makes, and the line in section 9 that makes it true. Any words you cut, and why.
4. **People and brands:** who is shown or named, and that they said yes; any logos, and why they're allowed.
5. **The checklist** (section 7), each box ticked or explained.
6. **New ideas** you didn't use because they aren't in this file (Ali decides).
