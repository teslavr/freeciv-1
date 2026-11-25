# Freeciv for Android

Freeciv 3.2.6 on an Android phone in portrait mode, offline, with an interface made for fingers.
Rules, AI, map generation, pathfinding, savegames and translations are all real Freeciv: its server
runs on the phone, and its client logic runs without its graphics behind a new interface.
Licensed under GPL v2 or later, like Freeciv itself. If you share the APK, share this source with it.

## How it fits together

    WebView (design/prototype.html + design/native.js)
       | tab-separated commands, JSON state changes
    Freeciv client without graphics (android/native/bridge.c + client/gui-stub)
       | Freeciv network protocol over localhost
    freeciv-server (AI, rules, map generator)

`bridge.c` compares the game state with what the page already has and sends only the differences.

## Build

Needs Android Studio with NDK 27.1.12297006, plus `brew install meson ninja pkg-config cmake node`.

    git clone --depth 1 --branch R3_2_6 https://github.com/freeciv/freeciv.git freeciv
    scripts/build-deps.sh
    scripts/dev.sh

`scripts/dev.sh` rebuilds, installs on the connected device or emulator and starts the game.
`scripts/dev.sh ui` skips the native build when only the page changed.

The units and towns are pictures of solid models. The build renders them with `scripts/build-sprites.js`
into `design/sprites/` the first time and after a model changed, which takes a few minutes.

## Layout

- `android/native/`: the bridge between the client and the page
- `scripts/apply-patches.py`: every change made to the Freeciv source
- `shim/icu`, `shim/intl`: small replacements for ICU and gettext
- `scripts/po2mo.py`: compiles Freeciv's Russian translations without gettext tools
- `android/`: Gradle project; `FreecivActivity` unpacks game data and hosts the WebView
- `design/native.js`: connects the interface to the client, replacing the simulated game
- `design/models.js`: the solid models of every unit and town, and the renderer that draws them
- `scripts/build-sprites.js`: renders those models into the pictures the game ships

## Controls

- Tap a unit: select it. Swipe from a unit: send it to the tile under the finger
- Tap a tile with a unit selected: show the path, tap it again to go
- Swipe on the map: scroll. Pinch or +/-: zoom. Hold: tile details
- Numbers on the path: the turn each stretch ends on, and the total at the target

## Testing

On a device or emulator, with the game running:

- `scripts/wv.py 'return G.turn'` runs JavaScript in the page
- `scripts/play.py` plays a scripted opening, `scripts/autoplay.py 40` plays forty turns against the AI
- `scripts/aitrial.py hard novice,novice,cheating,cheating` plays games of AI players alone on a server built for this computer by `scripts/build-host-server.sh` and prints how each level did: 200 turns take seconds
- `scripts/pathcheck.py` compares the turn numbers on paths with real movement
- `scripts/startcheck.py` tries every way into a game: from the menu, over a running game, loading
- `scripts/explorecheck.py [turns] [size]` plays turns with all units exploring and prints routes, straight runs and a map of what is open
- `scripts/crash.sh` prints the last native crash with symbols

In a browser, `design/prototype.html` runs on its own small simulated game, used to test the interface:

    python3 scripts/serve-prototype.py

Open http://localhost:8765/, then run this in the browser console:

    eval(await fetch('/ui-test.js').then(r => r.text())); await runUiTest()
