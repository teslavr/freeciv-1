#!/bin/bash
# Puts the phone interface (design/) together in one folder: scripts/stage-ui.sh <folder>
# Used by build-apk.sh (Android assets) and build-ios.sh (the iOS app bundle).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
UI="$1"
mkdir -p "$UI"
# native.js connects the page to the engine; store.js adds purchases and ads (they only exist in the iOS app);
# stats.js sends anonymous statistics once the player agrees
sed 's#^</html>#<script src="native.js"></script>\n<script src="store.js"></script>\n<script src="stats.js"></script>\n</html>#' "$ROOT/design/prototype.html" > "$UI/index.html"
cp "$ROOT/design/native.js" "$ROOT/design/store.js" "$ROOT/design/stats.js" "$UI/"
# Interface languages: the switch and one dictionary per language
cp "$ROOT/design/i18n.js" "$UI/i18n.js"
rm -rf "$UI/lang"
mkdir -p "$UI/lang"
cp "$ROOT"/design/lang/*.js "$UI/lang/" 2>/dev/null || true
# The font ships with the app instead of coming from the network
mkdir -p "$UI/fonts"
cp "$ROOT"/design/fonts/*.woff2 "$UI/fonts/"
cp "$ROOT/design/fonts/fonts.css" "$UI/fonts.css"
sed -i '' 's#<link rel="stylesheet" href="https://fonts.googleapis.com/[^"]*">#<link rel="stylesheet" href="fonts.css">#' "$UI/index.html"
# The units and towns are pictures of the models in design/models.js; they are rendered again when a model changed
if [ ! -f "$ROOT/design/sprites/index.js" ] || [ "$ROOT/design/models.js" -nt "$ROOT/design/sprites/index.js" ] || [ "$ROOT/scripts/build-sprites.js" -nt "$ROOT/design/sprites/index.js" ]; then
  node "$ROOT/scripts/build-sprites.js"
fi
rm -rf "$UI/sprites"
mkdir -p "$UI/sprites"
cp "$ROOT"/design/sprites/*.png "$ROOT/design/sprites/index.js" "$UI/sprites/"
