#!/bin/bash
# Builds the debug APK from the prepared native libraries and game data.
set -euo pipefail
source "$(dirname "$0")/env.sh"

rm -rf "$ROOT/android/app/src/main/java/org/libsdl"
mkdir -p "$ROOT/android/app/src/main/assets/ui"
sed 's#^</html>#<script src="native.js"></script>\n</html>#' "$ROOT/design/prototype.html" > "$ROOT/android/app/src/main/assets/ui/index.html"
cp "$ROOT/design/native.js" "$ROOT/android/app/src/main/assets/ui/native.js"
# The font ships with the app instead of coming from the network
mkdir -p "$ROOT/android/app/src/main/assets/ui/fonts"
cp "$ROOT"/design/fonts/*.woff2 "$ROOT/android/app/src/main/assets/ui/fonts/"
cp "$ROOT/design/fonts/fonts.css" "$ROOT/android/app/src/main/assets/ui/fonts.css"
sed -i '' 's#<link rel="stylesheet" href="https://fonts.googleapis.com/[^"]*">#<link rel="stylesheet" href="fonts.css">#' "$ROOT/android/app/src/main/assets/ui/index.html"
echo "sdk.dir=$ANDROID_HOME" > "$ROOT/android/local.properties"

cd "$ROOT/android"
./gradlew --no-daemon assembleDebug
ls -la app/build/outputs/apk/debug/
