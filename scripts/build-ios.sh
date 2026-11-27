#!/bin/bash
# Builds the iOS app: scripts/build-ios.sh [sim|device]
# Needs the engine from scripts/build-apple.sh (iossim, ios) and the game data that
# scripts/build-freeciv.sh stages in deps/build/data-stage.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KIND="${1:-sim}"
UI="$ROOT/ios/build/ui"
DATA="$ROOT/deps/build/data-stage/freeciv"
[ -d "$DATA" ] || { echo "No game data in $DATA: run scripts/build-freeciv.sh once" >&2; exit 1; }

"$ROOT/scripts/stage-ui.sh" "$UI"
# The game data goes beside the page: the engine reads it there, and the page shows its flags
rm -rf "$UI/freeciv"
cp -R "$DATA" "$UI/freeciv"

cd "$ROOT/ios/App"
xcodegen generate --quiet
if [ "$KIND" = sim ]; then
  xcodebuild -project FreecivApp.xcodeproj -scheme FreecivApp -configuration Debug -sdk iphonesimulator \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath "$ROOT/ios/build/dd" build -quiet
  ls -d "$ROOT/ios/build/dd/Build/Products/Debug-iphonesimulator/FreecivApp.app"
else
  xcodebuild -project FreecivApp.xcodeproj -scheme FreecivApp -configuration Release -sdk iphoneos \
    -destination 'generic/platform=iOS' -derivedDataPath "$ROOT/ios/build/dd" -allowProvisioningUpdates build -quiet
  ls -d "$ROOT/ios/build/dd/Build/Products/Release-iphoneos/FreecivApp.app"
fi
