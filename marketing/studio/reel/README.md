# Real-footage reels (free)

Phone footage in, a TikTok/Reels-ready 9:16 cut out. No generation, no credits.

1. **Ingest** (download from Drive, upright 1080x1920 30 fps, iPhone HDR tone-mapped, word-level transcript, contact sheet):
   `python3 reel/ingest.py <project> <drive-file-id>=<name> [...]`
   Drive files download from `drive.usercontent.google.com` (must be reachable by the session). Speech-to-text is
   faster-whisper `small.en` on the CPU (`REEL_WHISPER` to change); the model comes from Hugging Face with `HF_HUB_DISABLE_XET=1`.
2. **Read** `reel/projects/<project>/clips.json` (every clip's words) and the `*.sheet.jpg` contact sheets, pick the moments.
3. **Plan** a `plan.json` (see the top of `cut.py`): picks, hook, keywords, caption fixes, tags, app overlays, outro.
   `python3 reel/cut.py <project> <plan.json>` prints the timeline with what is said in each piece.
4. **Render** `npm run reel -- <project> <edit-id> [--preview]` -> `reel/projects/<project>/renders/<edit-id>.mp4` (-14 LUFS).
5. **Check** `python3 critic/critic.py <render> --out ...` and watch it with sound before it goes to the owner.

Rules: captions are what people actually said (check against the audio); every person on camera agreed to be posted;
only real app features; no em dashes in on-screen text; the owner posts.
