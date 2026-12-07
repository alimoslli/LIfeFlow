#!/bin/sh
# Usage: sh run.sh <out-dir>   (from the repo root; needs google-chrome and the repo's node_modules)
set -e
npx tsx docs/design/2026-12-07-iphone-widget/src/pages.ts "$1"
npx tsx docs/design/2026-12-07-iphone-widget/src/pages2.ts "$1"
npx tsx docs/design/2026-12-07-iphone-widget/src/pages4.ts "$1"
node docs/design/2026-12-07-iphone-widget/src/shot.mjs "$1"
