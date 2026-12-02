# Flockmind film: progress

Work folder: `marketing/flockmind-film/`. Outputs: `/tmp/claude-0/-home-user/77458121-78bd-5404-8e7b-4f5218da6002/scratchpad/`.

## Status (Dec 2)

1. **Style example v1**: built; reviewed at 5.5/10 (`Flockmind - review.md`).
2. **Fact-checks:** Flockmind chat FC and FC2 applied; the brief and perch page were re-read after the app change
   (new pictures saved in `brief/`, the old ones in `brief/v1`).
3. **Style example v2: done.** Same path: `Flockmind - style example.mp4` + `flockmind-example-1..3.png`.
   - Near-black base, one bloom, grain, boxless title cards, no subtitle pills.
   - Napping birds at the start; macro pan with command cards; a look-away beat; a full-frame follow to the hero
     needs-you bird (352 px, 1.5x as in the app).
   - The sign held to read; the click rolls the sign up and raises the Codex terminal; the wordmark held for 1.5 s.
   - Sound: a dip, a hit, a two-note phrase, a thud and a click.
4. **Storyboard v2**: 15 shots, 44.5 s, opening on "Needs you". Data in `src/storyboard.json`; stills are taken from the film
   (`python3 -I src/storyboard.py <dir> <film.mp4>`).
5. **TRUTH.md v2: done.** **VO script: done** (`Flockmind - voiceover script.md`, also copied here).
6. **Full film: done.** `Flockmind - showcase film.mp4`: 44.5 s, 1080x1920, 30 fps, -14.4 LUFS, LRA 5.6 LU, peak -1.2 dBFS.
   `src/film.js`, built with `./build.sh film "<scratchpad>/Flockmind - showcase film.mp4"`, in 45 resumable chunks
   (about 20 s each, 15 min in all).
7. **Final polish (after FC3): done.** Changes:
   - The flight curve.
   - The menu bar shows "1 needs you" during needs-you.
   - The bird flies back after the click.
   - The reveal is reframed (menu bar "10", home, perch, wordmark; no murky wide shot).
   - No dead air at 37 s, 39.5 s or 42 s.
   - Push-ins: stretch Z 4.6, egg Z 5.0, the limit bird Z 5.2.
   - Re-rendered only the changed chunks; same output path.
8. **Next, if asked:** the owner's VO recording (timings in the VO script); answers to TRUTH.md "Still open";
   Bird Choir, Bird Stack and a "You" bird, if the owner wants every game back in.

## How it works

- `src/engine.js`: the world (a 1536x960 pt desktop) and a 9:16 camera drawn straight into the frame, so text stays sharp.
  - `perchScene` is the preview's frame() on our camera; birds are the app's `birdSvg`, frozen at exact times.
  - Also windows, terminal text, the pointer, title cards, termCard and the wordmark.
  - Post: back/front/hero layers with blur and dim, a single bloom, bloom on bright edges, motion blur (skipped on cuts,
    longer for whips), a vignette and grain.
- `src/world.js`: terminal and editor windows. `src/example.js`: the 10 s example. `src/film.js`: the full film.
  - In `film.js`, `perchAt(T)` holds the perch rules (FC2 order, nappers, the chip); `nest()`, `plusChip()`, `pxEgg()`,
    `flyingBird()` and `menuBird()` follow the FC2 specs.
- `src/app-core.js`, `src/app-ui.js`: verbatim from the preview page. Never edit.
- `src/render.mjs <tl> [stills f…]`: renders through Playwright in 30-frame chunks in `out/<tl>/chunks`.
  - Existing chunks are skipped, so re-running resumes.
  - After an edit, delete the chunks that cover the changed frames (chunk k = frames 30k–30k+29).
- `src/audio.py <tl>`: the music bus (section levels, ducking) and the foley bus, with reverb and an air shelf.
  `build.sh` normalises to -14 LUFS / -1.5 dBTP and muxes.
