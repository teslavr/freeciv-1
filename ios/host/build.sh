#!/bin/bash
# Links the desktop test host against deps/apple/macos/libfreeciv-engine.a
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
clang -O1 -g "$ROOT/ios/host/fchost.c" "$ROOT/deps/apple/macos/libfreeciv-engine.a" \
  -lz -lsqlite3 -liconv -lcurl -lm -o "$ROOT/deps/apple/macos/fchost"
# The SDK records the system curl under a path that does not exist
install_name_tool -change @executable_path/libcurl.dylib /usr/lib/libcurl.4.dylib "$ROOT/deps/apple/macos/fchost"
echo "$ROOT/deps/apple/macos/fchost"
