#!/bin/sh
# Builds ../web/ink.wasm from lib/ink with zig's bundled clang + wasi-libc (no system toolchain needed).
# lib/ink uses only C headers, so the C++ standard library is left out.
set -e
cd "$(dirname "$0")/../.."
uvx --from ziglang==0.13.0 python -m ziglang c++ -target wasm32-wasi -Os -s -std=c++17 \
  -fno-exceptions -fno-rtti -nostdinc++ -nostdlib++ -mexec-model=reactor -Ilib/ink/src \
  lib/ink/src/ink/*.cpp tools/wasm/ink_wasm.cpp -o ../web/ink.wasm
ls -l ../web/ink.wasm
