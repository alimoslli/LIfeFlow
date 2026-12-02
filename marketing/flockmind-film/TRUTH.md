# Flockmind film: truth table

Every app behaviour shown, and where it comes from. Anything without a source is removed or listed under **Open questions** for the Flockmind chat.

**Sources**
- **Brief §N**: the video brief (claude.ai/artifact/1FxdMLpPAG2opazMaX1B66), section N; **Brief img NN**: its pictures (saved in `brief/`).
- **Perch page**: the live preview (claude.ai/artifact/GCRE6dwNKgiqDHazYB1MiW), states *Just working / One needs you / Limit at 85% / Hit the limit*, hover labels. Its drawing code is used verbatim (`src/app-core.js`, `src/app-ui.js`).
- **Homes page**: the live preview (claude.ai/artifact/677vh41Ka1wfS8NRuMq9px), states *Working / One needs you / All quiet*.
- **FC**: Flockmind chat, Dec 2 (verified against the app's code at v1.1.79, relayed by the coordinator).

**The film's own layer** (never presented as app features): dark desktop, wallpaper, menu bar, window chrome, terminal and editor contents, camera, split frames, glow, depth of field, motion blur, captions, music. Effects are quiet sound design, not app sounds, except the Bird Choir chirp (FC: the app plays it when sound is on).

## 10-second style example (built)

| Time (s) | App behaviour shown | Source |
|---|---|---|
| 0–1.5 | (Terminal only: `claude "fix the sign-in redirect loop"`.) | Film layer; Claude Code is one of the four apps (Brief §9) |
| 1.5–2.5 | With no chat working the perch is a short stub; when the chat starts it slides out; the bird sits at its laptop, typing. | Brief §1 (stub), §1 "Working"; Perch page *Just working*; UFO light bridge = Brief §6 table, `PERCHES.ufo` |
| 2.5–4.75 | Codex, Gemini CLI and Cursor chats start; each gets its own bird of its own kind on the default perch (about 4 birds). The UFO's rim lights chase while chats work. | Brief §1 "One bird per chat", §9; FC (default perch ≈ 4); Homes page *Working* |
| 4.75–5.5 | Four birds working; no labels (nobody is pointing). | FC (labels only for pointed / You / needs-you) |
| 5.5–7.0 | The Codex chat asks a question in its terminal. Its bird leaves the perch and flies toward the middle of the screen, bobbing and waving (app's `needs` mood), with a red **Needs you** label. The UFO's tractor beam shines bright. | Brief §3; FC ("leaves the perch, flies toward the middle, bobbing"); Perch page *One needs you* (red label text); Homes page *One needs you* (beam) |
| 7.0–9.0 | The sign rolls down under the perch: tag **Marketing**, "Which launch date should the posts use: Friday or Monday?" | Brief §3, img04; Perch page *One needs you* (same question and sign code) |
| 9.0–9.6 | One click on the dropped sign brings that chat's app to the front: the Codex terminal (window raised, Terminal active in the menu bar). The sign stays down (not answered yet). | FC (click on the sign → the app comes forward; Codex → its terminal); Brief §3 (rolls up once answered) |
| 9.6–10 | Wordmark "Flockmind". | Brief (name) |

Not shown in the example on purpose: the "You" bird (FC: not on the perch by default), the menu-bar bird (look not in the brief), any bubble on tapping the flown bird (FC mentions it; look unknown).

## Full film, storyboard v1 (to be built after the fact-check)

| # | App behaviour shown | Source |
|---|---|---|
| 1 | A working bird at its laptop, the laptop light blinking. | Brief §1 "Working"; app `working` mood |
| 2 | Pointing at a bird raises its placard: name in small capitals + plain words. | Brief §2; Perch page hover; FC (placards only) |
| 3 | The nest under the home: woven twig cup, eggs peeking over the rim (up to 5), dark "N done" badge. | FC (nest description); Brief §4. **Drawn from the description, see Q6** |
| 4 | The sign unrolling with a question. | Brief §3; Perch page |
| 5 | (Terminal only.) | Film layer |
| 6 | Perch slides out from its stub when the first chat works. | Brief §1 |
| 7 | Ten chats on the default perch: 4 working birds + one dark "+N" chip at the tip (+6); napping chats hidden because working ones take the room. | FC (perch with 10+ chats). **Chip look: Q3** |
| 8 | Dragging the perch tip longer: about 6 birds, the chip shrinks (+4). | Brief §1 (drag the tip); FC (longest ≈ 6) |
| 9 | The home on the right edge of the screen. | Brief §1 |
| 10 | One label at a time as the pointer moves; it goes away a moment after moving off. | Brief §2; FC (no labels over every bird) |
| 11 | Thinking dots; helper chicks of the same kind beside a busy bird. | Brief §1; app `thinking` mood and `helpers`. **Chicks: Q5** |
| 12 | A finished task: the bird hops and a ♪ rises; it flies to the nest, lays an egg, flies back; the badge counts up. Pointed at, its label turns green "Done ✓". | Brief §1 "Just finished", §4; FC (Done ✓ only when pointed at); Perch page `done` flag |
| 13 | The Flock window (dark): one plain line of what happened. | Brief §4, img19 (picture shown as is) |
| 14 | Needs you (as the example), then he answers in the Codex terminal himself and the sign rolls back up. | Brief §3; FC (clicks) |
| 15 | Settings with "Usage limit" on (brief picture), then the 85% warning on the sign; labels carry a small battery. | Brief §5, img05, img18; Perch page *Limit at 85%*; FC (show it enabled) |
| 16 | At the limit: the sign says so; the bird that hit it lies on its back, X eyes, tongue out; pointed at: "Back at 5:00 PM"; it pops back up when the limit lifts. | Brief §5, img06–07; Perch page *Hit the limit* (`knockedOut()` verbatim) |
| 17 | Option+X Murmuration: up to 20 agents (napping ones too, never one that needs you) burst out and swirl after the pointer; a click splits them; Option+X again sends them home. | Brief §7; FC. **Flying pose: Q8** |
| 18 | Bird Choir: double-click a perched bird → happy hop, ♪ floats up, its chirp (sound on). | Brief §7; FC |
| 19 | Bird Stack: drag a bird onto another, it sits on its head; higher ones sway more (topples after about 8 s; not shown). | Brief §7; FC. **Q9** |
| 20 | Egg Toss: press on the nest and pull; egg on a slingshot band with a dotted path; caught back in the nest; every 5th in a row golden with confetti. | Brief §7; FC. **Q10** |
| 21 | Flock Party from Play → Dance now (or by itself after a 15+ minute turn, at most every 10 minutes); Phoenix DJ, Boombox only here. | Brief §7, img11–14, img17; FC |
| 22 | The Phoenix (the app's sprite). Hatching animation not shown. | Brief §4; app `SPECIES.phoenix`. **Q11** |
| 23 | Seven homes, each with its perch and reaction while chats work. | Brief §6; Homes page; app `HOMES`, `PERCHES` |
| 24 | The window: Flock, Play, Settings; light and dark (brief pictures). The four app names appear as a title card, not as app UI. | Brief §8, img16–19; §9. **Q16** |
| 25 | Privacy: reads only what each app says it's doing; never sees messages, code or files; never approves anything. | Brief §9 |
| 26 | No chat working: the perch slides back to its stub; the nest's badge shows the day. | Brief §1, §4 |

## Open questions for the Flockmind chat

1. **New bird appearing:** when a chat starts, does its bird fly in, or just appear in its spot? The film shows it simply appearing.
2. **Slot order:** which end does a newly working bird take? The film fills from the home outwards.
3. **"+N" chip:** the film draws a dark pill with white "+N" at the perch tip, at bird height. Right look and position?
4. **Needs-you label:** while the bird hovers mid-screen, does it hold its red "Needs you" label, or does the label stay at its perch spot (Brief §3 says "on the perch its label turns red")? Film: the bird holds it. How far toward the middle does it go?
5. **Helpers:** the preview code draws at most 2 chicks; FC says up to 4, then "+N". Can we have the v1.1.79 sprite code for 3–4 chicks and that chip?
6. **Nest:** confirm the look drawn from the description (rope length, cup, egg sizes, badge) and where it hangs under the UFO, which hovers over grass.
7. **Menu-bar bird:** its look and exact text ("10 working"?). Left out until confirmed.
8. **Murmuration pose:** which sprite do flying birds use? Film uses the happy wings-out pose (`onit`).
9. **Bird Stack:** does a dragged bird keep its laptop? Film draws stacked birds without laptops.
10. **Egg Toss:** golden egg and confetti look; band colour.
11. **Phoenix:** is there a hatching animation to show?
12. **Settings picture:** the brief's Settings shows Claude Code, Codex, Usage limit and Cursor, but no Gemini CLI row. Is there a current picture with it?
13. **Size:** the film draws the home and birds at 1.25x desktop points (on a 1536-point screen). Is that right for "Normal" bird size?

## Removed after the verified facts

Your bird on the perch marked "You" (it sits by your chat box by default); labels over several birds at once; ribbons and speech bubbles; the sign dropping when a bird finishes; Boombox outside the party; a click that opens a specific chat or answers anything; the Murmuration picture with the retired home.
