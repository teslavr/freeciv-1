#!/bin/bash
# Renders design/icon/icon.html into the iOS app icon (1024 px, no transparency, as the App Store wants)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/ios/App/Sources/Assets.xcassets/AppIcon.appiconset"
mkdir -p "$OUT"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP="$(mktemp -d)"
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
