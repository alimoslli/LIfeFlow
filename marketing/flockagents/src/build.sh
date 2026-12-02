#!/usr/bin/env bash
# Rebuild everything: frames -> video, sound -> -14 LUFS, mux. Retime by editing SHOTS / VO at the top of src/film.js.
set -euo pipefail
cd "$(dirname "$0")/.."
OUTFILE="${1:-/tmp/claude-0/-home-user/77458121-78bd-5404-8e7b-4f5218da6002/scratchpad/FlockAgents - launch video (draft).mp4}"
python3 -I src/extract.py
node src/render.mjs
python3 -I src/audio.py
cd out
ffmpeg -y -hide_banner -loglevel error -i mix.wav -af "volume=7.8dB,alimiter=limit=0.79:attack=3:release=60:level=false" -ar 48000 lim.wav
M=$(ffmpeg -hide_banner -i lim.wav -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p')
P=$(echo "$M" | python3 -c "import json,sys;d=json.load(sys.stdin);print(':'.join(f'{k}={d[v]}' for k,v in [('measured_I','input_i'),('measured_TP','input_tp'),('measured_LRA','input_lra'),('measured_thresh','input_thresh'),('offset','target_offset')]))")
ffmpeg -y -hide_banner -loglevel error -i lim.wav -af "loudnorm=I=-14:TP=-1.5:LRA=11:$P:linear=true" -ar 48000 final.wav
ffmpeg -y -hide_banner -loglevel error -i video.mp4 -i final.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart -shortest "$OUTFILE"
ffmpeg -hide_banner -i "$OUTFILE" -af ebur128=peak=true -f null - 2>&1 | grep -E " I:| Peak:" | tail -2
