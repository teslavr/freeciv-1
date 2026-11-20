#!/bin/bash
# Quick cycle for the emulator: rebuild, install, start. Pass "ui" to skip the native build.
set -euo pipefail
source "$(dirname "$0")/env.sh"
ADB="$ANDROID_HOME/platform-tools/adb"
if [ "${1:-}" != "ui" ]; then
  "$ROOT/scripts/build-freeciv.sh" > "$ROOT/deps/build-freeciv.log" 2>&1 || { grep -n "error:\|FAILED\|undefined" "$ROOT/deps/build-freeciv.log" | head -30; exit 1; }
fi
"$ROOT/scripts/build-apk.sh" > "$ROOT/deps/build-apk.log" 2>&1 || { tail -30 "$ROOT/deps/build-apk.log"; exit 1; }
"$ADB" install -r "$ROOT/android/app/build/outputs/apk/debug/app-debug.apk" | tail -1
"$ADB" shell am force-stop org.freeciv.android
"$ADB" logcat -c
"$ADB" shell am start -n org.freeciv.android/.FreecivActivity | tail -1
