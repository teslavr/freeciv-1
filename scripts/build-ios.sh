#!/bin/bash
# Builds the iOS app: scripts/build-ios.sh [sim|device|archive|upload]
#   archive  signed App Store archive in ios/build/Freeciv1.xcarchive (Xcode signs in the cloud)
#   upload   sends that archive to App Store Connect, where it appears in TestFlight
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

# The ad SDKs (about 1 GB) are downloaded once, for every kind of build
SPM=(-clonedSourcePackagesDirPath "$ROOT/ios/build/spm")

cd "$ROOT/ios/App"
xcodegen generate --quiet
# With an App Store Connect API key (~/.appstoreconnect/freeciv1.json, outside git) no Xcode sign-in is needed
AUTH=()
CONF="$HOME/.appstoreconnect/freeciv1.json"
if [ -f "$CONF" ]; then
  AUTH=(-authenticationKeyPath "$(plutil -extract keyPath raw "$CONF")" -authenticationKeyID "$(plutil -extract keyId raw "$CONF")"
        -authenticationKeyIssuerID "$(plutil -extract issuerId raw "$CONF")")
fi
if [ "$KIND" = sim ]; then
  xcodebuild -project FreecivApp.xcodeproj -scheme FreecivApp -configuration Debug -sdk iphonesimulator \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath "$ROOT/ios/build/dd" "${SPM[@]}" build -quiet
  ls -d "$ROOT/ios/build/dd/Build/Products/Debug-iphonesimulator/FreecivApp.app"
elif [ "$KIND" = device ]; then
  xcodebuild -project FreecivApp.xcodeproj -scheme FreecivApp -configuration Release -sdk iphoneos \
    -destination 'generic/platform=iOS' -derivedDataPath "$ROOT/ios/build/dd" "${SPM[@]}" -allowProvisioningUpdates build -quiet
  ls -d "$ROOT/ios/build/dd/Build/Products/Release-iphoneos/FreecivApp.app"
elif [ "$KIND" = archive ]; then
  rm -rf "$ROOT/ios/build/Freeciv1.xcarchive"
  xcodebuild -project FreecivApp.xcodeproj -scheme FreecivApp -configuration Release -destination 'generic/platform=iOS' \
    -archivePath "$ROOT/ios/build/Freeciv1.xcarchive" -derivedDataPath "$ROOT/ios/build/dd-release" "${SPM[@]}" -allowProvisioningUpdates "${AUTH[@]}" archive -quiet
  APP="$ROOT/ios/build/Freeciv1.xcarchive/Products/Applications/FreecivApp.app"
  # A release carries no debug code, no test hooks and the privacy manifest
  ! ls "$APP"/*.debug.dylib >/dev/null 2>&1 || { echo "debug dylib in the archive" >&2; exit 1; }
  [ -f "$APP/PrivacyInfo.xcprivacy" ] || { echo "no privacy manifest" >&2; exit 1; }
  plutil -p "$APP/Info.plist" | grep -E "CFBundleIdentifier|CFBundleShortVersionString|CFBundleVersion|GADApplicationIdentifier|AppodealAppKey"
  du -sh "$APP"
elif [ "$KIND" = upload ]; then
  xcodebuild -exportArchive -archivePath "$ROOT/ios/build/Freeciv1.xcarchive" -exportOptionsPlist "$ROOT/ios/ExportOptions.plist" \
    -exportPath "$ROOT/ios/build/export" -allowProvisioningUpdates "${AUTH[@]}"
fi
