#!/usr/bin/env bash
# Build a timeline end to end: frames (resumable chunks) -> sound -> -14 LUFS -> mux.
#   ./build.sh example "<output.mp4>"     ./build.sh film "<output.mp4>"
# Re-running continues where it stopped: finished 1-second chunks in out/<tl>/chunks are kept.
# To redo frames after an edit, delete out/<tl>/chunks first.
set -euo pipefail
cd "$(dirname "$0")"
TL="${1:-example}"; OUTFILE="${2:-out/$TL/$TL.mp4}"
node src/render.mjs "$TL"
python3 -I src/audio.py "$TL"
cd "out/$TL"
M=$(ffmpeg -hide_banner -i mix.wav -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p')
P=$(echo "$M" | python3 -c "import json,sys;d=json.load(sys.stdin);print(':'.join(f'{k}={d[v]}' for k,v in [('measured_I','input_i'),('measured_TP','input_tp'),('measured_LRA','input_lra'),('measured_thresh','input_thresh'),('offset','target_offset')]))")
ffmpeg -y -hide_banner -loglevel error -i mix.wav -af "loudnorm=I=-14:TP=-1.5:LRA=11:$P:linear=true" -ar 48000 final.wav
cd - >/dev/null
ffmpeg -y -hide_banner -loglevel error -i "out/$TL/video.mp4" -i "out/$TL/final.wav" -map 0:v -map 1:a -c:v libx264 -preset slow -crf 15 -pix_fmt yuv420p -profile:v high -c:a aac -b:a 256k -movflags +faststart -shortest "$OUTFILE"
ffmpeg -hide_banner -i "$OUTFILE" -af ebur128=peak=true -f null - 2>&1 | grep -E " I:| Peak:" | tail -2
echo "wrote $OUTFILE"
