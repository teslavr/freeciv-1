#!/bin/bash
# Builds the Freeciv engine for Apple systems: scripts/build-apple.sh macos | ios | iossim
#
# iOS cannot start processes, so the server runs on a thread of the app (FREECIV_INPROC_SERVER,
# see apply-patches.py). Client and server are built separately and each is merged into one
# object with only its entry points visible, so their two copies of common/ never meet:
#   client.o  fcbridge_run, fcbridge_send          (android/native/bridge.c)
#   server.o  fcsrv_spawn, fcsrv_waitpid, fcsrv_kill (server/civserver.c)
# Result: deps/apple/<target>/libfreeciv-engine.a, plus the game data in deps/apple/data.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="${1:-macos}"
JOBS="$(sysctl -n hw.ncpu)"
MIN_IOS=15.0
MIN_MAC=13.0

case "$TARGET" in
  macos)  SDK=macosx;          CTARGET="arm64-apple-macos$MIN_MAC" ;;
  ios)    SDK=iphoneos;        CTARGET="arm64-apple-ios$MIN_IOS" ;;
  iossim) SDK=iphonesimulator; CTARGET="arm64-apple-ios$MIN_IOS-simulator" ;;
  *) echo "usage: $0 macos|ios|iossim" >&2; exit 1 ;;
esac
SYSROOT="$(xcrun --sdk $SDK --show-sdk-path)"
CC="$(xcrun --sdk $SDK -f clang)"
AR="$(xcrun --sdk $SDK -f ar)"
OUT="$ROOT/deps/apple/$TARGET"
PREFIX="$OUT/prefix"
SRC="$ROOT/deps/src"
CFLAGS=(-target "$CTARGET" -isysroot "$SYSROOT" -O2)
mkdir -p "$PREFIX/lib/pkgconfig" "$PREFIX/include/unicode"

python3 "$ROOT/scripts/apply-patches.py"

