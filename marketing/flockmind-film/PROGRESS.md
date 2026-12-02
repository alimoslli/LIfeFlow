# Flockmind film: progress

Work folder: `marketing/flockmind-film/`. Outputs go to the session scratchpad
(`/tmp/claude-0/-home-user/77458121-78bd-5404-8e7b-4f5218da6002/scratchpad/`).

## Status (Dec 2)

1. **10-second style example: done.** `Flockmind - style example.mp4` (1080x1920, 30 fps, -14.1 LUFS, peak -1.5 dBFS)
   plus stills `flockmind-example-1.png` (bird at its laptop), `-2.png` (split: question in the terminal / bird flies over),
   `-3.png` (the sign with the question). Built with `./build.sh example "<path>"`.
2. **Storyboard v1: done.** `Flockmind - storyboard.png` and `.md` (26 shots, about 62 s, with the draft VO).
   Stills are drawn by `src/board.js` (same engine); composed by `python3 -I src/storyboard.py <dir>` from `src/storyboard.json`.
3. **TRUTH.md: done** (sources per shot + 13 open questions).
4. **GATE: waiting** for the fact-check by the Flockmind chat and the independent review. Do not build the full film until then.
5. Next: answer the open questions in TRUTH.md, update storyboard.json/board.js, then write `src/film.js` (reuse example.js
   patterns: CAM/TOP/BOT keys, splitFrame, scene()), the VO script `Flockmind - voiceover script.md`, and
   `./build.sh film "<scratchpad>/Flockmind - showcase film.mp4"`.

## How it works

- `src/engine.js`: world (1536x960 pt desktop) + 9:16 camera drawn straight into the frame (vector-sharp text), the app's
  perch/home/labels/sign (`perchScene`, the preview page's frame() on our camera), birds via the app's `birdSvg` frozen at
  exact times, nearest neighbour; window chrome, terminal text, pointer with overshoot, captions, wordmark; post: depth of
  field, glow, bloom, motion blur (skipped across cuts), grade; `splitFrame` for stacked cause/effect views.
- `src/world.js`: terminal/editor windows and typed lines. `src/example.js`: the example timeline. `src/board.js`: stills,
  the "+N" chip, nest and egg (built from the Flockmind chat's description; see TRUTH.md Q3, Q6).
- `src/app-core.js`, `src/app-ui.js`: copied verbatim from `../flockagents/src` (extracted from the preview page). Never edit.
- `src/render.mjs <tl> [stills f...]`: Playwright (from `../studio`), renders in 30-frame chunks to `out/<tl>/chunks`.
  **Resumable:** existing chunks are skipped; after editing a timeline delete the affected chunks (chunk k = frames 30k..30k+29).
- `src/audio.py <tl>`: music bed (120 BPM, oscillators) + quiet foley from `out/<tl>/cues.json`; `build.sh` does two-pass
  loudnorm to -14 LUFS / -1.5 dBTP and muxes.
- Timing: the example renders in about 2.5 min per 10 s on this machine (4 cores).
