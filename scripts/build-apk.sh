#!/bin/bash
# Builds the debug APK from the prepared native libraries and game data.
set -euo pipefail
source "$(dirname "$0")/env.sh"

rm -rf "$ROOT/android/app/src/main/java/org/libsdl"
mkdir -p "$ROOT/android/app/src/main/assets/ui"
sed 's#^</html>#<script src="native.js"></script>\n</html>#' "$ROOT/design/prototype.html" > "$ROOT/android/app/src/main/assets/ui/index.html"
cp "$ROOT/design/native.js" "$ROOT/android/app/src/main/assets/ui/native.js"
# Interface languages: the switch and one dictionary per language
cp "$ROOT/design/i18n.js" "$ROOT/android/app/src/main/assets/ui/i18n.js"
rm -rf "$ROOT/android/app/src/main/assets/ui/lang"
mkdir -p "$ROOT/android/app/src/main/assets/ui/lang"
cp "$ROOT"/design/lang/*.js "$ROOT/android/app/src/main/assets/ui/lang/" 2>/dev/null || true
# The font ships with the app instead of coming from the network
mkdir -p "$ROOT/android/app/src/main/assets/ui/fonts"
cp "$ROOT"/design/fonts/*.woff2 "$ROOT/android/app/src/main/assets/ui/fonts/"
cp "$ROOT/design/fonts/fonts.css" "$ROOT/android/app/src/main/assets/ui/fonts.css"
sed -i '' 's#<link rel="stylesheet" href="https://fonts.googleapis.com/[^"]*">#<link rel="stylesheet" href="fonts.css">#' "$ROOT/android/app/src/main/assets/ui/index.html"
# The units and towns are pictures of the models in design/models.js; they are rendered again when a model changed
if [ ! -f "$ROOT/design/sprites/index.js" ] || [ "$ROOT/design/models.js" -nt "$ROOT/design/sprites/index.js" ] || [ "$ROOT/scripts/build-sprites.js" -nt "$ROOT/design/sprites/index.js" ]; then
  node "$ROOT/scripts/build-sprites.js"
fi
rm -rf "$ROOT/android/app/src/main/assets/ui/sprites"
mkdir -p "$ROOT/android/app/src/main/assets/ui/sprites"
cp "$ROOT"/design/sprites/*.png "$ROOT/design/sprites/index.js" "$ROOT/android/app/src/main/assets/ui/sprites/"
echo "sdk.dir=$ANDROID_HOME" > "$ROOT/android/local.properties"

cd "$ROOT/android"
./gradlew --no-daemon assembleDebug
ls -la app/build/outputs/apk/debug/
