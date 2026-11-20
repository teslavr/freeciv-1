# Common settings for the Android build scripts. Source this, don't run it.
export ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export NDK="$ANDROID_HOME/ndk/27.1.12297006"
export API=28
export ABI=arm64-v8a
export TRIPLE=aarch64-linux-android
export TOOLCHAIN="$NDK/toolchains/llvm/prebuilt/darwin-x86_64"
export PREFIX="$ROOT/deps/prefix"
export SRC="$ROOT/deps/src"
export JNILIBS="$ROOT/android/app/src/main/jniLibs/$ABI"
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export JOBS="$(sysctl -n hw.ncpu)"

export SDL_VERSION=2.32.10
export SDL_IMAGE_VERSION=2.8.12
export SDL_TTF_VERSION=2.24.0
