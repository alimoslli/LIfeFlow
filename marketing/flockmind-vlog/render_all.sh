#!/usr/bin/env bash
# Render both bookends at full quality, resumable (finished frames are skipped), in chunks of 20 frames.
#   ./render_all.sh [out_dir] [samples]
set -uo pipefail
cd "$(dirname "$0")"
OUT="${1:-/tmp/claude-0/-home-user/77458121-78bd-5404-8e7b-4f5218da6002/scratchpad/flockmind-vlog}"
SAMPLES="${2:-24}"
mkdir -p "$OUT/making-of"
LOG="$OUT/making-of/render_log.txt"
for shot in open end; do
  for start in $(seq 0 20 119); do
    end=$((start + 19)); [ $end -gt 119 ] && end=119
    xvfb-run -a -s "-screen 0 1280x720x24" python3 blender/bookends.py -- --shot $shot --range $start $end --samples "$SAMPLES" --out "$OUT" 2>&1 \
      | grep --line-buffered -E "^FRAME|Error|Traceback" | while read -r line; do echo "$(date +%H:%M:%S) $line" | tee -a "$LOG"; done
  done
done
echo "$(date +%H:%M:%S) ALL_DONE" | tee -a "$LOG"
