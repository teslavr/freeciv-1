#!/bin/bash
# Builds the Freeciv server, with this project's changes, for this computer: scripts/aitrial.py plays
# games of AI players on it, hundreds of turns in seconds. Pass "stock" to also build Freeciv as released,
# for comparing (aitrial.py --stock).
set -euo pipefail
source "$(dirname "$0")/env.sh"
H="$ROOT/deps/hostsrv"
python3 "$ROOT/scripts/apply-patches.py"
mkdir -p "$H/lib/pkgconfig" "$H/include/unicode"
# The same small replacement for ICU the phone build uses; curl comes with macOS
cc -O2 -I"$ROOT/shim/icu" -c "$ROOT/shim/icu/icu_shim.c" -o "$H/icu_shim.o"
ar rcs "$H/lib/libicuuc.a" "$H/icu_shim.o"
cp "$ROOT"/shim/icu/unicode/*.h "$H/include/unicode/"
printf 'Name: icu-uc\nDescription: shim\nVersion: 74.0\nCflags: -I%s/include\nLibs: -L%s/lib -licuuc\n' "$H" "$H" > "$H/lib/pkgconfig/icu-uc.pc"
printf 'Name: libcurl\nDescription: system\nVersion: 8.4.0\nCflags: -I%s/usr/include\nLibs: -lcurl\n' "$(xcrun --show-sdk-path)" > "$H/lib/pkgconfig/libcurl.pc"
export PKG_CONFIG_PATH="$H/lib/pkgconfig:$(brew --prefix sqlite)/lib/pkgconfig:$(brew --prefix xz)/lib/pkgconfig:$(brew --prefix zstd)/lib/pkgconfig"

build() {  # source, build directory, prefix
  if [ ! -f "$2/build.ninja" ]; then
    meson setup "$2" "$1" --prefix "$3" -Dbuildtype=release '-Dclients=[]' '-Dfcmp=[]' '-Dtools=[]' \
      -Daudio=none -Dnls=false -Dreadline=false -Dmwand=false -Dsyslua=false
  fi
  ninja -C "$2" install > "$2/install.log" 2>&1 || { tail -30 "$2/install.log"; exit 1; }
  # The linker records the system's curl under a path that does not exist
  install_name_tool -change @executable_path/libcurl.dylib /usr/lib/libcurl.4.dylib "$3/lib/libfreeciv.dylib" 2>/dev/null || true
  ls -la "$3/bin/freeciv-server"
}
build "$ROOT/freeciv" "$H/build" "$H/install"
if [ "${1:-}" = "stock" ]; then
  [ -d "$H/stock-src" ] || git -C "$ROOT/freeciv" worktree add --detach "$H/stock-src" HEAD
  build "$H/stock-src" "$H/stock-build" "$H/stock"
fi
