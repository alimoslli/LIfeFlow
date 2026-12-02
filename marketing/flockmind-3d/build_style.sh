#!/usr/bin/env bash
# The 5-second style test, end to end: screen frames -> 3D frames (EEVEE + lens post) -> sound -> H.264.
#   ./build_style.sh [out.mp4] [samples]
set -euo pipefail
cd "$(dirname "$0")"
OUTFILE="${1:-out/Flockmind 3D style test.mp4}"
SAMPLES="${2:-12}"
node screen/render_screen.mjs
xvfb-run -a -s "-screen 0 1280x720x24" python3 blender/scene.py -- --range 0 149 --res 100 --samples "$SAMPLES" --out out/frames --save out/style_test.blend | grep -E "FRAME|BUILD"
python3 -I sound/sfx.py style
ffmpeg -y -hide_banner -loglevel error -framerate 30 -i out/frames/f%04d.png -i out/style_audio.wav -map 0:v -map 1:a \
  -c:v libx264 -preset slow -crf 15 -pix_fmt yuv420p -tune film -c:a aac -b:a 192k -movflags +faststart -shortest "$OUTFILE"
echo "wrote $OUTFILE"
