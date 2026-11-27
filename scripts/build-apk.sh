#!/bin/bash
# Builds the debug APK from the prepared native libraries and game data.
set -euo pipefail
source "$(dirname "$0")/env.sh"

rm -rf "$ROOT/android/app/src/main/java/org/libsdl"
"$ROOT/scripts/stage-ui.sh" "$ROOT/android/app/src/main/assets/ui"
echo "sdk.dir=$ANDROID_HOME" > "$ROOT/android/local.properties"

cd "$ROOT/android"
./gradlew --no-daemon assembleDebug
ls -la app/build/outputs/apk/debug/
