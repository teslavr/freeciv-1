#!/bin/bash
# Cross-compiles Freeciv's dependencies for Android into deps/prefix.
set -euo pipefail
source "$(dirname "$0")/env.sh"

CMAKE_ANDROID=(
  -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake"
  -DANDROID_ABI="$ABI"
  -DANDROID_PLATFORM="android-$API"
  -DANDROID_STL=c++_static
  -DCMAKE_BUILD_TYPE=Release
  -DCMAKE_INSTALL_PREFIX="$PREFIX"
  -DCMAKE_PREFIX_PATH="$PREFIX"
  -DCMAKE_FIND_ROOT_PATH="$PREFIX"
  -DCMAKE_POLICY_VERSION_MINIMUM=3.5
  -G Ninja
)

fetch() { # url dirname
  local url="$1" dir="$2"
  [ -d "$SRC/$dir" ] && return 0
  mkdir -p "$SRC"
  curl -fL --retry 3 -o "$SRC/$dir.tar.gz" "$url"
  tar -xzf "$SRC/$dir.tar.gz" -C "$SRC"
}

mkdir -p "$PREFIX/lib" "$PREFIX/include" "$JNILIBS"

fetch "https://github.com/libsdl-org/SDL/releases/download/release-$SDL_VERSION/SDL2-$SDL_VERSION.tar.gz" "SDL2-$SDL_VERSION"
fetch "https://github.com/libsdl-org/SDL_image/releases/download/release-$SDL_IMAGE_VERSION/SDL2_image-$SDL_IMAGE_VERSION.tar.gz" "SDL2_image-$SDL_IMAGE_VERSION"
fetch "https://github.com/libsdl-org/SDL_ttf/releases/download/release-$SDL_TTF_VERSION/SDL2_ttf-$SDL_TTF_VERSION.tar.gz" "SDL2_ttf-$SDL_TTF_VERSION"
fetch "https://curl.se/download/curl-8.11.1.tar.gz" "curl-8.11.1"
if [ ! -d "$SRC/sqlite-autoconf-3470200" ]; then
  fetch "https://www.sqlite.org/2024/sqlite-autoconf-3470200.tar.gz" "sqlite-autoconf-3470200"
fi

if [ ! -f "$PREFIX/lib/libSDL2.so" ]; then
  cmake -S "$SRC/SDL2-$SDL_VERSION" -B "$ROOT/deps/build/sdl2" "${CMAKE_ANDROID[@]}" \
    -DSDL_STATIC=OFF -DSDL_SHARED=ON -DSDL_TEST=OFF
  cmake --build "$ROOT/deps/build/sdl2" -j "$JOBS" --target install
fi

if [ ! -f "$PREFIX/lib/libSDL2_image.so" ]; then
  cmake -S "$SRC/SDL2_image-$SDL_IMAGE_VERSION" -B "$ROOT/deps/build/sdl2_image" "${CMAKE_ANDROID[@]}" \
    -DBUILD_SHARED_LIBS=ON -DSDL2IMAGE_SAMPLES=OFF -DSDL2IMAGE_TESTS=OFF \
    -DSDL2IMAGE_BACKEND_STB=ON -DSDL2IMAGE_VENDORED=OFF \
    -DSDL2IMAGE_AVIF=OFF -DSDL2IMAGE_JXL=OFF -DSDL2IMAGE_TIF=OFF -DSDL2IMAGE_WEBP=OFF \
    -DSDL2_DIR="$PREFIX/lib/cmake/SDL2"
  cmake --build "$ROOT/deps/build/sdl2_image" -j "$JOBS" --target install
fi