# ---- Small dependencies: ICU and gettext replacements, curl (iOS has none of its own) ----
"$CC" "${CFLAGS[@]}" -I"$ROOT/shim/icu" -c "$ROOT/shim/icu/icu_shim.c" -o "$OUT/icu_shim.o"
rm -f "$PREFIX/lib/libicuuc.a"; "$AR" rcs "$PREFIX/lib/libicuuc.a" "$OUT/icu_shim.o"
cp "$ROOT"/shim/icu/unicode/*.h "$PREFIX/include/unicode/"
printf 'Name: icu-uc\nDescription: shim\nVersion: 74.0\nCflags: -I%s/include\nLibs: -L%s/lib -licuuc\n' "$PREFIX" "$PREFIX" > "$PREFIX/lib/pkgconfig/icu-uc.pc"
"$CC" "${CFLAGS[@]}" -c "$ROOT/shim/intl/libintl.c" -o "$OUT/libintl.o"
rm -f "$PREFIX/lib/libintl.a"; "$AR" rcs "$PREFIX/lib/libintl.a" "$OUT/libintl.o"
cp "$ROOT/shim/intl/libintl.h" "$PREFIX/include/libintl.h"

if [ "$TARGET" != macos ] && [ ! -f "$PREFIX/lib/libcurl.a" ]; then
  [ -d "$SRC/curl-8.11.1" ] || { mkdir -p "$SRC"; curl -fL -o "$SRC/curl-8.11.1.tar.gz" https://curl.se/download/curl-8.11.1.tar.gz; tar -xzf "$SRC/curl-8.11.1.tar.gz" -C "$SRC"; }
  cmake -S "$SRC/curl-8.11.1" -B "$OUT/curl" -G Ninja \
    -DCMAKE_SYSTEM_NAME=iOS -DCMAKE_OSX_SYSROOT="$SDK" -DCMAKE_OSX_ARCHITECTURES=arm64 \
    -DCMAKE_OSX_DEPLOYMENT_TARGET=$MIN_IOS -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$PREFIX" \
    -DBUILD_SHARED_LIBS=OFF -DBUILD_STATIC_LIBS=ON -DBUILD_CURL_EXE=OFF -DBUILD_TESTING=OFF -DBUILD_LIBCURL_DOCS=OFF -DBUILD_MISC_DOCS=OFF -DENABLE_CURL_MANUAL=OFF \
    -DCURL_USE_LIBPSL=OFF -DCURL_USE_LIBSSH2=OFF -DCURL_ENABLE_SSL=OFF -DUSE_NGHTTP2=OFF -DCURL_ZSTD=OFF \
    -DCURL_BROTLI=OFF -DUSE_LIBIDN2=OFF -DCURL_DISABLE_LDAP=ON -DENABLE_IPV6=ON -DCMAKE_POLICY_VERSION_MINIMUM=3.5 >/dev/null
  cmake --build "$OUT/curl" -j "$JOBS" --target install >/dev/null
fi

# System libraries: meson searches only cross_lib_path and does not take .tbd files there, so it
# gets placeholder archives; the app links the real ones (-lz -lsqlite3 -liconv, and -lcurl on macOS)
echo 'int fc_placeholder_lib_PLACE;' > "$OUT/placeholder.c"
for L in z sqlite3 iconv m $([ "$TARGET" = macos ] && echo curl); do
  if [ ! -f "$PREFIX/lib/lib$L.a" ]; then
    sed "s/PLACE/$L/" "$OUT/placeholder.c" > "$OUT/placeholder-$L.c"
    "$CC" "${CFLAGS[@]}" -c "$OUT/placeholder-$L.c" -o "$OUT/placeholder-$L.o"
    "$AR" rcs "$PREFIX/lib/lib$L.a" "$OUT/placeholder-$L.o"
  fi
done
[ "$TARGET" = macos ] && [ ! -d "$PREFIX/include/curl" ] && ln -sf "$SYSROOT/usr/include/curl" "$PREFIX/include/curl"

# ---- Freeciv, twice ----
CROSS="$OUT/cross.ini"
SYSTEM=darwin; [ "$TARGET" = macos ] || SYSTEM=ios
cat > "$CROSS" <<EOF
[binaries]
c = '$CC'
cpp = '$(xcrun --sdk $SDK -f clang++)'
ar = '$AR'
strip = '$(xcrun --sdk $SDK -f strip)'
pkg-config = '$(command -v pkg-config)'
tolua = '$ROOT/deps/host/tolua'

[host_machine]
system = '$SYSTEM'
cpu_family = 'aarch64'
cpu = 'arm64'
endian = 'little'

[properties]
cross_lib_path = '$PREFIX/lib'
cross_inc_path = '$PREFIX/include'
pkg_config_libdir = '$PREFIX/lib/pkgconfig'

[built-in options]
c_args = ['-target', '$CTARGET', '-isysroot', '$SYSROOT', '-I$PREFIX/include', '-DFREECIV_INPROC_SERVER', '-fno-common', '-g', '-DLUA_USE_IOS', '-Wno-deprecated-declarations']
c_link_args = ['-target', '$CTARGET', '-isysroot', '$SYSROOT', '-L$PREFIX/lib']
cpp_args = ['-target', '$CTARGET', '-isysroot', '$SYSROOT']
cpp_link_args = ['-target', '$CTARGET', '-isysroot', '$SYSROOT']
EOF
export PKG_CONFIG_LIBDIR="$PREFIX/lib/pkgconfig"
[ -x "$ROOT/deps/host/tolua" ] || { echo "deps/host/tolua missing: run scripts/build-deps.sh once" >&2; exit 1; }

COMMON=(--cross-file "$CROSS" -Ddefault_library=static -Dbuildtype=release '-Dfcmp=[]' '-Dtools=[]'
        -Daudio=none -Dnls=true -Dreadline=false -Dmwand=false -Dsyslua=false)
setup() {  # dir, extra options...
  local dir="$1"; shift
  [ -f "$dir/build.ninja" ] || meson setup "$dir" "$ROOT/freeciv" "${COMMON[@]}" "$@" > "$dir.setup.log" 2>&1 \
    || { tail -40 "$dir.setup.log"; exit 1; }
}
setup "$OUT/client" -Dclients=stub -Dserver=disabled
# exit() in the server returns to the start of its thread (fcsrv_exit in server/civserver.c)
setup "$OUT/server" '-Dclients=[]' -Dserver=enabled "-Dc_args=['-target', '$CTARGET', '-isysroot', '$SYSROOT', '-I$PREFIX/include', '-DFREECIV_INPROC_SERVER', '-fno-common', '-g', '-DLUA_USE_IOS', '-Dexit=fcsrv_exit', '-Wno-deprecated-declarations']"

# Inputs of a link target: its objects and static libraries, built but not linked
inputs() {  # build dir, target
  ninja -C "$1" -t query "$2" | awk '/^  input:/{f=1;next} /^  outputs:/{f=0}
    f { if ($1 == "||") next; x = ($1 == "|") ? $2 : $1; if (x !~ /^\// && x ~ /\.(o|a)$/) print x }'
}
merge() {  # build dir, target, output object, exported symbols...
  local dir="$1" target="$2" out="$3"; shift 3
  local list="$out.exports" args=() f
  printf '_%s\n' "$@" > "$list"
  mapfile_inputs=$(inputs "$dir" "$target")
  # Generated headers first: building single objects does not pull them in
  local gen; gen=$(ninja -C "$dir" -t targets all | awk -F: '$1 ~ /_gen\.h$/ {print $1}')
  ninja -C "$dir" -j "$JOBS" $gen $mapfile_inputs > "$dir.build.log" 2>&1 || { grep -E "error|Error" "$dir.build.log" | head -30; exit 1; }
  for f in $mapfile_inputs; do
    case "$f" in *.a) args+=(-Wl,-force_load,"$dir/$f") ;; *) args+=("$dir/$f") ;; esac
  done
  "$CC" -target "$CTARGET" -isysroot "$SYSROOT" -r -nostdlib -Wl,-exported_symbols_list,"$list" "${args[@]}" -o "$out"
}
merge "$OUT/client" freeciv-stub "$OUT/client.o" fcbridge_run fcbridge_send
merge "$OUT/server" freeciv-server "$OUT/server.o" fcsrv_spawn fcsrv_waitpid fcsrv_kill
# The small libraries both link to (curl, the ICU and gettext replacements) go in once, shared
LIBS=("$PREFIX/lib/libicuuc.a" "$PREFIX/lib/libintl.a")
[ "$TARGET" = macos ] || LIBS+=("$PREFIX/lib/libcurl.a")
rm -f "$OUT/libfreeciv-engine.a"
xcrun libtool -static -o "$OUT/libfreeciv-engine.a" "$OUT/client.o" "$OUT/server.o" "${LIBS[@]}"
ls -la "$OUT/libfreeciv-engine.a"
