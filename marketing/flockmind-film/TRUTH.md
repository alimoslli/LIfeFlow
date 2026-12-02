# Flockmind film: truth table (v2)

Every app behaviour shown, and where it comes from. Anything without a source has been removed, or is listed under **Still open**.

**Sources**
- **Brief §N**: the video brief (claude.ai/artifact/1FxdMLpPAG2opazMaX1B66, re-read Dec 2 after the app change), section N. **img NN** is one of its pictures (saved in `brief/`).
- **Perch page**: the live preview (claude.ai/artifact/GCRE6dwNKgiqDHazYB1MiW, re-read Dec 2). It provides the drawing code (`src/app-core.js` and `src/app-ui.js`, verbatim) and the frame() logic, including the new flying needs-you bird (a 48×60 box, label over its head).
- **Homes page**: the live preview (claude.ai/artifact/677vh41Ka1wfS8NRuMq9px), with its *Working* and *One needs you* states.
- **FC**: the Flockmind chat's first verified facts, Dec 2. **FC2**: its fact-check of TRUTH.md v1, Dec 2 (checked against the app's code at v1.1.79), plus its correction about labels.

**The film's own layer**, never presented as an app feature:
- Dark desktop, menu bar chrome and window chrome; terminal and editor contents; the doc.
- Camera, whips, glow, depth, grain; the command cards (close-ups of the terminals); the boxless title cards.
- Music and foley. The chirps are quiet sound design. The two-note "needs you" phrase is score, not an app sound.

**Sizes** (FC2, app points × 1.25 on a 1536-pt screen):
- Home 48×78.
- Perched bird 32×40.
- Flying bird 48×60.
- Perch 240 by default, 340 at its longest.
- Placards drawn by the app's own `label()` code.

## 10-second style example v2

