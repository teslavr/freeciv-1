#!/bin/bash
# Frames the raw simulator screenshots (deps/apple/shots/raw-*) with captions for the App Store:
# docs/store/screenshots/<lang>/<device>-<n>.png. The captions are in docs/store/screenshots/captions.tsv.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
RAW="$ROOT/deps/apple/shots"
OUT="$ROOT/docs/store/screenshots"
# device  lang  n  raw file  caption   (tab-separated, # comments)
grep -v '^#' "$OUT/captions.tsv" | while IFS=$'\t' read -r dev lang n raw caption; do
  [ -n "$dev" ] || continue
  case "$dev" in iphone) W=1320; H=2868; K=.80 ;; ipad) W=2064; H=2752; K=.86 ;; esac
  mkdir -p "$OUT/$lang"
  # Pictures taken with the interface in that language, where there are any
  SRC="$RAW/raw-$dev"; [ -d "$RAW/raw-$dev-${lang%%-*}" ] && SRC="$RAW/raw-$dev-${lang%%-*}"
  T=$(python3 -c 'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))' "$caption")
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=1 \
    --window-size=$W,$H --virtual-time-budget=5000 --screenshot="$OUT/$lang/$dev-$n.png" \
    "file://$ROOT/design/store-shots/frame.html?w=$W&h=$H&k=$K&img=file://$SRC/$raw.png&t=$T" </dev/null >/dev/null 2>&1
  # No alpha channel, as App Store Connect wants
  sips -s format jpeg "$OUT/$lang/$dev-$n.png" --out "$OUT/$lang/$dev-$n.jpg" >/dev/null && rm "$OUT/$lang/$dev-$n.png"
  echo "$lang/$dev-$n.jpg"
done
