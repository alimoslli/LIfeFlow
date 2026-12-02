#!/usr/bin/env bash
# Render the animatic's 3D shots (low quality: 40% resolution, 4 samples, every 2nd frame held).
set -euo pipefail
cd "$(dirname "$0")/.."
for s in wait scroll reveal lookaway warm payoff; do
  xvfb-run -a -s "-screen 0 1280x720x24" python3 blender/film3d.py -- --shot "$s" --res 40 --samples 4 --step 2 2>&1 | grep --line-buffered -E "FRAME|RENDER_TIMES|Error|Trace"
done
echo ANIMATIC_3D_DONE