| Time (s) | App behaviour shown | Source |
|---|---|---|
| 0–1.0 | Napping birds (eyes closed, a little "z", no label) fill the default perch: 3 of 4 spots. A claude chat starts in a terminal. Its bird just appears in the first spot (next to the home) and hops with flapping wings for 2.5 s, then sits at its laptop. A napping bird gives up its place. | FC2 §1, Answers (new bird, order); app `asleep`, `onit` and `working` moods |
| 1.0–3.0 | Gemini CLI, Claude Code and Codex chats start; each new working bird takes the next spot, and the nappers drop off. No labels (terminal chats aren't "your chat"; nobody is pointing). | FC2 correction on labels; FC (labels); Brief §1 |
| 3.0–3.75 | (A doc in front; the perch at the top edge.) | Film layer |
| 3.75–5.5 | The Codex chat asks a question. Its bird leaves the perch completely and flies to the middle of the screen, about 42% down. It is a size bigger, flaps its wings, shows an orange "!", bobs gently and holds up a red **Marketing / Needs you** placard. The UFO's beam shines bright. | FC2 §2; Perch page *One needs you*; Brief §3 (updated); Homes page *One needs you* |
| 5.5–7.5 | The sign rolls down under the perch: tag "Marketing", then "Which launch date should the posts use: Friday or Monday?" | Brief §3, img04; Perch page |
| 7.5–8.5 | One click on the sign: the needs-you ends, the sign rolls up, and the Codex terminal comes to the front. | FC2 §3; FC (clicks) |
| 8.5–10 | The wordmark "Flockmind". | Brief (name) |

## Full film (44.5 s, 15 shots)

| # | App behaviour shown | Source |
|---|---|---|
| 1 | Same as the example's needs-you flight. Ten chats are working on the perch (stretched to its longest): 6 birds and a "+N" chip. | FC2 §2; FC (perch with 10+ chats) |
| 2 | Napping birds first; then a chat starts and its bird appears next to the home, hopping with its wings for 2.5 s. | FC2 §1, Answers |
| 3 | Chats start one after another, and each working bird takes a napper's place. Once 4 are working, the rest become one dark "+N" pill just past the perch tip, about 22 pt above the perch line: #2a2433, 15 pt tall, "+N" in #fff7e6. | FC; FC2 Answers ("+N" chip, order) |
| 4 | Dragging the perch tip from 240 to its longest (340): about 6 birds fit, and the chip shrinks to +4. | Brief §1; FC; FC2 Sizes |
| 5 | The home on the right edge of the screen. The menu bar shows the pixel bird of your open chat (a chicken, since no AI-app chat is in front), then just the number working: "10". | Brief §1, §8; FC2 Menu bar |
| 6 | One placard at a time, only on the bird you point at. A thinking bird (dots, sorted after the working ones). One helper chick beside a busy bird; with this many birds only 1 chick fits. | Brief §2; FC; FC2 Answers (order, helpers); app `thinking` and `helpers` |
| 7 | A task finishes: the bird hops and a ♪ rises. It arcs to above the nest (about 1 s), hovers (about 0.7 s), the egg drops in, and it flies back (about 1 s). The badge counts up from 6 to 7. Pointed at, its label reads "Done ✓" in green. | Brief §1, §4; FC2 §5; FC2 Answers (nest); Perch page `done` flag |
| 8 | The sign drops with the question. A click on the sign rolls it up and brings Codex's terminal to the front. He answers in the terminal. | FC2 §3; Brief §3 |
| 9 | A glimpse of Settings with "Usage limit: Connected" (brief picture). Then the 85% sign, with a small battery on the labels. At the limit, the sign says so. The bird that hit it lies on its back with X eyes and its tongue out (the app's `knockedOut()`); pointed at, it reads "Back at 5:00 PM". The film doesn't show it getting back up. | Brief §5, img05–07, img18; Perch page *Limit at 85%* and *Hit the limit*; FC2 §6 |
| 10 | Option+X: the birds burst out of the home and swirl after the pointer. Working birds go first, up to 20, never one that needs you, each about 40×55 pt in the "On it" pose. Then Egg Toss: an egg about 16×22 pt on two brown 3-pt bands, a fading path of white dots, a gold ring, "Streak 5", and on the 5th catch a golden #ffcf3f egg with 50 confetti squares. | Brief §7; FC; FC2 Answers (Murmuration, Egg Toss) |
| 11 | Play's Dance card with its "Dance now" button (brief picture). The party pictures from the brief, with the Phoenix DJ and the Boombox (the Boombox appears only here). The line: "Your 100th task unlocks the Phoenix" (no hatching shown). | Brief §7, img12–14, img17; FC2 §7, §9 |
| 12 | The seven homes, each with its own perch and its "working" reaction. | Brief §6; Homes page; app `HOMES`, `PERCHES` |
| 13 | The window, Flock tab, in dark and light; Settings lists Claude Code, Usage limit, Codex, Gemini CLI and Cursor, in the app's order. | Brief §8, img16, img18, img19; FC2 §8 |
| 14 | Privacy: it only reads what each app says it's doing; never your code, files or messages. | Brief §9 |
| 15 | The wordmark and "Coming soon". | Brief |

## Final pass (FC3: the Flockmind chat's second check passed all 15 rows against v1.1.81, Dec 2)

1. **Perch and chip:** the default perch shows 4 birds + "+6"; the longest shows 6 + "+4". During the hook flight the chip reads "+3", because the flying bird needs you and no longer counts as working.
2. **Batteries:** only on visible placards (the bird pointed at); none on unlabelled birds.
3. **Needs-you flight:** eases out, about 90% of the way in 0.5 s, settled by about 1 s, then a gentle bob.
4. **Menu bar:** the number counts working plus thinking chats ("10" in shot 5). It shows "1 needs you" during the hook's needs-you moment.
5. **After the click (shot 8):** the bird stops asking and flies back to its spot (shrinking to perched size) while the sign rolls up. Then the terminal comes forward.

## Answered by FC2 (removed from the open list)

- How a new bird appears.
- Slot order.
- The "+N" chip.
- The needs-you bird and its placard.
- Helpers.
- The nest.
- The menu-bar bird.
- The Murmuration pose.
- Bird Stack.
- Egg Toss.
- The Phoenix (no hatching).
- The Settings picture.
- Sizes.

## Changed to follow FC2

- The opening starts with napping birds. The stub only appears with no chats in 7 days, so the stub ending is gone.
- The needs-you bird leaves its spot empty and flies to the centre.
- The sign rolls up right after the click.
- There is no "You" bird, because all chats run in terminals.
- The egg trip follows FC2's timings.
- The "+N" chip and the nest follow FC2's specs.
- The Phoenix line says "unlocks".

## Still open (film choices to confirm)

1. **Flight speed:** the needs-you flight takes about 0.85 s, and the egg trip uses FC2's timings. Is 0.85 s close to the app?
2. **Nest under the UFO:** the nest hangs 12 pt below the bottom of the grass strip. Is the position right?
3. **Egg trip pose:** during the egg trip the bird uses the "On it" flapping pose. Is that correct?
4. **Settings glimpse:** in shot 9, Usage limit is shown on through the brief's Settings picture (light), on the dark desktop.
5. **Cut for pace, after the creative review:** Bird Choir and Bird Stack (two games instead of four), and the "You" bird (it needs a chat open in an AI app's own window).
