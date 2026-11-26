#!/bin/bash
# Cross-compiles the Freeciv stub client and server, then packs the game data.
set -euo pipefail
source "$(dirname "$0")/env.sh"

python3 "$ROOT/scripts/apply-patches.py"

# gettext for the game's translations
"$TOOLCHAIN/bin/${TRIPLE}${API}-clang" -O2 -c "$ROOT/shim/intl/libintl.c" -o "$PREFIX/lib/libintl.o"
rm -f "$PREFIX/lib/libintl.a"
"$TOOLCHAIN/bin/llvm-ar" rcs "$PREFIX/lib/libintl.a" "$PREFIX/lib/libintl.o"
cp "$ROOT/shim/intl/libintl.h" "$PREFIX/include/libintl.h"

BUILD="$ROOT/deps/build/freeciv"
INSTALL="$ROOT/deps/fc-install"
CROSS="$ROOT/deps/build/android-cross.ini"
mkdir -p "$(dirname "$CROSS")"

cat > "$CROSS" <<EOF
[binaries]
c = '$TOOLCHAIN/bin/${TRIPLE}${API}-clang'
cpp = '$TOOLCHAIN/bin/${TRIPLE}${API}-clang++'
ar = '$TOOLCHAIN/bin/llvm-ar'
strip = '$TOOLCHAIN/bin/llvm-strip'
ranlib = '$TOOLCHAIN/bin/llvm-ranlib'
pkg-config = '$(command -v pkg-config)'
tolua = '$ROOT/deps/host/tolua'

[host_machine]
system = 'android'
cpu_family = 'aarch64'
cpu = 'aarch64'
endian = 'little'

[properties]
cross_lib_path = '$PREFIX/lib'
cross_inc_path = '$PREFIX/include'
pkg_config_libdir = '$PREFIX/lib/pkgconfig'

[built-in options]
c_args = ['-I$PREFIX/include']
c_link_args = ['-L$PREFIX/lib']
EOF

export PKG_CONFIG_LIBDIR="$PREFIX/lib/pkgconfig"

if [ -f "$BUILD/build.ninja" ] && ! grep -q "freeciv-stub" "$BUILD/build.ninja"; then
  rm -rf "$BUILD"
fi
if [ ! -f "$BUILD/build.ninja" ]; then
  meson setup "$BUILD" "$ROOT/freeciv" \
    --cross-file "$CROSS" \
    --prefix "$INSTALL" \
    -Ddefault_library=static \
    -Dbuildtype=release \
    -Dclients=stub \
    -Dfcmp=[] \
    -Dtools=[] \
    -Daudio=none \
    -Dnls=true \
    -Dreadline=false \
    -Dmwand=false \
    -Dsyslua=false
fi

meson configure "$BUILD" -Dnls=true
ninja -C "$BUILD" -j "$JOBS" install

STRIP="$TOOLCHAIN/bin/llvm-strip"
mkdir -p "$JNILIBS"
rm -f "$JNILIBS/libfreeciv-sdl2.so" "$JNILIBS/libSDL2.so" "$JNILIBS/libSDL2_image.so" "$JNILIBS/libSDL2_ttf.so"
cp "$BUILD/libfreeciv-stub.so" "$JNILIBS/libfreeciv-client.so"
cp "$BUILD/freeciv-server" "$JNILIBS/libfreeciv-server.so"
"$STRIP" "$JNILIBS/libfreeciv-client.so" "$JNILIBS/libfreeciv-server.so"

# Game data goes into the APK as one archive. Hex tilesets, scenarios and music
# are left out for now to keep the first builds small.
ASSETS="$ROOT/android/app/src/main/assets"
STAGE="$ROOT/deps/build/data-stage"
rm -rf "$STAGE"; mkdir -p "$STAGE" "$ASSETS"
cp -R "$INSTALL/share/freeciv/" "$STAGE/freeciv/"
# The interface draws everything itself, so only what the client's bookkeeping loads stays:
# one tileset, the rulesets in use and small flags.
cd "$STAGE/freeciv"
rm -rf scenarios stdmusic stdsounds ruledit alien civ1 civ2 sandbox hexemplio isophex hex2t isotrident \
       trident cimpletoon toonhex alio ruledit themes
rm -f stdmusic.* stdsounds.* *.modpack hexemplio.* isophex.* hex2t.* isotrident.* trident.* cimpletoon.* toonhex.* alio.*
find flags -name "*.svg" -delete
find flags -name "*-large.png" -delete
find flags -name "*-shield*" -delete
find amplio2 misc buildings wonders nation -name "*.png" -delete 2>/dev/null || true
# Ancient peoples Freeciv lacks (android/nations, see nations.py) come in through Freeciv's override files
NAT="$ROOT/android/nations"
: > override/nation.ruleset; : > override/flags.spec
for F in "$NAT"/*.ruleset; do
  R=$(basename "$F"); cp "$F" nation/; echo "*include \"nation/$R\"" >> override/nation.ruleset
done
for F in "$NAT"/flags/*.svg; do
  T=$(basename "$F" .svg); sips -s format png "$F" --out "flags/$T.png" >/dev/null
  echo "		\"f.$T\", \"flags/$T\"" >> override/flags.spec
done
cd "$ROOT"
# Freeciv's own translations for every interface language (English is Freeciv's source and needs none)
for LNG in ru de fr es pt_BR it pl uk tr id ja ko zh_CN; do
  LOCALE="$STAGE/freeciv/locale/$LNG/LC_MESSAGES"
  mkdir -p "$LOCALE"
  # android/translations/<lang>.po adds what the player sees and Freeciv has not translated (nation names) and fixes wrong entries
  EXTRA=(); for F in "$ROOT/android/translations/$LNG.po" "$ROOT/android/translations/$LNG"-*.po; do [ -f "$F" ] && EXTRA+=("$F"); done
  python3 "$ROOT/scripts/po2mo.py" "$ROOT/freeciv/translations/core/$LNG.po" "$LOCALE/freeciv-core.mo" ${EXTRA[@]+"${EXTRA[@]}"}
  python3 "$ROOT/scripts/po2mo.py" "$ROOT/freeciv/translations/nations/$LNG.po" "$LOCALE/freeciv-nations.mo" ${EXTRA[@]+"${EXTRA[@]}"}
done
rm -f "$ASSETS/fcdata.zip"
(cd "$STAGE" && zip -q -r -9 "$ASSETS/fcdata.zip" freeciv)
du -sh "$STAGE/freeciv" "$ASSETS/fcdata.zip" "$JNILIBS"/*
