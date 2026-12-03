#!/bin/bash
# Raw App Store pictures of the game in every language, from the two screenshot simulators (debug build):
# deps/apple/shots/raw-<iphone|ipad>-<lang>/. Then scripts/build-shots.sh frames them with captions.
#   scripts/take-shots.sh <iphone|ipad> [lang ...]
# Before: scripts/build-ios.sh sim, boot the simulator, install the app. The game shown is the saved one in deps/apple/shots.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEV="$1"; shift
case "$DEV" in iphone) export SIM=D4F99AA0-60A8-4BE9-B1C6-77336454F3D8 ;; ipad) export SIM=677B7A11-6D87-40A1-954A-1D25E5AF9912 ;; esac
APP=app.freeciv1
LANGS=("$@"); [ ${#LANGS[@]} -gt 0 ] || LANGS=(en ru de fr es pt it pl uk tr id ja ko zh)
js() { WAIT="${W:-30}" python3 "$ROOT/ios/host/simjs.py" "$1"; }
SAVES="$(xcrun simctl get_app_container "$SIM" $APP data)/Library/Application Support/freeciv/.freeciv/saves"
mkdir -p "$SAVES"; cp "$ROOT"/deps/apple/shots/*manual.sav.gz "$SAVES/"
for l in "${LANGS[@]}"; do
  OUT="$ROOT/deps/apple/shots/raw-$DEV-$l"; mkdir -p "$OUT"
  shot() { sleep "${2:-2}"; xcrun simctl io "$SIM" screenshot "$OUT/$1.png" >/dev/null 2>&1 || echo "no picture $l/$1"; }
  xcrun simctl terminate "$SIM" $APP 2>/dev/null
  xcrun simctl spawn "$SIM" defaults write $APP lang "$l"
  xcrun simctl launch "$SIM" $APP >/dev/null; sleep 10
  W=150 js "const sleep = ms => new Promise(r => setTimeout(r, ms)); tips.on = false; send('saves'); await sleep(800);
    ACT.loadName(S.saves.find(s => /manual/.test(s.name)).name);
    for (let i = 0; i < 300 && !(ui.screen === 'game' && G && G.cities.length); i++) await sleep(200);
    await sleep(3000); if (!document.querySelector('#modal').hidden) closeModal(); ACT.deselect();
    const r = G.cities.find(c => /Rom|Рим/.test(c.name)) || G.cities[0]; centerOn(r.x, r.y + 1, false); render();
    return [I18N.lang, r.name, G.turn, [...I18N.missing].length]"
  shot 1-map 4
  js "openCity((G.cities.find(c => /Rom|Рим/.test(c.name)) || G.cities[0]).id); return 1" >/dev/null; shot 3-city 3
  js "ui.screen = 'research'; ui.from = ['game']; render(); return 1" >/dev/null; shot 4-research 2
  [ "$DEV" = iphone ] || continue
  js "ui.screen = 'diplomacy'; ui.from = ['game']; render(); return 1" >/dev/null; shot 5-nations 2
  js "ui.screen = 'game'; ui.from = []; render(); const r = G.cities.find(c => /Veii|Вейи/.test(c.name)) || G.cities[1]; cam.z = 1.7; centerOn(r.x + 1, r.y, false); ACT.deselect(); render(); return 1" >/dev/null; shot 2-close 4
  js "ACT.newGameOpen(); await new Promise(r => setTimeout(r, 300)); goTo('nations'); const n = NATIONS.find(n => n[10] === 'Roman'); ui.region = n[9][0]; ui.pick = NATIONS.indexOf(n); render(); return 1" >/dev/null; shot 6-nationpick 3
done
