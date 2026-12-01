#!/bin/bash
# Renders design/icon/icon.html into the app icon.
#   scripts/build-icon.sh          the iOS icon (1024 px, no transparency, as the App Store wants)
#   scripts/build-icon.sh android  the Android adaptive icon: a background and a foreground layer per density
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP="$(mktemp -d)"
if [ "${1:-}" = android ]; then
  RES="$ROOT/android/app/src/main/res"
  for layer in bg fg; do
    "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=1 \
      --default-background-color=00000000 --window-size=1024,1024 --virtual-time-budget=120000 \
      --screenshot="$TMP/$layer.png" "file://$ROOT/design/icon/icon.html?layer=$layer" >/dev/null 2>&1
  done
  # 108 dp a side at each density
  for d in mdpi:108 hdpi:162 xhdpi:216 xxhdpi:324 xxxhdpi:432; do
    mkdir -p "$RES/mipmap-${d%%:*}"
    sips -z "${d##*:}" "${d##*:}" "$TMP/bg.png" --out "$RES/mipmap-${d%%:*}/ic_launcher_background.png" >/dev/null
    sips -z "${d##*:}" "${d##*:}" "$TMP/fg.png" --out "$RES/mipmap-${d%%:*}/ic_launcher_foreground.png" >/dev/null
  done
  mkdir -p "$RES/mipmap-anydpi-v26"
  cat > "$RES/mipmap-anydpi-v26/ic_launcher.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<!-- Drawn by scripts/build-icon.sh android from design/icon/icon.html -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
XML
  rm -rf "$TMP"; ls "$RES"/mipmap-*; exit 0
fi
OUT="$ROOT/ios/App/Sources/Assets.xcassets/AppIcon.appiconset"
mkdir -p "$OUT"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=1 \
  --window-size=1024,1024 --virtual-time-budget=120000 --screenshot="$TMP/icon.png" "file://$ROOT/design/icon/icon.html" >/dev/null 2>&1
# The App Store refuses icons with an alpha channel
sips -s format jpeg "$TMP/icon.png" --out "$TMP/icon.jpg" >/dev/null && sips -s format png "$TMP/icon.jpg" --out "$OUT/icon-1024.png" >/dev/null
cat > "$OUT/Contents.json" <<'JSON'
{
  "images" : [ { "filename" : "icon-1024.png", "idiom" : "universal", "platform" : "ios", "size" : "1024x1024" } ],
  "info" : { "author" : "xcode", "version" : 1 }
}
JSON
printf '{\n  "info" : { "author" : "xcode", "version" : 1 }\n}\n' > "$OUT/../Contents.json"
rm -rf "$TMP"
sips -g pixelWidth -g pixelHeight -g hasAlpha "$OUT/icon-1024.png"