if [ ! -f "$PREFIX/lib/libSDL2_ttf.so" ]; then
  cmake -S "$SRC/SDL2_ttf-$SDL_TTF_VERSION" -B "$ROOT/deps/build/sdl2_ttf" "${CMAKE_ANDROID[@]}" \
    -DBUILD_SHARED_LIBS=ON -DSDL2TTF_SAMPLES=OFF -DSDL2TTF_VENDORED=ON -DSDL2TTF_HARFBUZZ=OFF \
    -DSDL2_DIR="$PREFIX/lib/cmake/SDL2"
  cmake --build "$ROOT/deps/build/sdl2_ttf" -j "$JOBS" --target install
fi

if [ ! -f "$PREFIX/lib/libcurl.a" ]; then
  cmake -S "$SRC/curl-8.11.1" -B "$ROOT/deps/build/curl" "${CMAKE_ANDROID[@]}" \
    -DBUILD_SHARED_LIBS=OFF -DBUILD_STATIC_LIBS=ON -DBUILD_CURL_EXE=OFF -DBUILD_TESTING=OFF \
    -DCURL_USE_LIBPSL=OFF -DCURL_USE_LIBSSH2=OFF -DCURL_ENABLE_SSL=OFF \
    -DUSE_NGHTTP2=OFF -DCURL_ZSTD=OFF -DCURL_BROTLI=OFF -DUSE_LIBIDN2=OFF -DCURL_DISABLE_LDAP=ON
  cmake --build "$ROOT/deps/build/curl" -j "$JOBS" --target install
fi

CC="$TOOLCHAIN/bin/${TRIPLE}${API}-clang"
AR="$TOOLCHAIN/bin/llvm-ar"

if [ ! -f "$PREFIX/lib/libsqlite3.a" ]; then
  "$CC" -O2 -fPIC -DSQLITE_OMIT_LOAD_EXTENSION -c "$SRC/sqlite-autoconf-3470200/sqlite3.c" -o "$ROOT/deps/build/sqlite3.o"
  "$AR" rcs "$PREFIX/lib/libsqlite3.a" "$ROOT/deps/build/sqlite3.o"
  cp "$SRC/sqlite-autoconf-3470200/sqlite3.h" "$PREFIX/include/"
fi

# Small replacement for the few ICU calls Freeciv makes (utility/support.c)
"$CC" -O2 -fPIC -I"$ROOT/shim/icu" -c "$ROOT/shim/icu/icu_shim.c" -o "$ROOT/deps/build/icu_shim.o"
"$AR" rcs "$PREFIX/lib/libicuuc.a" "$ROOT/deps/build/icu_shim.o"
mkdir -p "$PREFIX/include/unicode" "$PREFIX/lib/pkgconfig"
cp "$ROOT/shim/icu/unicode/ustring.h" "$PREFIX/include/unicode/"
cat > "$PREFIX/lib/pkgconfig/icu-uc.pc" <<EOF
prefix=$PREFIX
Name: icu-uc
Description: Minimal ICU replacement for Freeciv on Android
Version: 70.0
Libs: -L$PREFIX/lib -licuuc
Cflags: -I$PREFIX/include
EOF

# tolua runs on the build machine to generate Lua bindings
HOST_TOLUA="$ROOT/deps/host/tolua"
if [ ! -x "$HOST_TOLUA" ]; then
  mkdir -p "$ROOT/deps/host"
  FC="$ROOT/freeciv/dependencies"
  LUASRC=$(ls "$FC"/lua-5.4/src/*.c | grep -v -E '/(lua|luac)\.c$')
  /usr/bin/clang -O1 -w -DLUA_USE_MACOSX -I"$FC/lua-5.4/src" -I"$FC/tolua-5.2/include" \
    "$FC"/tolua-5.2/src/bin/tolua.c "$FC"/tolua-5.2/src/bin/toluabind.c \
    "$FC"/tolua-5.2/src/lib/*.c $LUASRC -lm -o "$HOST_TOLUA"
fi

cp "$PREFIX/lib/libSDL2.so" "$PREFIX/lib/libSDL2_image.so" "$PREFIX/lib/libSDL2_ttf.so" "$JNILIBS/"
echo "Dependencies ready in $PREFIX"
