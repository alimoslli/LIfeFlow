#!/usr/bin/env bash
# The rough animatic of the full film, end to end (low quality 3D), plus the storyboard.
#   ./build_animatic.sh [out.mp4] [storyboard.png] [storyboard.md]
set -euo pipefail
cd "$(dirname "$0")"
OUTFILE="${1:-out/film/Flockmind animatic.mp4}"
node film/render_film.mjs textures --scale 0.5
film/render_3d_animatic.sh
node film/render_film.mjs stills
node film/storyboard.mjs "${2:-out/film/storyboard.png}" "${3:-out/film/storyboard.md}"
node film/render_film.mjs video
python3 -I sound/sfx.py film
ffmpeg -y -hide_banner -loglevel error -i out/film/video.mp4 -i out/film/audio.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -movflags +faststart -shortest "$OUTFILE"
echo "wrote $OUTFILE"
