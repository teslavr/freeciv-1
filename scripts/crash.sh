#!/bin/bash
# Prints the last native crash from the device with symbols.
source "$(dirname "$0")/env.sh"
ADB="$ANDROID_HOME/platform-tools/adb"
"$ADB" logcat -d | grep "F DEBUG" | grep -E "signal |Abort message" | tail -2 | cut -c40-200
for a in $("$ADB" logcat -d | grep "F DEBUG" | grep "libfreeciv-client" | sed -E 's/.*pc ([0-9a-f]+).*/\1/' | head -${1:-12}); do
  "$TOOLCHAIN/bin/llvm-symbolizer" -e "$ROOT/deps/build/freeciv/libfreeciv-stub.so" 0x$a | head -1
done
